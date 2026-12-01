"""Password hashing, signed tokens, and role-based API guards."""

import os
import secrets
from datetime import datetime, timedelta, timezone
from functools import wraps
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer
from bson import ObjectId
from flask import g, jsonify, request
from werkzeug.security import check_password_hash, generate_password_hash
from pymongo.errors import ServerSelectionTimeoutError
from database import database

TOKEN_TTL_SECONDS = 12 * 60 * 60
TOKEN_SECRET = os.getenv("SECRET_KEY") or secrets.token_urlsafe(48)
_serializer = URLSafeTimedSerializer(TOKEN_SECRET, salt="smart-traffic-auth-v1")


def make_password_hash(password):
    return generate_password_hash(password, method="scrypt")


def check_password(password_hash, password):
    return check_password_hash(password_hash, password)


def public_user(user):
    return {
        "id": str(user["_id"]),
        "name": user.get("name", ""),
        "email": user.get("email", ""),
        "role": user.get("role", "user"),
        "active": bool(user.get("active", True)),
        "created_at": user.get("created_at"),
        "last_login": user.get("last_login"),
    }


def issue_token(user):
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user["_id"]),
        "jti": secrets.token_urlsafe(24),
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(seconds=TOKEN_TTL_SECONDS)).timestamp()),
    }
    return _serializer.dumps(payload)


def _database_unavailable():
    return jsonify({"error": "Database unavailable. Check the MongoDB connection."}), 503


def require_auth(role=None):
    """Require a valid, unrevoked token and optionally a specific role."""
    def decorate(view):
        @wraps(view)
        def wrapped(*args, **kwargs):
            header = request.headers.get("Authorization", "")
            scheme, _, token = header.partition(" ")
            if scheme.lower() != "bearer" or not token:
                return jsonify({"error": "Authentication required."}), 401
            try:
                payload = _serializer.loads(token, max_age=TOKEN_TTL_SECONDS)
                user_id = ObjectId(payload["sub"])
                if database.revoked_tokens.find_one({"jti": payload["jti"]}):
                    return jsonify({"error": "Session has been logged out."}), 401
                user = database.users.find_one({"_id": user_id})
            except (BadSignature, SignatureExpired, KeyError, ValueError, TypeError):
                return jsonify({"error": "Session is invalid or expired."}), 401
            except ServerSelectionTimeoutError:
                return _database_unavailable()

            if not user or not user.get("active", True):
                return jsonify({"error": "Account is unavailable."}), 403
            if role and user.get("role") != role:
                return jsonify({"error": "You do not have permission to access this resource."}), 403

            g.current_user = user
            g.auth_token = payload
            return view(*args, **kwargs)
        return wrapped
    return decorate
