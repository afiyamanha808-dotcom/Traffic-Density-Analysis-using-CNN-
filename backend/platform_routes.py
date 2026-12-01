"""Mongo-backed admin, user, analysis, feedback, and routing APIs."""

import os
import re
import uuid
from collections import Counter
from datetime import datetime, timedelta, timezone
from bson import ObjectId
from flask import Blueprint, g, jsonify, request
from pymongo import DESCENDING
from pymongo.errors import DuplicateKeyError, ServerSelectionTimeoutError
from auth import make_password_hash, public_user, require_auth
from database import database
from services.classifier import VEHICLE_CATEGORIES
from services.density import classify_density
from services.routing import LOCATION_QUERIES, geocode_location, get_driving_routes
from utils.report import generate_pdf_report


platform_blueprint = Blueprint("platform", __name__)


def _mongo_error():
    return jsonify({"error": "MongoDB is unavailable. Check MONGO_URI and the database service."}), 503


def _json_value(value):
    if isinstance(value, ObjectId):
        return str(value)
    if isinstance(value, datetime):
        normalized = value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)
        return normalized.isoformat()
    if isinstance(value, dict):
        return {key: _json_value(item) for key, item in value.items() if key != "password_hash"}
    if isinstance(value, list):
        return [_json_value(item) for item in value]
    return value


def _analysis_list(query=None, limit=200):
    records = list(database.analyses.find(query or {}).sort("recorded_at", DESCENDING).limit(limit))
    return [_json_value(record) for record in records]


def _latest_by_location(records):
    latest = {}
    for record in records:
        location = record.get("location")
        if location and location not in latest:
            latest[location] = record
    return latest


def _total_vehicles(record):
    counts = record.get("vehicle_counts", {})
    return sum(value for value in counts.values() if isinstance(value, int) and not isinstance(value, bool))


def _traffic_alerts(records):
    alerts = []
    for record in records:
        if record.get("density") == "HIGH":
            alerts.append({
                "analysis_id": str(record.get("analysis_id", "")),
                "location": record.get("location", "Unknown location"),
                "recorded_at": _json_value(record.get("recorded_at")),
                "message": "High density was detected in this recorded video. It is not a live traffic reading.",
            })
    return alerts[:10]


@platform_blueprint.errorhandler(ServerSelectionTimeoutError)
def handle_mongo_unavailable(_error):
    return _mongo_error()


@platform_blueprint.get("/admin/dashboard")
@require_auth("admin")
def admin_dashboard():
    analyses = _analysis_list(limit=500)
    supported = {category for record in analyses for category in record.get("supported_categories", [])}
    supported.update(
        category
        for record in analyses
        for category, count in record.get("vehicle_counts", {}).items()
        if count is not None
    )
    category_totals = {category: 0 if category in supported else None for category in VEHICLE_CATEGORIES}
    density_totals = Counter()
    for record in analyses:
        density = record.get("density")
        if density in {"LOW", "MEDIUM", "HIGH"}:
            density_totals[density] += 1
        for category, count in record.get("vehicle_counts", {}).items():
            if category in category_totals and isinstance(count, int):
                if category_totals[category] is not None:
                    category_totals[category] += count
    return jsonify({
        "users_total": database.users.count_documents({}),
        "users_active": database.users.count_documents({"active": True}),
        "videos_total": database.videos.count_documents({}),
        "analyses_total": database.analyses.count_documents({}),
        "vehicles_total": sum(count for count in category_totals.values() if count is not None),
        "vehicle_counts": category_totals,
        "latest_analyses": analyses[:8],
        "recent_activity": _json_value(list(database.videos.find({}, {"video_path": 0, "report_path": 0}).sort("created_at", DESCENDING).limit(8))),
        "traffic_alerts": _traffic_alerts(analyses),
        "density_overview": {level: density_totals[level] for level in ("LOW", "MEDIUM", "HIGH")},
        "data_note": "Counts summarize uploaded video analyses, not current road traffic.",
    })


@platform_blueprint.get("/user/dashboard")
@require_auth("user")
def user_dashboard():
    analyses = _analysis_list(limit=1000)
    latest_locations = _latest_by_location(analyses)
    location_records = list(latest_locations.values())
    supported = {category for record in location_records for category in record.get("supported_categories", [])}
    supported.update(
        category
        for record in location_records
        for category, count in record.get("vehicle_counts", {}).items()
        if count is not None
    )
    totals = {category: 0 if category in supported else None for category in VEHICLE_CATEGORIES}
    for record in location_records:
        for category, count in record.get("vehicle_counts", {}).items():
            if category in totals and totals[category] is not None and isinstance(count, int):
                totals[category] += count
    return jsonify({
        "locations": [_json_value(record) for record in latest_locations.values()],
        "vehicle_counts": totals,
        "total_vehicles": sum(count for count in totals.values() if count is not None),
        "traffic_alerts": _traffic_alerts(analyses),
        "history": analyses[:100],
        "latest_recorded_at": _json_value(analyses[0].get("recorded_at")) if analyses else None,
        "data_note": "This dashboard summarizes recorded videos. Values are not live traffic measurements.",
    })
@platform_blueprint.post("/traffic-requests")
@require_auth("user")
def create_traffic_request():
    data = request.get_json(silent=True) or {}
    location = str(data.get("location", "")).strip()

    if not location:
        return jsonify({
            "error": "Please enter a location."
        }), 400

    traffic_request = {
        "request_id": uuid.uuid4().hex,
        "user_id": str(g.current_user["_id"]),
        "user_name": g.current_user.get("name", ""),
        "location": location,
        "status": "pending",
        "created_at": datetime.now(timezone.utc),
        "updated_at": datetime.now(timezone.utc),
    }

    database.traffic_requests.insert_one(traffic_request)

    return jsonify(_json_value(traffic_request)), 201
@platform_blueprint.get("/traffic-requests")
@require_auth("user")
def user_traffic_requests():
    requests_list = database.traffic_requests.find(
        {"user_id": str(g.current_user["_id"])}
    ).sort("created_at", DESCENDING).limit(100)

    return jsonify([_json_value(item) for item in requests_list])


@platform_blueprint.get("/admin/traffic-requests")
@require_auth("admin")
def admin_traffic_requests():
    requests_list = database.traffic_requests.find(
        {}
    ).sort("created_at", DESCENDING).limit(200)

    return jsonify([_json_value(item) for item in requests_list])

@platform_blueprint.get("/admin/users")
@require_auth("admin")
def list_users():
    search = request.args.get("q", "").strip()
    query = {}
    if search:
        pattern = re.escape(search[:80])
        query["$or"] = [{"name": {"$regex": pattern, "$options": "i"}}, {"email": {"$regex": pattern, "$options": "i"}}]
    users = database.users.find(query).sort("created_at", DESCENDING).limit(200)
    return jsonify([public_user(user) for user in users])


@platform_blueprint.post("/admin/users")
@require_auth("admin")
def create_managed_user():
    data = request.get_json(silent=True) or {}
    name = str(data.get("name", "")).strip()
    email = str(data.get("email", "")).strip().lower()
    password = data.get("password", "")
    role = data.get("role", "user")
    if role not in {"user", "admin"}:
        return jsonify({"error": "Role must be user or admin."}), 400
    if not name or len(name) > 100 or "@" not in email or len(email) > 254:
        return jsonify({"error": "Enter a valid name and email."}), 400
    if not isinstance(password, str) or len(password) < 8 or len(password) > 128:
        return jsonify({"error": "Password must be between 8 and 128 characters."}), 400
    user = {
        "name": name,
        "email": email,
        "password_hash": make_password_hash(password),
        "role": role,
        "active": True,
        "created_at": datetime.now(timezone.utc),
        "last_login": None,
    }
    try:
        user["_id"] = database.users.insert_one(user).inserted_id
    except DuplicateKeyError:
        return jsonify({"error": "An account with this email already exists."}), 409
    return jsonify({"user": public_user(user)}), 201


@platform_blueprint.patch("/admin/users/<user_id>")
@require_auth("admin")
def update_user(user_id):
    try:
        object_id = ObjectId(user_id)
    except Exception:
        return jsonify({"error": "User not found."}), 404
    data = request.get_json(silent=True) or {}
    if "role" in data:
        return jsonify({"error": "Roles cannot be changed through user management."}), 400
    if not isinstance(data.get("active"), bool):
        return jsonify({"error": "Provide an active boolean."}), 400
    user = database.users.find_one({"_id": object_id})
    if not user:
        return jsonify({"error": "User not found."}), 404
    if str(user["_id"]) == str(g.current_user["_id"]):
        return jsonify({"error": "You cannot deactivate your own account."}), 400
    database.users.update_one({"_id": object_id}, {"$set": {"active": data["active"]}})
    user["active"] = data["active"]
    return jsonify({"user": public_user(user)})


@platform_blueprint.delete("/admin/users/<user_id>")
@require_auth("admin")
def delete_user(user_id):
    try:
        object_id = ObjectId(user_id)
    except Exception:
        return jsonify({"error": "User not found."}), 404
    user = database.users.find_one({"_id": object_id})
    if not user:
        return jsonify({"error": "User not found."}), 404
    if user.get("role") == "admin":
        return jsonify({"error": "Admin accounts cannot be deleted here."}), 403
    database.users.delete_one({"_id": object_id})
    return jsonify({"message": "User deleted."})


@platform_blueprint.get("/analyses")
@require_auth()
def list_analyses():
    query = {}
    location = request.args.get("location")
    if location in LOCATION_QUERIES:
        query["location"] = location
    return jsonify(_analysis_list(query, limit=1000))


@platform_blueprint.get("/analyses/<analysis_id>")
@require_auth()
def get_analysis(analysis_id):
    record = database.analyses.find_one(
        {"analysis_id": analysis_id},
        {"video_path": 0, "processed_file_path": 0, "report_path": 0},
    )
    if not record:
        return jsonify({"error": "Analysis not found."}), 404
    return jsonify(_json_value(record))


@platform_blueprint.patch("/admin/analyses/<analysis_id>")
@require_auth("admin")
def correct_analysis(analysis_id):
    data = request.get_json(silent=True) or {}
    counts = data.get("vehicle_counts")
    if not isinstance(counts, dict) or set(counts) != set(VEHICLE_CATEGORIES):
        return jsonify({"error": "Provide counts for all seven vehicle categories."}), 400
    analysis = database.analyses.find_one({"analysis_id": analysis_id})
    if not analysis:
        return jsonify({"error": "Analysis not found."}), 404
    originally_supported = set(analysis.get("supported_categories", []))
    invalid = any(
        value is None and category in originally_supported
        or value is not None and (not isinstance(value, int) or isinstance(value, bool) or value < 0)
        for category, value in counts.items()
    )
    if invalid:
        return jsonify({"error": "Corrected category counts must be non-negative integers."}), 400
    total = sum(value for value in counts.values() if value is not None)
    density = classify_density(
        total,
        analysis.get("avg_vehicles_per_frame", 0),
        analysis.get("occupancy_ratio", 0),
    )
    updated_at = datetime.now(timezone.utc)
    result = database.analyses.update_one(
        {"analysis_id": analysis_id},
        {"$set": {
            "vehicle_counts": counts,
            "total_vehicles": total,
            "density": density,
            "admin_corrected": True,
            "corrected_by": str(g.current_user["_id"]),
            "updated_at": updated_at,
        }},
    )
    if not result.matched_count:
        return jsonify({"error": "Analysis not found."}), 404
    corrected = database.analyses.find_one({"analysis_id": analysis_id})
    report_path = corrected.get("report_path")
    if report_path:
        temporary_path = f"{report_path}.tmp"
        with open(temporary_path, "wb") as report_file:
            report_file.write(generate_pdf_report(corrected, corrected.get("original_filename", "video")))
        os.replace(temporary_path, report_path)
    corrected.pop("_id", None)
    corrected.pop("video_path", None)
    corrected.pop("processed_file_path", None)
    corrected.pop("report_path", None)
    return jsonify(_json_value(corrected))


@platform_blueprint.post("/feedback")
@require_auth("user")
def submit_feedback():
    data = request.get_json(silent=True) or {}
    description = str(data.get("description", "")).strip()
    category = data.get("category", "feedback")
    if category not in {"feedback", "incorrect_information", "road_problem"}:
        return jsonify({"error": "Select a supported feedback category."}), 400
    if len(description) < 10 or len(description) > 3000:
        return jsonify({"error": "Description must be between 10 and 3000 characters."}), 400
    complaint = {
        "complaint_id": uuid.uuid4().hex,
        "user_id": str(g.current_user["_id"]),
        "user_name": g.current_user.get("name", ""),
        "category": category,
        "description": description,
        "status": "open",
        "admin_reply": "",
        "created_at": datetime.now(timezone.utc),
        "updated_at": datetime.now(timezone.utc),
    }
    database.complaints.insert_one(complaint)
    return jsonify(_json_value(complaint)), 201


@platform_blueprint.get("/feedback")
@require_auth()
def list_feedback():
    query = {} if g.current_user.get("role") == "admin" else {"user_id": str(g.current_user["_id"])}
    complaints = database.complaints.find(query).sort("created_at", DESCENDING).limit(200)
    return jsonify([_json_value(complaint) for complaint in complaints])


@platform_blueprint.patch("/admin/feedback/<complaint_id>")
@require_auth("admin")
def update_feedback(complaint_id):
    data = request.get_json(silent=True) or {}
    status = data.get("status")
    reply = data.get("admin_reply")
    if status not in {"open", "in_progress", "resolved"}:
        return jsonify({"error": "Status must be open, in_progress, or resolved."}), 400
    if not isinstance(reply, str) or len(reply) > 3000:
        return jsonify({"error": "Reply must be under 3000 characters."}), 400
    result = database.complaints.update_one(
        {"complaint_id": complaint_id},
        {"$set": {"status": status, "admin_reply": reply.strip(), "updated_at": datetime.now(timezone.utc)}},
    )
    if not result.matched_count:
        return jsonify({"error": "Feedback item not found."}), 404
    return jsonify(_json_value(database.complaints.find_one({"complaint_id": complaint_id})))


@platform_blueprint.get("/locations")
@require_auth()
def list_locations():
    records = _analysis_list(limit=1000)
    latest = _latest_by_location(records)

    locations = []

    for name in LOCATION_QUIERIES:
        location = geocode_location(name)
        locations.append({
            "name": name,
            "verified_place": location,
            "latest_analysis": latest.get(name),
        })

    return jsonify({
        "locations": locations,
        "map_source": "OpenStreetMap via Photon",
        "data_note": "Colored markers summarize the latest recorded video analysis at each verified location; they are not live traffic."
    })

@platform_blueprint.get("/routes/estimate")
@require_auth()
def estimate_route():
    origin = request.args.get("from", "")
    destination = request.args.get("to", "")
    if origin not in LOCATION_QUERIES or destination not in LOCATION_QUERIES:
        return jsonify({"error": "Choose from the four configured Bengaluru locations."}), 400
    try:
        route_data = get_driving_routes(origin, destination)
    except ValueError as error:
        return jsonify({"error": str(error)}), 422
    except RuntimeError as error:
        return jsonify({"error": str(error)}), 503
    analyses = _analysis_list(limit=1000)
    latest = _latest_by_location(analyses)
    route_data["location_readings"] = {
        location: latest.get(location)
        for location in (origin, destination)
    }
    for route in route_data["routes"]:
        route["distance_km"] = round(route["distance_meters"] / 1000, 2)
        route["journey_time_minutes"] = round(route["baseline_seconds"] / 60, 1)
        route["journey_time_without_congestion_minutes"] = round(route["baseline_seconds"] / 60, 1)
        route["additional_delay_minutes"] = None
    route_data["road_section_density_available"] = False
    route_data["journey_time_note"] = "Duration is the OSRM baseline estimate. Traffic-adjusted delay requires calibrated segment-speed measurements; endpoint vehicle counts alone are not used to invent one."
    return jsonify(_json_value(route_data))
