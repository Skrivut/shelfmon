"""Accounts for the three kinds of users: customer, store owner and admin.

Passwords are stored as salted scrypt hashes, so nobody can read them, not even from the database.
Logging in gives a random token. Only its hash is stored, and logging out deletes it.
"""

from __future__ import annotations

import hashlib
import hmac
import secrets
import sqlite3
import time
from datetime import datetime, timedelta, timezone
from typing import Any

from database import get_connection

SESSION_DAYS = 30
MAX_TRIES, TRY_MINUTES = 5, 15

_failed: dict[str, list[float]] = {}


class AccountError(Exception):
    """A problem to show the user, with its HTTP status."""

    def __init__(self, status: int, message: str) -> None:
        super().__init__(message)
        self.status = status
        self.message = message


def _scrypt(password: str, salt: bytes) -> bytes:
    return hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=5, maxmem=64 * 1024 * 1024)


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    return f"{salt.hex()}${_scrypt(password, salt).hex()}"


def password_matches(password: str, stored: str) -> bool:
    salt, expected = stored.split("$")
    return hmac.compare_digest(_scrypt(password, bytes.fromhex(salt)).hex(), expected)


# Checked when the email is unknown, so a wrong email takes as long as a wrong password.
_NO_ACCOUNT = hash_password(secrets.token_hex(8))


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def public(user: dict[str, Any] | sqlite3.Row) -> dict[str, Any]:
    """What a user may see about their own account."""
    return {key: user[key] for key in ("id", "name", "email", "role", "store")}


def _start_session(conn: sqlite3.Connection, user_id: int) -> str:
    token = secrets.token_urlsafe(32)
    conn.execute("DELETE FROM sessions WHERE expires_at < ?", (_now().isoformat(),))
    conn.execute(
        "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
        (_token_hash(token), user_id, (_now() + timedelta(days=SESSION_DAYS)).isoformat()),
    )
    return token


def sign_up(name: str, email: str, password: str) -> dict[str, Any]:
    """New accounts are always customers. An admin can change the role later."""
    hashed = hash_password(password)
    conn = get_connection()
    try:
        try:
            cursor = conn.execute(
                "INSERT INTO users (name, email, password_hash, created_at) VALUES (?, ?, ?, ?)",
                (name, email.lower(), hashed, _now().isoformat()),
            )
        except sqlite3.IntegrityError:
            raise AccountError(409, "That email already has an account. Log in instead.") from None
        token = _start_session(conn, int(cursor.lastrowid))
        user = conn.execute("SELECT * FROM users WHERE id = ?", (cursor.lastrowid,)).fetchone()
        conn.commit()
        return {"token": token, "user": public(user)}
    finally:
        conn.close()


def log_in(email: str, password: str, address: str) -> dict[str, Any]:
    key = f"{address} {email.lower()}"
    recent = [t for t in _failed.get(key, []) if t > time.monotonic() - TRY_MINUTES * 60]
    if len(recent) >= MAX_TRIES:
        raise AccountError(429, f"Too many wrong tries. Please wait {TRY_MINUTES} minutes, then try again.")
    conn = get_connection()
    try:
        user = conn.execute("SELECT * FROM users WHERE email = ?", (email.lower(),)).fetchone()
        matches = password_matches(password, user["password_hash"] if user else _NO_ACCOUNT)
        if not user or not matches:
            _failed[key] = [*recent, time.monotonic()]
            raise AccountError(401, "That email and password don't match.")
        if not user["active"]:
            raise AccountError(403, "This account is turned off. Please contact an admin.")
        _failed.pop(key, None)
        token = _start_session(conn, user["id"])
        conn.commit()
        return {"token": token, "user": public(user)}
    finally:
        conn.close()


def log_out(token: str) -> None:
    conn = get_connection()
    try:
        conn.execute("DELETE FROM sessions WHERE token_hash = ?", (_token_hash(token),))
        conn.commit()
    finally:
        conn.close()


def user_for(token: str) -> dict[str, Any] | None:
    """Read fresh on every request, so a changed role or a turned-off account counts right away."""
    conn = get_connection()
    try:
        row = conn.execute(
            """
            SELECT users.* FROM sessions JOIN users ON users.id = sessions.user_id
            WHERE token_hash = ? AND expires_at > ? AND active = 1
            """,
            (_token_hash(token), _now().isoformat()),
        ).fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


def list_users() -> list[dict[str, Any]]:
    conn = get_connection()
    try:
        rows = conn.execute(
            """
            SELECT id, name, email, role, store, active, created_at,
                (SELECT COUNT(*) FROM scans WHERE scans.user_id = users.id) AS scans
            FROM users ORDER BY created_at DESC
            """
        ).fetchall()
        return [dict(r) | {"active": bool(r["active"])} for r in rows]
    finally:
        conn.close()


def change_user(admin: dict[str, Any], user_id: int, role: str, store: str, active: bool) -> None:
    if user_id == admin["id"]:
        raise AccountError(400, "You can't change your own account here. Ask another admin.")
    store = " ".join(store.split())
    if role == "owner" and len(store) < 2:
        raise AccountError(422, "Enter the store this person owns.")
    conn = get_connection()
    try:
        changed = conn.execute(
            "UPDATE users SET role = ?, store = ?, active = ? WHERE id = ?",
            (role, store if role == "owner" else None, int(active), user_id),
        ).rowcount
        if not changed:
            raise AccountError(404, "That account doesn't exist.")
        if not active:
            conn.execute("DELETE FROM sessions WHERE user_id = ?", (user_id,))
        conn.commit()
    finally:
        conn.close()


def make_admin(name: str, email: str, password: str) -> str:
    """Used by create_admin.py. Also gives an existing account a new password and logs it out everywhere."""
    hashed = hash_password(password)
    conn = get_connection()
    try:
        user = conn.execute("SELECT id FROM users WHERE email = ?", (email.lower(),)).fetchone()
        if user:
            conn.execute(
                "UPDATE users SET password_hash = ?, role = 'admin', store = NULL, active = 1 WHERE id = ?", (hashed, user["id"])
            )
            conn.execute("DELETE FROM sessions WHERE user_id = ?", (user["id"],))
        else:
            conn.execute(
                "INSERT INTO users (name, email, password_hash, role, created_at) VALUES (?, ?, ?, 'admin', ?)",
                (name, email.lower(), hashed, _now().isoformat()),
            )
        conn.commit()
        return "updated" if user else "created"
    finally:
        conn.close()
