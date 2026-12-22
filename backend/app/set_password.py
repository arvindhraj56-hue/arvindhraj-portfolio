"""Sets the admin password. Run it yourself:  python -m app.set_password"""
import sys
from getpass import getpass

from .auth import MIN_PASSWORD, set_password
from .db import init_db


def main() -> int:
    init_db()
    password = getpass(f"New admin password ({MIN_PASSWORD} characters or more): ")
    if len(password) < MIN_PASSWORD:
        print("That is too short. Nothing was changed.")
        return 1
    if password != getpass("Type it again: "):
        print("The two did not match. Nothing was changed.")
        return 1
    set_password(password)
    print("Password saved. Any open admin sessions were signed out.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
