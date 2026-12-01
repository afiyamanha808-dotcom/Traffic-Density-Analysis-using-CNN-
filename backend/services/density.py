"""Shared recorded-video density and congestion heuristics."""


def classify_density(total_vehicles, average_vehicles_per_frame, occupancy_ratio):
    if total_vehicles >= 50 or (average_vehicles_per_frame >= 12 and occupancy_ratio >= 0.15):
        return "HIGH"
    if total_vehicles >= 20 or (average_vehicles_per_frame >= 4 and occupancy_ratio >= 0.08):
        return "MEDIUM"
    return "LOW"
