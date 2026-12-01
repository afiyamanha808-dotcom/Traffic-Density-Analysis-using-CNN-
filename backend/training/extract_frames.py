"""Extract unannotated training frames from recorded MP4/AVI source videos."""

import argparse
import csv
from pathlib import Path
import cv2


def extract_frames(source, output_dir, interval_seconds):
    video_paths = [source] if source.is_file() else sorted(
        path for path in source.rglob("*") if path.suffix.lower() in {".mp4", ".avi"}
    )
    if not video_paths:
        raise ValueError("No MP4 or AVI videos were found.")

    output_dir.mkdir(parents=True, exist_ok=True)
    manifest_path = output_dir / "frames_manifest.csv"
    extracted = 0
    with manifest_path.open("w", newline="", encoding="utf-8") as manifest_file:
        writer = csv.writer(manifest_file)
        writer.writerow(["frame_file", "source_video", "frame_number", "timestamp_ms", "label"])
        for video_path in video_paths:
            capture = cv2.VideoCapture(str(video_path))
            if not capture.isOpened():
                continue
            fps = capture.get(cv2.CAP_PROP_FPS) or 30.0
            frame_interval = max(1, round(fps * interval_seconds))
            video_output = output_dir / video_path.stem
            video_output.mkdir(parents=True, exist_ok=True)
            frame_number = 0
            while True:
                success, frame = capture.read()
                if not success:
                    break
                if frame_number % frame_interval == 0:
                    timestamp_ms = capture.get(cv2.CAP_PROP_POS_MSEC)
                    frame_name = f"{video_path.stem}_{frame_number:08d}.jpg"
                    frame_path = video_output / frame_name
                    if not cv2.imwrite(str(frame_path), frame):
                        capture.release()
                        raise OSError(f"Could not write frame {frame_path}")
                    writer.writerow([str(frame_path.relative_to(output_dir)), str(video_path), frame_number, round(timestamp_ms, 2), ""])
                    extracted += 1
                frame_number += 1
            capture.release()
    return extracted, manifest_path


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="A video file or folder containing MP4/AVI training videos")
    parser.add_argument("output", type=Path, help="Folder for extracted JPEG frames and an unlabelled CSV manifest")
    parser.add_argument("--interval-seconds", type=float, default=1.0, help="Frame sampling interval (default: 1 second)")
    arguments = parser.parse_args()
    if not arguments.source.exists():
        parser.error("Source path does not exist.")
    if arguments.interval_seconds <= 0:
        parser.error("Interval must be greater than zero.")
    count, manifest = extract_frames(arguments.source, arguments.output, arguments.interval_seconds)
    print(f"Extracted {count} unlabelled frames. Annotate them before training: {manifest}")


if __name__ == "__main__":
    main()
