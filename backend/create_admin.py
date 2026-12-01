"""One-time interactive bootstrap for the first Smart Traffic administrator."""

import getpass
import re
from datetime import datetime, timezone
from pymongo.errors import DuplicateKeyError
from auth import make_password_hash
from database import client, database, initialize_indexes, ping_database


def main():
    try:
        ping_database()
        initialize_indexes()
        if database.users.count_documents({"role": "admin"}, limit=1):
            raise SystemExit("An administrator already exists. Provision additional admins while signed in as Admin.")

        name = input("Administrator name: ").strip()
        email = input("Administrator email: ").strip().lower()
        password = input("Administrator password (minimum 12 characters): ")
        confirmation = ("Confirm password: ")
        if not name or len(name) > 100:
            raise SystemExit("Name is required and must be under 100 characters.")
        if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
            raise SystemExit("Enter a valid email address.")
        if len(password) < 12 or len(password) > 128:
            raise SystemExit("Password must be between 12 and 128 characters.")
        if password != confirmation:
            raise SystemExit("Passwords did not match.")

        database.users.insert_one({
            "name": name,
            "email": email,
            "password_hash": make_password_hash(password),
            "role": "admin",
            "active": True,
            "created_at": datetime.now(timezone.utc),
            "last_login": None,
        })
        print(f"Admin account created for {email}.")
    except DuplicateKeyError:
        raise SystemExit("An account with this email already exists.")
    finally:
        client.close()


if __name__ == "__main__":
    main()
