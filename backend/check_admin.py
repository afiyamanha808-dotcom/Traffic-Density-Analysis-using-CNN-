from database import database
from auth import make_password_hash

email = input("Enter your Admin email: ").strip().lower()

user = database.users.find_one({"email": email, "role": "admin"})

if not user:
    print("Admin account not found.")
else:
    password = input("Enter your new password: ")
    confirm = input("Confirm your new password: ")

    if len(password) < 8 or len(password) > 128:
        print("Password must be between 8 and 128 characters.")
    elif password != confirm:
        print("Passwords do not match.")
    else:
        database.users.update_one(
            {"email": email, "role": "admin"},
            {"$set": {"password_hash": make_password_hash(password)}}
        )
        print("SUCCESS! Admin password updated.")