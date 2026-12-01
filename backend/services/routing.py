"""OpenStreetMap geocoding and OSRM routing; no local road geometry is invented."""

import threading
import time
import requests


LOCATION_QUERIES = {
    "Bannerghatta": "Bannerghatta Road, Bengaluru, Karnataka, India",
    "Dairy Circle": "Dairy Circle, Bengaluru, Karnataka, India",
    "Adugodi": "Adugodi, Bengaluru, Karnataka, India",
    "Jayadeva": "Jayadeva Hospital, Bengaluru, Karnataka, India",
}

_PHOTON_URL = "https://photon.komoot.io/api/"
_EXPECTED_OSM_NAMES = {
    "Bannerghatta": ("bannerghatta road",),
    "Dairy Circle": ("bengaluru dairy circle", "dairy circle underpass", "dairy circle flyover"),
    "Adugodi": ("adugodi",),
    "Jayadeva": ("jayadeva hospital", "jayadeva hospital underpass"),
}
_OSRM_URL = "https://router.project-osrm.org/route/v1/driving"
_cache = {}
_request_lock = threading.Lock()
_last_geocode_request = 0.0


def geocode_location(name):
    """Resolve a configured Bengaluru landmark using OSM; reject ambiguous matches."""
    global _last_geocode_request
    if name not in LOCATION_QUERIES:
        return None
    if name in _cache:
        return _cache[name]

    with _request_lock:
        if name in _cache:
            return _cache[name]
        delay = 1.1 - (time.monotonic() - _last_geocode_request)
        if delay > 0:
            time.sleep(delay)
        try:
            response = requests.get(
                _PHOTON_URL,
                params={"q": LOCATION_QUERIES[name], "lang": "en", "limit": 10},
                headers={"User-Agent": "SmartTrafficAnalysisStudentProject/1.0"},
                timeout=8,
            )
            response.raise_for_status()
            features = response.json().get("features", [])
        except (requests.RequestException, ValueError):
            return None
        finally:
            _last_geocode_request = time.monotonic()

        excluded_terms = ("mother dairy", "yelahanka")
        match = None
        for feature in features:
            properties = feature.get("properties", {})
            searchable = " ".join(str(properties.get(key, "")) for key in ("name", "street", "locality", "district")).lower()
            feature_name = str(properties.get("name", "")).lower()
            state = str(properties.get("state", "")).lower()
            country = str(properties.get("countrycode", "")).lower()
            if country != "in" or (state and state != "karnataka"):
                continue
            if any(term in searchable for term in excluded_terms):
                continue
            if not any(term == feature_name or feature_name.startswith(f"{term} ") for term in _EXPECTED_OSM_NAMES[name]):
                continue
            coordinates = feature.get("geometry", {}).get("coordinates", [])
            if len(coordinates) < 2:
                continue
            longitude, latitude = coordinates[:2]
            if not (12.8 <= latitude <= 13.05 and 77.45 <= longitude <= 77.75):
                continue
            match = feature
            break

        if not match:
            return None
        properties = match.get("properties", {})
        longitude, latitude = match["geometry"]["coordinates"][:2]
        place = {
            "name": name,
            "latitude": float(latitude),
            "longitude": float(longitude),
            "display_name": ", ".join(filter(None, [properties.get("name"), properties.get("district"), properties.get("state"), properties.get("country")])),
            "source": "OpenStreetMap via Photon",
        }
        _cache[name] = place
        return place


def get_driving_routes(origin_name, destination_name):
    """Return real driving routes and OSRM baseline durations for mapped endpoints."""
    origin = geocode_location(origin_name)
    destination = geocode_location(destination_name)
    if not origin or not destination:
        raise ValueError("Road locations could not be verified using OpenStreetMap.")
    if origin_name == destination_name:
        raise ValueError("Choose two different locations.")

    coordinates = (
        f"{origin['longitude']},{origin['latitude']};"
        f"{destination['longitude']},{destination['latitude']}"
    )
    try:
        response = requests.get(
            f"{_OSRM_URL}/{coordinates}",
            params={"overview": "full", "geometries": "geojson", "alternatives": "true", "steps": "false"},
            timeout=15,
        )
        response.raise_for_status()
        data = response.json()
    except (requests.RequestException, ValueError) as error:
        raise RuntimeError("The OpenStreetMap routing service is temporarily unavailable.") from error

    if data.get("code") != "Ok" or not data.get("routes"):
        raise ValueError("No road route was returned for these locations.")

    routes = []
    for index, route in enumerate(data["routes"]):
        routes.append({
            "route_id": index,
            "distance_meters": round(route["distance"]),
            "baseline_seconds": round(route["duration"]),
            "geometry": route["geometry"],
        })
    return {
        "origin": origin,
        "destination": destination,
        "routes": routes,
        "source": "OpenStreetMap / OSRM",
        "traffic_adjustment_available": False,
        "traffic_adjustment_reason": "No calibrated speed measurements are available for the road segments on this route.",
    }
