# Smart Traffic Analysis and Vehicle Detection System

**Subtitle:** Real-Time Vehicle Detection and Traffic Monitoring Using CNN.

This React, Flask, MongoDB, OpenCV, and YOLO application analyzes manually recorded road videos. It does not connect to CCTV and does not present saved footage as live traffic.

## Features

- Separate User and Admin sign-in, secure scrypt password hashes, role checks on protected APIs, token revocation on logout, and MongoDB-backed users.
- Public welcome page, User/Admin dashboards, User-only route search and feedback, and Admin-only video upload, user management, analysis correction, and complaint handling.
- MP4/AVI recording upload with location, recording date/time, direction, file-derived duration, automatic analysis option, and manual Start Analysis.
- OpenCV frame processing, YOLO detection, Ultralytics ByteTrack IDs, H.264 processed video, per-video counts, and MongoDB analysis history.
- Recharts for distribution, daily/weekly history, and density; Leaflet with OpenStreetMap locations and OSRM road routes.
- PDF/CSV reports generated from saved analysis and regenerated after Admin corrections.
- Training utility to extract unannotated frames from video datasets without changing the Admin video-upload workflow.

## Requirements

- Python 3.10.11. Use the existing complete `backend/venv` environment; `backend/venv310` contains Flask only.
- MongoDB listening at `mongodb://127.0.0.1:27017`, or set `MONGO_URI` to your MongoDB server.
- Node.js and npm.
- The first default-model analysis downloads `backend/models/yolov8n.pt` if it is not already present.
- Map geocoding and route estimates require internet access to OpenStreetMap Photon/OSRM; map tiles are from OpenStreetMap.

## Start the Application

In the first PowerShell terminal, from the project root:

```powershell
Set-Location .\backend
.\venv\Scripts\Activate.ps1
$env:MONGO_URI = "mongodb://127.0.0.1:27017"
$env:SECRET_KEY = [guid]::NewGuid().ToString() + [guid]::NewGuid().ToString()
python create_admin.py
python app.py
```

`create_admin.py` is an interactive one-time bootstrap: it prompts for an Admin name, email, and password without echoing the password. It refuses to create a second initial Admin. Further accounts can be provisioned from the Admin dashboard. Keep the same `SECRET_KEY` in the shell when restarting Flask; set it to a persistent secret for a longer-lived deployment. `backend/.env.example` lists supported variables; the example file is not loaded automatically.

In a second PowerShell terminal:

```powershell
Set-Location .\frontend
npm install
npm start
```

Open **http://localhost:3000**. Public User registration is available from the welcome page. There is no public Admin registration or role selector.

## Environment Variables

- `MONGO_URI`: MongoDB connection string (default `mongodb://127.0.0.1:27017`).
- `MONGO_DATABASE`: database name (default `smart_traffic`).
- `SECRET_KEY`: stable secret used to sign short-lived bearer tokens.
- `FRONTEND_ORIGINS`: comma-separated allowed frontend origins (default localhost ports 3000).
- `VEHICLE_DETECTION_MODEL`: optional custom Ultralytics YOLO weights path.
- `CUSTOM_CNN_MODEL_PATH`: optional trained TorchScript CNN classifier path.
- `ADMIN_BOOTSTRAP_TOKEN`: optional one-time protected HTTP bootstrap; the local interactive CLI is preferred.

## Vehicle Models and Honest Scope

The default pretrained COCO YOLOv8n model supports cars, motorcycles, buses, trucks, and bicycles. It does **not** support auto-rickshaws or vans. Those categories are returned as unavailable (`null`), not as zero detections. No trained seven-class model is bundled. The UI labels the default model as a COCO demo and does not claim seven-class accuracy.

For a custom seven-class detector, set `VEHICLE_DETECTION_MODEL` to trusted trained YOLO weights whose class names map to the seven categories. For the separate CNN integration, configure a trained TorchScript crop classifier at `CUSTOM_CNN_MODEL_PATH`; it must accept an ImageNet-normalized RGB 224x224 tensor and return seven logits in this order: Cars, Bikes/Motorcycles, Buses, Trucks, Auto-rickshaws, Bicycles, Vans. The classifier is used only when the detector supplies a generic `vehicle`/`road vehicle` box. Missing or incompatible weights are not replaced with sample predictions.

Ultralytics ByteTrack assigns unique track IDs within each uploaded video. On Windows hosts where Application Control blocks the native `lap` DLL, the integration uses Ultralytics' supported NumPy assignment fallback; it remains ByteTrack, not centroid counting.

Speed is unavailable until camera perspective and ground-plane distance are calibrated. Density uses unique vehicle counts and a bounding-box occupancy proxy, not a road-surface segmentation mask: HIGH at 50 or more unique vehicles, or sustained sampled-frame traffic (at least 12 detections/frame and at least 15% box occupancy); MEDIUM at 20 or more, or at least 4 detections/frame and 8% occupancy; otherwise LOW. Congestion is a separate average-detections-per-frame indicator. These are estimates, not calibrated road-capacity values.

## Map and Journey Estimates

Configured location names are resolved through Photon/OpenStreetMap, and route geometry/distance/baseline duration come from OSRM. Unverified locations are not plotted. The route line is real map geometry; it is not colored as a road-section measurement because the uploaded videos do not provide georeferenced segment speeds. Journey duration is the OSRM baseline; without calibrated segment speeds, traffic-adjusted delay is unavailable and is not inferred from vehicle counts. Alternative routes are shown only when OSRM returns them.

High-density alerts refer to the recording timestamp in a saved analysis. A single video cannot predict when congestion will clear. Dashboards poll saved history; they are not live traffic monitors.

## Training Frame Extraction

Extract frames for a dataset while keeping Admin input as video files:

```powershell
Set-Location .\backend
.\venv\Scripts\Activate.ps1
python .\training\extract_frames.py .\path\to\recorded-videos .\path\to\dataset-frames --interval-seconds 1
```

The utility writes JPEG frames and a CSV manifest with blank labels. Annotate frames and train/evaluate a model before configuring custom weights. Extracted frames are not detection results or ground truth labels.

## API Overview

| Method | Route | Access |
| --- | --- | --- |
| GET | `/api/health` | Public service/model/database status |
| POST | `/api/auth/register` | Public; always creates User role |
| POST | `/api/auth/user/login` | User login |
| POST | `/api/auth/admin/login` | Admin login |
| POST | `/api/auth/logout` | Authenticated; revokes token |
| POST | `/api/auth/admin/bootstrap` | Optional bootstrap token; initial Admin only |
| POST | `/api/admin/videos` or `/api/upload` | Admin; upload video and metadata |
| POST | `/api/admin/videos/<video_id>/analyze` | Admin; start manual analysis |
| GET | `/api/job/<job_id>` | Admin; status, progress, and partial counts |
| GET | `/api/admin/videos` | Admin upload history |
| GET | `/api/admin/dashboard` | Admin dashboard summary |
| GET | `/api/user/dashboard` | User traffic summary |
| GET | `/api/admin/users` | Admin user search/management |
| GET | `/api/analyses` and `/api/analyses/<id>` | Authenticated history/detail |
| GET | `/api/locations` | Authenticated, OSM-verified locations and latest analysis |
| GET | `/api/routes/estimate?from=...&to=...` | Authenticated OSRM baseline route |
| GET | `/api/video/<filename>` | Authenticated processed-video streaming |
| GET | `/api/report/<filename>?format=pdf` | Authenticated PDF report (CSV is default) |
| POST/GET | `/api/feedback` | User submissions and own reports |
| GET/PATCH | `/api/feedback`, `/api/admin/feedback/<id>` | Admin complaint review and reply |

## Data Storage

MongoDB stores users, uploaded-video metadata and paths, completed analyses, and feedback. Source videos are written under `backend/uploads/videos/`, processed H.264 videos under `backend/uploads/processed/`, and PDF reports under `backend/reports/`. Completed analysis records are the source for dashboards, charts, history, alerts, and reports.

The app has no bundled real traffic dataset, no trained custom CNN, and no demo traffic measurements presented as actual results. Build and API checks can run without a GPU; CPU video analysis may take longer.
