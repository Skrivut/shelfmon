"""Reviewing scans. Only approved shelf prices are shown to shoppers or used as trusted prices.

Admins approve or reject. Store owners only see shelf scans from their own store, and say if each is
right or wrong. "Right" approves it, unless the price was flagged as odd. "Wrong" never rejects it:
an admin decides, so a store can't hide a true high price. A product we don't have always needs an admin,
who adds it to the list or matches it to one we have.
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from database import get_connection
from services.accounts import AccountError
from services.products import remove_product_from

ODD_FLAGS = ("unusual", "unlikely")
COLUMNS = "scans.id, product_id, product_name, size, pieces, price, seen, scans.store, source, status, flag, srp, review, reason, owner_says, owner_reason, scans.created_at"


def _visible_to(user: dict[str, Any]) -> tuple[str, list[Any]]:
    if user["role"] == "admin":
        return "1 = 1", []
    return "seen = 'shelf' AND LOWER(scans.store) = LOWER(?)", [user["store"]]


def scans_to_review(user: dict[str, Any], done: bool) -> dict[str, Any]:
    where, values = _visible_to(user)
    if user["role"] == "owner":  # once the owner has answered, the scan has left their list
        waiting = f"{where} AND review = 'pending' AND owner_says IS NULL"
        finished = f"{where} AND (review != 'pending' OR owner_says IS NOT NULL)"
    else:
        waiting, finished = f"{where} AND review = 'pending'", f"{where} AND review != 'pending'"
    # Odd prices first, then the ones that have waited longest.
    order = "COALESCE(reviewed_at, scans.created_at) DESC, scans.id DESC" if done else "flag IN ('unusual', 'unlikely') DESC, scans.id"
    conn = get_connection()
    try:
        rows = conn.execute(
            f"""
            SELECT {COLUMNS}, users.name AS shopper, scans.user_id = ? AS mine,
                EXISTS (SELECT 1 FROM products WHERE products.scan_id = scans.id) AS added
            FROM scans LEFT JOIN users ON users.id = scans.user_id
            WHERE {finished if done else waiting} ORDER BY {order} LIMIT 100
            """,
            [user["id"], *values],
        ).fetchall()
        count = conn.execute(f"SELECT COUNT(*) AS total FROM scans WHERE {waiting}", values).fetchone()["total"]
    finally:
        conn.close()
    scans = [dict(r) | {"mine": bool(r["mine"]), "added": bool(r["added"])} for r in rows]
    if user["role"] == "owner":  # a store shouldn't know who reported its prices
        for scan in scans:
            scan["shopper"] = None
    return {"waiting": count, "scans": scans}


def review_scan(user: dict[str, Any], scan_id: int, decision: str, reason: str | None) -> dict[str, Any]:
    allowed = ("approve", "reject", "undo") if user["role"] == "admin" else ("right", "wrong")
    if decision not in allowed:
        raise AccountError(403, "Your account can't do that.")
    if decision in ("reject", "wrong") and not reason:
        raise AccountError(422, "Choose what's wrong with it.")
    where, values = _visible_to(user)
    conn = get_connection()
    try:
        scan = conn.execute(f"SELECT * FROM scans WHERE id = ? AND {where}", [scan_id, *values]).fetchone()
        if scan is None:
            raise AccountError(404, "That scan isn't available.")
        if user["role"] == "owner":
            if scan["user_id"] == user["id"]:
                raise AccountError(403, "You scanned this one, so an admin will check it.")
            if scan["review"] != "pending":
                raise AccountError(409, "An admin has already reviewed this one.")
            conn.execute(
                "UPDATE scans SET owner_says = ?, owner_reason = ? WHERE id = ?",
                (decision, reason if decision == "wrong" else None, scan_id),
            )
        review = {"approve": "approved", "reject": "rejected", "undo": "pending"}.get(decision, "pending")
        if decision == "right" and scan["flag"] not in ODD_FLAGS and scan["product_id"]:
            review = "approved"
        decided = review != "pending"
        if user["role"] == "admin" and review != "approved":
            remove_product_from(conn, scan_id)
        conn.execute(
            "UPDATE scans SET review = ?, reason = ?, reviewed_by = ?, reviewed_at = ? WHERE id = ?",
            (
                review,
                reason if review == "rejected" else None,
                user["id"] if decided else None,
                datetime.now(timezone.utc).isoformat() if decided else None,
                scan_id,
            ),
        )
        conn.commit()
        return {"id": scan_id, "review": review}
    finally:
        conn.close()


def scans_by(user_id: int) -> list[dict[str, Any]]:
    conn = get_connection()
    try:
        rows = conn.execute(
            """
            SELECT id, product_id, product_name, size, pieces, price, store, seen, status, review, reason, created_at
            FROM scans WHERE user_id = ? ORDER BY id DESC LIMIT 100
            """,
            (user_id,),
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


def shopper_prices(product_id: str) -> list[dict[str, Any]]:
    """The newest approved shelf price from each store. Never says who scanned it."""
    conn = get_connection()
    try:
        rows = conn.execute(
            """
            SELECT store, price, pieces, size, created_at FROM scans
            WHERE id IN (
                SELECT MAX(id) FROM scans WHERE product_id = ? AND seen = 'shelf' AND review = 'approved' GROUP BY LOWER(store)
            )
            ORDER BY price / pieces LIMIT 20
            """,
            (product_id,),
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


# Always on the list, even before anyone scans there.
STARTING_STORES = ("SM City Cebu", "Metro Colon", "7-Eleven MJ Cuenco")


def store_names() -> list[str]:
    """Stores to choose from, so the same store is always spelled the same way."""
    conn = get_connection()
    try:
        rows = conn.execute(
            """
            SELECT store FROM users WHERE role = 'owner' AND active = 1
            UNION SELECT store FROM scans WHERE seen = 'shelf' AND review = 'approved'
            """
        ).fetchall()
    finally:
        conn.close()
    names = {name.lower(): name for name in STARTING_STORES}
    for row in rows:
        names.setdefault(row["store"].lower(), row["store"])
    return sorted(names.values())
