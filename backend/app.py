"""
Flask Backend for Traffic Analysis & Vehicle Classification System.

Provides REST API endpoints for video upload, processing, results retrieval,
processed video streaming, and report download.
"""

import os
import uuid
import threading
import json
from datetime import datetime, timezone
from bson import ObjectId
from flask import Flask, request, jsonify, send_file, send_from_directory, Response, g
from flask_cors import CORS
from pymongo.errors import DuplicateKeyError, ServerSelectionTimeoutError
from werkzeug.utils import secure_filename
import cv2
from auth import TOKEN_SECRET, require_auth
from auth_routes import auth_blueprint
from database import database, initialize_indexes, ping_database
from platform_routes import platform_blueprint
from services.classifier import VEHICLE_CATEGORIES, COCO_VEHICLE_LABELS
from services.routing import LOCATION_QUERIES
from utils.detector import VehicleDetector
from utils.report import generate_pdf_report, generate_report

app = Flask(__name__)
app.secret_key = TOKEN_SECRET
allowed_origins = os.getenv("FRONTEND_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(",")
CORS(app, resources={r"/api/*": {"origins": [origin.strip() for origin in allowed_origins if origin.strip()]}})
app.config["MAX_CONTENT_LENGTH"] = 500 * 1024 * 1024
app.register_blueprint(auth_blueprint, url_prefix="/api/auth")
app.register_blueprint(platform_blueprint, url_prefix="/api")

# Configuration
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
UPLOAD_FOLDER = os.path.join(BASE_DIR, "uploads")
VIDEO_FOLDER = os.path.join(UPLOAD_FOLDER, "videos")
PROCESSED_FOLDER = os.path.join(UPLOAD_FOLDER, "processed")
REPORT_FOLDER = os.path.join(BASE_DIR, "reports")
MODEL_PATH = os.getenv("VEHICLE_DETECTION_MODEL", os.path.join(BASE_DIR, "models", "yolov8n.pt"))
ALLOWED_EXTENSIONS = {"mp4", "avi"}

for folder in (UPLOAD_FOLDER, VIDEO_FOLDER, PROCESSED_FOLDER, REPORT_FOLDER):
    os.makedirs(folder, exist_ok=True)

try:
    initialize_indexes()
except ServerSelectionTimeoutError:
    pass

# In-memory storage for analysis results and job status
analysis_store = {}
job_status = {}   # job_id -> {"status": "processing"|"completed"|"error", "result": ..., "filename": ...}
store_lock = threading.Lock()
video_processing_lock = threading.Lock()


def load_saved_results():
    """Restore Mongo-backed analyses and legacy JSON sidecars after restart."""
    try:
        for result in database.analyses.find().sort("recorded_at", -1).limit(1000):
            filename = result.get("processed_video")
            if filename and os.path.isfile(os.path.join(PROCESSED_FOLDER, filename)):
                result.pop("_id", None)
                analysis_store[filename] = result
    except ServerSelectionTimeoutError:
        pass
    for entry in os.listdir(PROCESSED_FOLDER):
        if not entry.endswith(".mp4.json"):
            continue
        path = os.path.join(PROCESSED_FOLDER, entry)
        try:
            with open(path, "r", encoding="utf-8") as result_file:
                result = json.load(result_file)
            filename = result.get("processed_video")
            if filename and os.path.isfile(os.path.join(PROCESSED_FOLDER, filename)):
                analysis_store[filename] = result
        except (OSError, ValueError):
            continue


def save_analysis_result(result):
    filename = result["processed_video"]
    result_path = os.path.join(PROCESSED_FOLDER, f"{filename}.json")
    temporary_path = f"{result_path}.tmp"
    with open(temporary_path, "w", encoding="utf-8") as result_file:
        json.dump(result, result_file, ensure_ascii=False, indent=2)
    os.replace(temporary_path, result_path)

# Initialize detector (model downloads automatically on first use)
detector = None
detector_lock = threading.Lock()


def get_detector():
    """Lazy-initialize the YOLO detector."""
    global detector
    if detector is None:
        with detector_lock:
            if detector is None:
                detector = VehicleDetector(
                    model_path=MODEL_PATH,
                    confidence=VehicleDetector.DEFAULT_CONFIDENCE,
                )
    return detector


def allowed_file(filename):
    return "." in filename and filename.rsplit(".", 1)[1].lower() in ALLOWED_EXTENSIONS


def process_video_task(job_id, input_path, output_path, original_filename):
    """Background task to process a video."""
    try:
        job_status[job_id]["status"] = "processing"
        database.videos.update_one({"video_id": job_id}, {"$set": {"status": "processing"}})
        det = get_detector()


        def update_progress(progress, live_results=None):
            job_status[job_id]["progress"] = progress
            if live_results is not None:
                job_status[job_id]["live_results"] = live_results

        with video_processing_lock:
            results = det.process_video(input_path, output_path, update_progress)

        processed_filename = os.path.basename(output_path)
        video = database.videos.find_one({"video_id": job_id}) or {}
        completed_at = datetime.now(timezone.utc)
        results["processed_video"] = processed_filename
        results["original_filename"] = original_filename
        results["video_id"] = job_id
        results["analysis_id"] = job_id
        results["location"] = video.get("location")
        results["recording_date"] = video.get("recording_date")
        results["recording_time"] = video.get("recording_time")
        results["recorded_at"] = video.get("recorded_at")
        results["travel_direction"] = video.get("travel_direction")
        results["duration_seconds"] = video.get("duration_seconds")
        results["traffic_alert"] = (
            "HIGH density was observed in this recording. This is a historical result, not a live alert."
            if results.get("density") == "HIGH"
            else "No HIGH density alert was generated for this recording."
        )
        results["analysis_completed_at"] = completed_at.isoformat()
        results["created_at"] = completed_at.isoformat()

        report_path = os.path.join(REPORT_FOLDER, f"traffic_report_{job_id}.pdf")
        with open(report_path, "wb") as report_file:
            report_file.write(generate_pdf_report(results, original_filename))

        analysis_document = {
            **results,
            "analysis_id": job_id,
            "video_id": job_id,
            "uploaded_by": video.get("uploaded_by"),
            "video_path": input_path,
            "processed_file_path": output_path,
            "report_path": report_path,
            "analysis_completed_at": completed_at,
        }
        database.analyses.replace_one(
            {"analysis_id": job_id}, analysis_document, upsert=True
        )

        database.videos.update_one(
            {"video_id": job_id},
            {"$set": {
                "status": "completed",
                "processed_video": processed_filename,
                "report_path": report_path,
                "analysis_completed_at": completed_at,
            }},
        )

        database.traffic_requests.update_many(
            {"location": video.get("location"), "status": "pending"},
            {
                "$set": {
                    "status": "completed",
                    "video_id": job_id,
                    "analysis_id": job_id,
                    "updated_at": completed_at,
                }
            },
        )

        with store_lock:
            save_analysis_result(results)
            analysis_store[processed_filename] = results

        job_status[job_id]["status"] = "completed"
        job_status[job_id]["progress"] = 100
        job_status[job_id]["result"] = results
        job_status[job_id]["processed_filename"] = processed_filename

    except Exception as e:
        for failed_path in (output_path, f"{output_path}.h264.mp4"):
            if os.path.exists(failed_path):
                os.remove(failed_path)
        database.videos.update_one(
            {"video_id": job_id},
            {"$set": {"status": "error", "error": str(e)}},
        )
        job_status.setdefault(job_id, {"filename": original_filename})
        job_status[job_id]["status"] = "error"
        job_status[job_id]["error"] = str(e)




def start_video_analysis(video):
    video_id = video["video_id"]
    updated = database.videos.update_one(
        {"video_id": video_id, "status": {"$in": ["uploaded", "error"]}},
        {"$set": {"status": "queued", "error": None}},
    )
    if not updated.matched_count:
        return None
    output_name = f"processed_{video_id}.mp4"
    output_path = os.path.join(PROCESSED_FOLDER, output_name)
    job_status[video_id] = {
        "status": "queued",
        "progress": 0,
        "filename": video["original_filename"],
        "owner_id": video["uploaded_by"],
    }
    thread = threading.Thread(
        target=process_video_task,
        args=(video_id, video["video_path"], output_path, video["original_filename"]),
        daemon=True,
    )
    thread.start()
    return output_name


# ─── API Endpoints ───────────────────────────────────────────────────────────


@app.route("/api/health", methods=["GET"])
def health_check():
    try:
        ping_database()
        database_status = "connected"
    except ServerSelectionTimeoutError:
        database_status = "unavailable"
    is_default_model = os.path.basename(MODEL_PATH).lower() == "yolov8n.pt"
    return jsonify({
        "status": "ok" if database_status == "connected" else "degraded",
        "message": "Traffic Analysis API is running",
        "database": database_status,
        "model": os.path.basename(MODEL_PATH),
        "model_mode": "pretrained COCO demo" if is_default_model else "custom detector configured",
        "custom_detector_ready": os.path.isfile(MODEL_PATH),
        "supported_vehicles": sorted(set(COCO_VEHICLE_LABELS.values())) if is_default_model else [],
        "vehicle_categories": VEHICLE_CATEGORIES,
        "custom_cnn_ready": bool(os.getenv("CUSTOM_CNN_MODEL_PATH") and os.path.isfile(os.getenv("CUSTOM_CNN_MODEL_PATH"))),
        "confidence": VehicleDetector.DEFAULT_CONFIDENCE,
        "frame_stride": VehicleDetector.FRAME_STRIDE,
        "max_vehicles_per_frame": VehicleDetector.MAX_VEHICLES_PER_FRAME,
        "max_upload_mb": app.config["MAX_CONTENT_LENGTH"] // (1024 * 1024),
        "formats": [extension.upper() for extension in sorted(ALLOWED_EXTENSIONS)],
    })


@app.errorhandler(ServerSelectionTimeoutError)
def mongo_unavailable(_error):
    return jsonify({"error": "MongoDB is unavailable. Check MONGO_URI and the database service."}), 503


@app.errorhandler(413)
def upload_too_large(_error):
    return jsonify({"error": "Video is too large. Maximum upload size is 500 MB."}), 413


@app.route("/api/upload", methods=["POST"])
@app.route("/api/admin/videos", methods=["POST"])
@require_auth("admin")
def upload_video():
    """Store a manually recorded traffic video and its supplied recording metadata."""
    if "video" not in request.files:
        return jsonify({"error": "No video file provided"}), 400

    file = request.files["video"]
    if not file.filename:
        return jsonify({"error": "No file selected"}), 400

    original_filename = secure_filename(file.filename)
    if not original_filename or not allowed_file(original_filename):
        return jsonify({"error": "Invalid file type. Only MP4 and AVI are allowed."}), 400

    location = request.form.get("location", "").strip()
    recording_date = request.form.get("recording_date", "").strip()
    recording_time = request.form.get("recording_time", "").strip()
    travel_direction = request.form.get("travel_direction", "").strip()
    location = request.form.get("location", "").strip()
    try:
        datetime.strptime(recording_date, "%Y-%m-%d")
        parsed_time = None
        for time_format in ("%H:%M", "%H:%M:%S"):
            try:
                parsed_time = datetime.strptime(recording_time, time_format)
                break
            except ValueError:
                continue
        if parsed_time is None:
            raise ValueError("Invalid time")
    except ValueError:
        return jsonify({"error": "Enter a valid recording date and time."}), 400
    if not travel_direction or len(travel_direction) > 80:
        return jsonify({"error": "Travel direction is required."}), 400

    try:
        ping_database()
    except ServerSelectionTimeoutError:
        return jsonify({"error": "MongoDB is unavailable. The video was not uploaded."}), 503

    ext = original_filename.rsplit(".", 1)[1].lower()
    video_id = uuid.uuid4().hex
    stored_name = f"{video_id}.{ext}"
    input_path = os.path.join(VIDEO_FOLDER, stored_name)
    try:
        file.save(input_path)
    except OSError as error:
        return jsonify({"error": f"Could not save uploaded video: {error}"}), 500

    capture = cv2.VideoCapture(input_path)
    is_video = capture.isOpened() and capture.read()[0]
    fps = capture.get(cv2.CAP_PROP_FPS) or 0
    frame_count = int(capture.get(cv2.CAP_PROP_FRAME_COUNT))
    capture.release()
    if not is_video:
        os.remove(input_path)
        return jsonify({"error": "The uploaded file is not a readable video."}), 400

    video = {
        "video_id": video_id,
        "original_filename": original_filename,
        "stored_filename": stored_name,
        "video_path": input_path,
        "location": location,
        "recording_date": recording_date,
        "recording_time": recording_time,
        "recorded_at": f"{recording_date}T{recording_time}",
        "travel_direction": travel_direction,
        "duration_seconds": round(frame_count / fps, 2) if fps > 0 else None,
        "fps": round(fps, 2) if fps > 0 else None,
        "total_frames": frame_count,
        "automatic_analysis": request.form.get("automatic_analysis", "false").lower() == "true",
        "status": "uploaded",
        "uploaded_by": str(g.current_user["_id"]),
        "created_at": datetime.now(timezone.utc),
    }
    try:
        database.videos.insert_one(video)
    except Exception:
        os.remove(input_path)
        raise

    start_video_analysis(video)
    return jsonify({
       "video_id": video_id,
       "job_id": video_id,
       "status": "queued",
       "original_filename": 
original_filename
}), 202

@app.post("/api/admin/videos/<video_id>/analyze")
@require_auth("admin")
def start_manual_analysis(video_id):
    video = database.videos.find_one({"video_id": video_id})
    if not video:
        return jsonify({"error": "Uploaded video not found."}), 404
    job = start_video_analysis(video)
    if not job:
        return jsonify({"error": f"Video cannot start analysis from status '{video.get('status')}'."}), 409
    return jsonify({"video_id": video_id, "job_id": video_id, "status": "queued"}), 202


@app.get("/api/admin/videos")
@require_auth("admin")
def list_uploaded_videos():
    videos = database.videos.find({}, {"video_path": 0}).sort("created_at", -1).limit(500)
    output = []
    for video in videos:
        video.pop("_id", None)
        output.append(video)
    return jsonify(output)


@app.route("/api/job/<job_id>", methods=["GET"])
@require_auth("admin")
def get_job_status(job_id):
    """Poll for job processing status."""
    if job_id not in job_status:
        return jsonify({"error": "Job not found"}), 404

    job = job_status[job_id]
    response = {
        "job_id": job_id,
        "status": job["status"],
        "progress": job.get("progress", 0),
        "original_filename": job.get("filename"),
    }

    if job["status"] == "completed":
        response["results"] = job["result"]
    elif job["status"] == "error":
        response["error"] = job.get("error", "Unknown error")
    elif job.get("live_results") is not None:
        response["live_results"] = job["live_results"]

    return jsonify(response)


@app.route("/api/video/<filename>", methods=["GET"])
@require_auth()
def serve_video(filename):
    """Serve a processed video file with range request support."""
    safe_filename = secure_filename(filename)
    if safe_filename != filename or not os.path.isfile(os.path.join(PROCESSED_FOLDER, safe_filename)):
        return jsonify({"error": "Video not found"}), 404
    return send_from_directory(
        PROCESSED_FOLDER,
        safe_filename,
        mimetype="video/mp4",
        conditional=True,
    )


@app.route("/api/results/<filename>", methods=["GET"])
@require_auth()
def get_results(filename):
    """Get stored analysis results for a processed video."""
    safe_filename = secure_filename(filename)
    if safe_filename != filename:
        return jsonify({"error": "Results not found"}), 404
    result = database.analyses.find_one({"processed_video": safe_filename}, {"video_path": 0, "processed_file_path": 0, "report_path": 0})
    if result is None:
        result = analysis_store.get(safe_filename)
    if result is None:
        return jsonify({"error": "Results not found"}), 404
    result.pop("_id", None)
    return jsonify(result)


@app.route("/api/history", methods=["GET"])
@require_auth()
def get_history():
    """Return saved analyses, newest first; road analysis is shared with signed-in users."""
    records = list(database.analyses.find({}, {"video_path": 0, "processed_file_path": 0, "report_path": 0}).sort("recorded_at", -1).limit(1000))
    for record in records:
        record.pop("_id", None)
    if not records:
        with store_lock:
            records = sorted(analysis_store.values(), key=lambda result: result.get("created_at", ""), reverse=True)
    return jsonify(records)


@app.route("/api/report/<filename>", methods=["GET"])
@require_auth()
def download_report(filename):
    """Generate a CSV report (default) or a PDF report."""
    safe_filename = secure_filename(filename)
    if safe_filename != filename:
        return jsonify({"error": "No analysis results found for this video"}), 404

    analysis = database.analyses.find_one({"processed_video": safe_filename})
    results = dict(analysis) if analysis else analysis_store.get(safe_filename)
    if results is not None:
        results.pop("_id", None)
    if results is None:
        return jsonify({"error": "No analysis results found for this video"}), 404
    source_name = results.get("original_filename", safe_filename)
    if request.args.get("format", "csv").lower() == "pdf":
        report_path = (analysis or {}).get("report_path")
        if report_path and os.path.isfile(report_path):
            return send_file(report_path, mimetype="application/pdf", as_attachment=True, download_name=f"traffic_report_{safe_filename}.pdf")
        content = generate_pdf_report(results, source_name)
        return Response(
            content,
            mimetype="application/pdf",
            headers={
                "Content-Disposition": f"attachment; filename=traffic_report_{safe_filename}.pdf"
            },
        )
    if request.args.get("format", "csv").lower() != "csv":
        return jsonify({"error": "Report format must be csv or pdf."}), 400

    csv_content = generate_report(results, source_name)

    return Response(
        csv_content,
        mimetype="text/csv",
        headers={
            "Content-Disposition": f"attachment; filename=traffic_report_{filename}.csv"
        },
    )


load_saved_results()


if __name__ == "__main__":
    print("=" * 60)
    print("  Traffic Analysis & Vehicle Classification API")
    print("  Server running at http://localhost:5000")
    print("  YOLOv8n model will download on first video upload")
    print("=" * 60)
    app.run(debug=False, host="127.0.0.1", port=5000, threaded=True)
