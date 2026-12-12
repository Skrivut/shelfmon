"""Make an admin account. Run from the backend folder: python create_admin.py

If the email already has an account, this makes it an admin and gives it the new password.
"""

from __future__ import annotations

import re
from getpass import getpass

from database import init_db
from services.accounts import make_admin


def main() -> None:
    init_db()
    email = input("Email: ").strip()
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        raise SystemExit("That doesn't look like an email. Nothing was changed.")
    name = input("Name: ").strip() or "Admin"
    print("Type a password of at least 8 characters. It stays hidden while you type.")
    password = getpass("Password: ")
    if not 8 <= len(password) <= 128:
        raise SystemExit("The password must be 8 to 128 characters. Nothing was changed.")
    if getpass("Same password again: ") != password:
        raise SystemExit("The passwords don't match. Nothing was changed.")
    print(f"Admin account {make_admin(name[:60], email, password)}. You can log in now.")


if __name__ == "__main__":
    main()
