"""Registration, role-specific login, admin bootstrap, and logout routes."""

import hmac
import os
import re
from datetime import datetime, timedelta, timezone
from flask import Blueprint, g, jsonify, request
from pymongo.errors import DuplicateKeyError, ServerSelectionTimeoutError
from auth import check_password, issue_token, make_password_hash, public_user, require_auth, TOKEN_TTL_SECONDS
from database import database


auth_blueprint = Blueprint("auth", __name__)
_EMAIL_PATTERN = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")


def _credentials(data):
    name = str(data.get("name", "")).strip()
    email = str(data.get("email", "")).strip().lower()
    password = data.get("password", "")
    if not name or len(name) > 100:
        return None, (jsonify({"error": "Name is required and must be under 100 characters."}), 400)
    if not _EMAIL_PATTERN.match(email) or len(email) > 254:
        return None, (jsonify({"error": "Enter a valid email address."}), 400)
    if not isinstance(password, str) or len(password) < 8 or len(password) > 128:
        return None, (jsonify({"error": "Password must be between 8 and 128 characters."}), 400)
    return {"name": name, "email": email, "password": password}, None


def _login(data, role):
    email = str(data.get("email", "")).strip().lower()
    password = data.get("password", "")
    if not email or not isinstance(password, str):
        return jsonify({"error": "Email and password are required."}), 400
    user = database.users.find_one({"email": email, "role": role})
    if not user or not check_password(user.get("password_hash", ""), password):
        return jsonify({"error": "Email or password is incorrect."}), 401
    if not user.get("active", True):
        return jsonify({"error": "This account has been deactivated. Contact an administrator."}), 403
    database.users.update_one({"_id": user["_id"]}, {"$set": {"last_login": datetime.now(timezone.utc)}})
    user["last_login"] = datetime.now(timezone.utc)
    return jsonify({"token": issue_token(user), "user": public_user(user)})


@auth_blueprint.post("/register")
def register_user():
    data = request.get_json(silent=True) or {}
    if "role" in data:
        return jsonify({"error": "Role is assigned by the system and cannot be selected during registration."}), 400
    fields, error = _credentials(data)
    if error:
        return error
    user = {
        "name": fields["name"],
        "email": fields["email"],
        "password_hash": make_password_hash(fields["password"]),
        "role": "user",
        "active": True,
        "created_at": datetime.now(timezone.utc),
        "last_login": None,
    }
    try:
        inserted = database.users.insert_one(user)
    except DuplicateKeyError:
        return jsonify({"error": "An account with this email already exists."}), 409
    user["_id"] = inserted.inserted_id
    return jsonify({"token": issue_token(user), "user": public_user(user)}), 201


@auth_blueprint.post("/user/login")
def user_login():
    return _login(request.get_json(silent=True) or {}, "user")


@auth_blueprint.post("/admin/login")
def admin_login():
    return _login(request.get_json(silent=True) or {}, "admin")


@auth_blueprint.post("/admin/bootstrap")
def bootstrap_admin():
    bootstrap_secret = os.getenv("ADMIN_BOOTSTRAP_TOKEN", "")
    supplied_secret = request.headers.get("X-Admin-Bootstrap-Token", "")
    if not bootstrap_secret:
        return jsonify({"error": "Admin bootstrap is disabled. Configure ADMIN_BOOTSTRAP_TOKEN first."}), 503
    if not hmac.compare_digest(supplied_secret, bootstrap_secret):
        return jsonify({"error": "Invalid bootstrap credentials."}), 403
    fields, error = _credentials(request.get_json(silent=True) or {})
    if error:
        return error
    try:
        if database.users.count_documents({"role": "admin"}, limit=1):
            return jsonify({"error": "An admin already exists. Use an authenticated admin account to provision another."}), 409
        user = {
            "name": fields["name"],
            "email": fields["email"],
            "password_hash": make_password_hash(fields["password"]),
            "role": "admin",
            "active": True,
            "created_at": datetime.now(timezone.utc),
            "last_login": datetime.now(timezone.utc),
        }
        inserted = database.users.insert_one(user)
    except DuplicateKeyError:
        return jsonify({"error": "An account with this email already exists."}), 409
    user["_id"] = inserted.inserted_id
    return jsonify({"token": issue_token(user), "user": public_user(user)}), 201


@auth_blueprint.get("/me")
@require_auth()
def get_me():
    return jsonify({"user": public_user(g.current_user)})


@auth_blueprint.post("/logout")
@require_auth()
def logout():
    token = g.auth_token
    database.revoked_tokens.update_one(
        {"jti": token["jti"]},
        {"$setOnInsert": {
            "jti": token["jti"],
            "expires_at": datetime.fromtimestamp(token["exp"], timezone.utc),
        }},
        upsert=True,
    )
    return jsonify({"message": "Logged out."})
