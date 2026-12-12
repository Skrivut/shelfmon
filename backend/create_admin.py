"""Make an admin account. Run from the backend folder:

    python create_admin.py             for the app on this laptop
    python create_admin.py --online    for the live website. Asks for the database's connection link.

If the email already has an account, this makes it an admin and gives it the new password.
"""

from __future__ import annotations

import argparse
import re
from getpass import getpass

from database import init_db, use_online
from services.accounts import make_admin


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--online", action="store_true", help="make the admin on the live website")
    if parser.parse_args().online:
        use_online()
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
