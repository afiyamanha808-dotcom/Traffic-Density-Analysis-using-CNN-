from database import database

email = input("Enter your registered email: ").strip().lower()

result = database.users.update_one(
    {"email": email},
    {"$set": {"role": "admin", "active": True}}
)

if result.matched_count:
    print("SUCCESS! Your account is now Admin.")
else:
    print("ERROR! Email not found.")