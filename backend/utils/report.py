"""
Report generation module.
Generates CSV reports from traffic analysis results.
"""

import csv
import html
import io
from datetime import datetime
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.graphics.charts.barcharts import VerticalBarChart
from reportlab.graphics.charts.piecharts import Pie
from reportlab.graphics.shapes import Drawing
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


def generate_report(analysis_results, filename):
    """
    Generate a CSV report from analysis results.

    Args:
        analysis_results: dict with vehicle_counts, total_vehicles, density, etc.
        filename: original video filename.

    Returns:
        CSV content as a string.
    """
    output = io.StringIO()
    writer = csv.writer(output)

    # Header section
    writer.writerow(["Smart Traffic Analysis and Vehicle Detection System"])
    writer.writerow(["Generated", datetime.now().strftime("%Y-%m-%d %H:%M:%S")])
    writer.writerow(["Source Video", filename])
    writer.writerow(["Location", analysis_results.get("location", "N/A")])
    writer.writerow(["Recording Date", analysis_results.get("recording_date", "N/A")])
    writer.writerow(["Recording Time", analysis_results.get("recording_time", "N/A")])
    writer.writerow(["Analysis Completed", analysis_results.get("analysis_completed_at", "N/A")])
    writer.writerow([])

    # Video info
    writer.writerow(["Video Information"])
    writer.writerow(["Resolution", analysis_results.get("resolution", "N/A")])
    writer.writerow(["FPS", analysis_results.get("fps", "N/A")])
    writer.writerow(["Total Frames", analysis_results.get("total_frames", "N/A")])
    writer.writerow([])

    # Vehicle counts
    writer.writerow(["Vehicle Classification Results"])
    writer.writerow(["Vehicle Type", "Count", "Percentage"])

    vehicle_counts = analysis_results.get("vehicle_counts", {})
    total = analysis_results.get("total_vehicles", 0)

    for vehicle_type, count in vehicle_counts.items():
        if count is None:
            writer.writerow([vehicle_type, "Not supported by configured model", "N/A"])
            continue
        pct = f"{(count / total * 100):.1f}%" if total > 0 else "0.0%"
        writer.writerow([vehicle_type, count, pct])

    writer.writerow([])
    writer.writerow(["Total Vehicles", total])
    writer.writerow([])

    # Traffic analysis
    writer.writerow(["Traffic Analysis"])
    writer.writerow(["Traffic Density", analysis_results.get("density", "N/A")])
    writer.writerow(["Congestion Level", f"{analysis_results.get('congestion_level', 0) * 100:.0f}%"])
    writer.writerow(["Congestion Status", analysis_results.get("congestion_status", "N/A")])
    writer.writerow(["Traffic Alert", analysis_results.get("traffic_alert", "N/A")])
    writer.writerow(["Avg Vehicles/Frame", analysis_results.get("avg_vehicles_per_frame", "N/A")])

    return output.getvalue()


def generate_pdf_report(analysis_results, filename):
    """Generate a printable PDF report from a completed analysis."""
    output = io.BytesIO()
    document = SimpleDocTemplate(
        output,
        pagesize=A4,
        rightMargin=18 * mm,
        leftMargin=18 * mm,
        topMargin=18 * mm,
        bottomMargin=18 * mm,
    )
    styles = getSampleStyleSheet()
    content = [
        Paragraph("Smart Traffic Analysis and Vehicle Detection System", styles["Title"]),
        Paragraph(f"Source video: {html.escape(filename)}", styles["Normal"]),
        Paragraph(f"Generated: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}", styles["Normal"]),
        Spacer(1, 8 * mm),
    ]

    video_rows = [
        ["Video Information", "Value"],
        ["Location", str(analysis_results.get("location", "N/A"))],
        ["Recording date", str(analysis_results.get("recording_date", "N/A"))],
        ["Recording time", str(analysis_results.get("recording_time", "N/A"))],
        ["Analysis completed", str(analysis_results.get("analysis_completed_at", "N/A"))],
        ["Travel direction", str(analysis_results.get("travel_direction", "N/A"))],
        ["Resolution", str(analysis_results.get("resolution", "N/A"))],
        ["Frame rate", str(analysis_results.get("fps", "N/A"))],
        ["Total frames", str(analysis_results.get("total_frames", "N/A"))],
        ["Traffic density", str(analysis_results.get("density", "N/A"))],
        ["Congestion estimate", f"{analysis_results.get('congestion_level', 0) * 100:.0f}%"],
        ["Congestion status", str(analysis_results.get("congestion_status", "N/A"))],
        ["Traffic alert", str(analysis_results.get("traffic_alert", "N/A"))],
    ]
    content.append(Table(video_rows, colWidths=[75 * mm, 95 * mm], repeatRows=1, style=TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#17365D")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CFD8E3")),
        ("PADDING", (0, 0), (-1, -1), 7),
    ])))
    content.append(Spacer(1, 8 * mm))

    vehicle_rows = [["Vehicle class", "Unique count", "Share"]]
    vehicle_counts = analysis_results.get("vehicle_counts", {})
    total = analysis_results.get("total_vehicles", 0)
    for vehicle_type, count in vehicle_counts.items():
        if count is None:
            vehicle_rows.append([vehicle_type, "Not supported by configured model", "N/A"])
            continue
        percentage = count / total * 100 if total else 0
        vehicle_rows.append([vehicle_type, str(count), f"{percentage:.1f}%"])
    vehicle_rows.append(["Total", str(total), "100.0%" if total else "0.0%"])
    content.append(Table(vehicle_rows, colWidths=[75 * mm, 45 * mm, 50 * mm], repeatRows=1, style=TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#17365D")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("BACKGROUND", (0, -1), (-1, -1), colors.HexColor("#E8EEF5")),
        ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CFD8E3")),
        ("PADDING", (0, 0), (-1, -1), 7),
    ])))
    chart_counts = [(name, count) for name, count in vehicle_counts.items() if isinstance(count, int) and not isinstance(count, bool)]
    if chart_counts:
        names, values = zip(*chart_counts)
        chart = VerticalBarChart()
        chart.x = 40
        chart.y = 25
        chart.width = 400
        chart.height = 125
        chart.data = [values]
        chart.categoryAxis.categoryNames = list(names)
        chart.categoryAxis.labels.fontSize = 7
        chart.categoryAxis.labels.boxAnchor = "ne"
        chart.categoryAxis.labels.angle = 25
        chart.valueAxis.valueMin = 0
        chart.valueAxis.valueMax = max(1, max(values))
        chart.valueAxis.valueStep = max(1, chart.valueAxis.valueMax // 4)
        chart.valueAxis.labels.fontSize = 7
        chart.bars[0].fillColor = colors.HexColor("#287fb7")
        bar_drawing = Drawing(480, 165)
        bar_drawing.add(chart)
        content.append(Spacer(1, 5 * mm))
        content.append(Paragraph("Vehicle distribution", styles["Heading2"]))
        content.append(bar_drawing)

        positive = [(name, count) for name, count in chart_counts if count > 0]
        if positive:
            pie = Pie()
            pie.x = 150
            pie.y = 8
            pie.width = 130
            pie.height = 130
            pie.data = [count for _, count in positive]
            pie.labels = [name for name, _ in positive]
            pie.sideLabels = True
            pie.slices.strokeWidth = 0.4
            pie_drawing = Drawing(480, 150)
            pie_drawing.add(pie)
            content.append(Paragraph("Class share", styles["Heading2"]))
            content.append(pie_drawing)
    content.append(Spacer(1, 8 * mm))
    content.append(Paragraph(
        "Density and congestion are video-level estimates. Vehicle-box occupancy is not a road-surface mask; "
        "speed and traffic-adjusted journey delay are unavailable without camera and route-segment calibration. "
        "Counts shown as not supported were not detected or reported.",
        styles["BodyText"],
    ))

    document.build(content)
    return output.getvalue()
