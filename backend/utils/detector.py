"""
Vehicle Detection Module using YOLOv8
Processes traffic videos frame-by-frame, detects and classifies vehicles,
draws bounding boxes, and computes traffic statistics.
"""

import cv2
import imageio_ffmpeg
import numpy as np
import os
import math
import subprocess
from ultralytics import YOLO
from services.bytetrack import configure_bytetrack_assignment
from services.classifier import CustomVehicleClassifier, VEHICLE_CATEGORIES, category_for_label
from services.density import classify_density


class CentroidTracker:
    """
    Simple centroid-based object tracker.
    Matches new detections to existing tracks based on Euclidean distance.
    """

    def __init__(self, max_distance=50, max_disappeared=30):
        self.next_id = 0
        self.objects = {}          # id -> centroid
        self.disappeared = {}      # id -> frames since last seen
        self.class_map = {}        # id -> vehicle class
        self.seen_classes = {}     # id -> most recently observed vehicle class
        self.max_distance = max_distance
        self.max_disappeared = max_disappeared

    def register(self, centroid, vehicle_class):
        self.objects[self.next_id] = centroid
        self.disappeared[self.next_id] = 0
        self.class_map[self.next_id] = vehicle_class
        self.seen_classes[self.next_id] = vehicle_class
        self.next_id += 1

    def deregister(self, object_id):
        del self.objects[object_id]
        del self.disappeared[object_id]
        del self.class_map[object_id]

    def update(self, detections):
        """
        detections: list of (centroid_x, centroid_y, vehicle_class)
        Returns dict of id -> (centroid, vehicle_class)
        """
        if len(detections) == 0:
            for oid in list(self.disappeared.keys()):
                self.disappeared[oid] += 1
                if self.disappeared[oid] > self.max_disappeared:
                    self.deregister(oid)
            return self.objects

        input_centroids = np.array([(d[0], d[1]) for d in detections])
        input_classes = [d[2] for d in detections]

        if len(self.objects) == 0:
            for i in range(len(input_centroids)):
                self.register(input_centroids[i], input_classes[i])
        else:
            object_ids = list(self.objects.keys())
            object_centroids = np.array(list(self.objects.values()))

            # Compute distance matrix
            D = np.zeros((len(object_centroids), len(input_centroids)))
            for i, oc in enumerate(object_centroids):
                for j, ic in enumerate(input_centroids):
                    D[i, j] = math.dist(oc, ic)

            rows = D.min(axis=1).argsort()
            cols = D.argmin(axis=1)[rows]

            used_rows = set()
            used_cols = set()

            for (row, col) in zip(rows, cols):
                if row in used_rows or col in used_cols:
                    continue
                if D[row, col] > self.max_distance:
                    continue

                oid = object_ids[row]
                self.objects[oid] = input_centroids[col]
                self.class_map[oid] = input_classes[col]
                self.seen_classes[oid] = input_classes[col]
                self.disappeared[oid] = 0
                used_rows.add(row)
                used_cols.add(col)

            unused_rows = set(range(len(object_centroids))) - used_rows
            unused_cols = set(range(len(input_centroids))) - used_cols

            for row in unused_rows:
                oid = object_ids[row]
                self.disappeared[oid] += 1
                if self.disappeared[oid] > self.max_disappeared:
                    self.deregister(oid)

            for col in unused_cols:
                self.register(input_centroids[col], input_classes[col])

        return self.objects

    def get_counts(self):
        """Returns count of unique vehicles seen per class."""
        counts = {}
        for cls in self.seen_classes.values():
            counts[cls] = counts.get(cls, 0) + 1
        return counts


class VehicleDetector:
    """
    YOLOv8-based vehicle detector and classifier.
    
    Supported vehicle types:
    - Car (COCO class 2)
    - Motorcycle (COCO class 3)
    - Bus (COCO class 5)
    - Truck (COCO class 7)
    - Bicycle (COCO class 1)
    
    The pretrained COCO model supports only the five vehicle classes listed
    here. Other road users, including auto-rickshaws, are not classified.
    """

    # COCO class IDs -> model labels. Counts use the public seven-category schema.
    COCO_VEHICLE_MAP = {
        1: "Bicycles",
        2: "Cars",
        3: "Bikes/Motorcycles",
        5: "Buses",
        7: "Trucks",
    }

    # Distinct colors (BGR) for each vehicle type
    VEHICLE_COLORS = {
        "Cars": (255, 130, 59),
        "Bikes/Motorcycles": (0, 158, 245),
        "Buses": (129, 185, 16),
        "Trucks": (68, 68, 239),
        "Auto-rickshaws": (207, 92, 139),
        "Bicycles": (212, 182, 6),
        "Vans": (180, 90, 190),
    }

    VEHICLE_TYPES = VEHICLE_CATEGORIES
    DEFAULT_CONFIDENCE = 0.4
    FRAME_STRIDE = 3
    MAX_VEHICLES_PER_FRAME = 30

    def __init__(self, model_path="yolov8n.pt", confidence=DEFAULT_CONFIDENCE):
        """
        Initialize the detector.
        The YOLOv8n model (~6MB) downloads automatically on first use.
        """
        self.model = YOLO(model_path)
        self.confidence = confidence
        self.tracking_assignment = configure_bytetrack_assignment()
        self.classifier = CustomVehicleClassifier()
        model_names = self.model.names
        self.model_categories = {
            category_for_label(label)
            for label in model_names.values()
            if category_for_label(label)
        }
        generic_vehicle = any(
            str(label).strip().lower().replace("_", " ") in {"vehicle", "road vehicle"}
            for label in model_names.values()
        )
        self.supported_categories = set(self.model_categories)
        if self.classifier.ready and generic_vehicle:
            self.supported_categories.update(self.VEHICLE_TYPES)
        is_default_model = os.path.basename(os.fspath(model_path)).lower() == "yolov8n.pt"
        self.model_mode = (
            "custom CNN + YOLO"
            if self.classifier.ready and generic_vehicle
            else "custom YOLO"
            if not is_default_model
            else "pretrained COCO demo"
        )

    def process_video(self, video_path, output_path, progress_callback=None):
        """
        Process a video file: detect vehicles frame by frame, draw bounding
        boxes, track unique vehicles, and compute statistics.

        Args:
            video_path: Path to the input video file.
            output_path: Path to save the processed output video.

        Returns:
            dict with vehicle_counts, total_vehicles, density, congestion_level,
            fps, total_frames, resolution, frame_vehicle_counts.
        """
        cap = cv2.VideoCapture(video_path)
        if not cap.isOpened():
            raise ValueError(f"Cannot open video: {video_path}")

        fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
        width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
        height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
        total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        if width <= 0 or height <= 0:
            cap.release()
            raise ValueError("Video has invalid dimensions or contains no readable frames")

        # Ensure output is .mp4
        if not output_path.endswith('.mp4'):
            output_path = os.path.splitext(output_path)[0] + '.mp4'

        fourcc = cv2.VideoWriter_fourcc(*'mp4v')
        out = cv2.VideoWriter(output_path, fourcc, fps, (width, height))
        if not out.isOpened():
            cap.release()
            raise ValueError("Could not create the processed MP4 video")

        self.model.predictor = None
        all_vehicle_classes = {}
        frame_vehicle_counts = []  # vehicles per frame (for congestion)
        frame_occupancy = []
        process_every_n = self.FRAME_STRIDE
        frame_idx = 0
        last_processed_frame = None

        def partial_counts():
            counts = {category: (0 if category in self.supported_categories else None) for category in self.VEHICLE_TYPES}
            for category in all_vehicle_classes.values():
                if counts.get(category) is not None:
                    counts[category] += 1
            return counts

        while cap.isOpened():
            ret, frame = cap.read()
            if not ret:
                break

            if frame_idx % process_every_n == 0:
                results = self.model.track(
                    frame,
                    conf=self.confidence,
                    persist=True,
                    tracker="bytetrack.yaml",
                    verbose=False,
                )
                detection_count = 0
                occupied_area = 0

                for result in results:
                    boxes = result.boxes
                    if boxes is None or boxes.id is None:
                        continue

                    for box in boxes:
                        cls_id = int(box.cls[0])
                        conf = float(box.conf[0])
                        raw_label = self.model.names.get(cls_id, str(cls_id))
                        vehicle_type = category_for_label(raw_label)
                        generic_vehicle = str(raw_label).strip().lower().replace("_", " ") in {"vehicle", "road vehicle"}
                        if not vehicle_type and not generic_vehicle:
                            continue

                        x1, y1, x2, y2 = map(int, box.xyxy[0])
                        track_id = int(box.id[0])
                        if generic_vehicle and self.classifier.ready:
                            crop = frame[max(0, y1):min(height, y2), max(0, x1):min(width, x2)]
                            prediction = self.classifier.classify(crop)
                            if prediction:
                                vehicle_type = prediction["category"]
                                conf = prediction["confidence"]
                        if vehicle_type:
                            all_vehicle_classes[track_id] = vehicle_type
                            detection_count += 1
                        occupied_area += max(0, x2 - x1) * max(0, y2 - y1)

                        # Draw bounding box
                        display_label = vehicle_type or str(raw_label)
                        color = self.VEHICLE_COLORS.get(display_label, (160, 170, 180))
                        cv2.rectangle(frame, (x1, y1), (x2, y2), color, 2)

                        # Draw label background
                        label = f"{display_label} #{track_id} {conf:.0%}"
                        (label_w, label_h), baseline = cv2.getTextSize(
                            label, cv2.FONT_HERSHEY_SIMPLEX, 0.5, 1
                        )
                        cv2.rectangle(
                            frame,
                            (x1, y1 - label_h - 10),
                            (x1 + label_w + 5, y1),
                            color, -1
                        )
                        cv2.putText(
                            frame, label,
                            (x1 + 2, y1 - 5),
                            cv2.FONT_HERSHEY_SIMPLEX, 0.5,
                            (255, 255, 255), 1, cv2.LINE_AA
                        )

                frame_vehicle_counts.append(detection_count)
                frame_occupancy.append(min(occupied_area / (width * height), 1.0))

                last_processed_frame = frame.copy()
                out.write(frame)
            else:
                # Write last processed frame for skipped frames
                if last_processed_frame is not None:
                    out.write(last_processed_frame)
                else:
                    out.write(frame)

            frame_idx += 1
            if progress_callback and total_frames > 0 and frame_idx % (process_every_n * 10) == 0:
                counts = partial_counts()
                progress_callback(
                    min(round(frame_idx / total_frames * 100), 99),
                    {"vehicle_counts": counts, "total_vehicles": sum(value for value in counts.values() if value is not None), "processed_frames": len(frame_vehicle_counts)},
                )

        cap.release()
        out.release()

        if frame_idx == 0:
            raise ValueError("Video contains no readable frames")

        browser_output_path = f"{output_path}.h264.mp4"
        try:
            subprocess.run(
                [
                    imageio_ffmpeg.get_ffmpeg_exe(),
                    "-y",
                    "-loglevel",
                    "error",
                    "-i",
                    output_path,
                    "-an",
                    "-c:v",
                    "libx264",
                    "-preset",
                    "fast",
                    "-crf",
                    "23",
                    "-pix_fmt",
                    "yuv420p",
                    "-movflags",
                    "+faststart",
                    browser_output_path,
                ],
                check=True,
                capture_output=True,
                timeout=600,
            )
            os.replace(browser_output_path, output_path)
        except (subprocess.CalledProcessError, subprocess.TimeoutExpired) as error:
            raise ValueError("Could not encode the processed video for browser playback") from error
        finally:
            if os.path.exists(browser_output_path):
                os.remove(browser_output_path)

        vehicle_counts = partial_counts()

        total_vehicles = sum(count for count in vehicle_counts.values() if count is not None)
        occupancy_ratio = sum(frame_occupancy) / len(frame_occupancy) if frame_occupancy else 0.0

        # Compute congestion level (0.0 - 1.0)
        if len(frame_vehicle_counts) > 0:
            avg_vehicles_per_frame = sum(frame_vehicle_counts) / len(frame_vehicle_counts)
            # Normalize: assume max ~30 vehicles per frame is full congestion
            congestion = min(avg_vehicles_per_frame / self.MAX_VEHICLES_PER_FRAME, 1.0)
        else:
            avg_vehicles_per_frame = 0
            congestion = 0.0

        density = classify_density(total_vehicles, avg_vehicles_per_frame, occupancy_ratio)

        congestion_status = (
            "Heavy congestion" if congestion >= 0.67
            else "Moderate congestion" if congestion >= 0.34
            else "Free-flow estimate"
        )

        if progress_callback:
            progress_callback(
                100,
                {"vehicle_counts": vehicle_counts, "total_vehicles": total_vehicles, "processed_frames": len(frame_vehicle_counts)},
            )

        return {
            "vehicle_counts": vehicle_counts,
            "total_vehicles": total_vehicles,
            "density": density,
            "occupancy_ratio": round(occupancy_ratio, 4),
            "occupancy_method": "sum of detected bounding-box areas divided by frame area; not a road-surface mask",
            "congestion_level": round(congestion, 2),
            "congestion_status": congestion_status,
            "supported_categories": sorted(self.supported_categories),
            "unavailable_categories": [category for category, count in vehicle_counts.items() if count is None],
            "model_mode": self.model_mode,
            "average_speed_kmh": None,
            "speed_status": "Camera calibration required",
            "fps": round(fps, 1),
            "total_frames": total_frames,
            "processed_frames": len(frame_vehicle_counts),
            "resolution": f"{width}x{height}",
            "avg_vehicles_per_frame": round(avg_vehicles_per_frame, 1),
        }
