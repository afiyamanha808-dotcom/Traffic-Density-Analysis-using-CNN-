"""MongoDB connection and indexes for Smart Traffic Analysis."""

import os
from pymongo import ASCENDING, DESCENDING, MongoClient

MONGO_URI = os.getenv("MONGO_URI", "mongodb://127.0.0.1:27017")
MONGO_DATABASE = os.getenv("MONGO_DATABASE", "smart_traffic")

client = MongoClient(MONGO_URI, serverSelectionTimeoutMS=1500)
database = client[MONGO_DATABASE]


def initialize_indexes():
    """Create indexes; call after MongoDB is confirmed reachable."""
    database.users.create_index([("email", ASCENDING)], unique=True)
    database.videos.create_index([("video_id", ASCENDING)], unique=True)
    database.videos.create_index([("created_at", DESCENDING)])
    database.analyses.create_index([("analysis_id", ASCENDING)], unique=True)
    database.analyses.create_index([("recorded_at", DESCENDING)])
    database.analyses.create_index([("location", ASCENDING), ("recorded_at", DESCENDING)])
    database.complaints.create_index([("created_at", DESCENDING)])
    database.revoked_tokens.create_index([("expires_at", ASCENDING)], expireAfterSeconds=0)


def ping_database():
    return client.admin.command("ping")
