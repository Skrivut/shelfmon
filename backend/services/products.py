"""Products an admin added after a shopper scanned something we didn't have.

They sit in the database, next to the DTI and SM Markets products from the files in data/. They have no
DTI price, so a price for one is never called fair or overpriced.
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from database import DatabaseError, get_connection
from services.accounts import AccountError
from services.catalog import load_catalog
from services.price_check import NO_DTI_SRP, normalize_size
from services.scans import check_scan

OTHER = "Other"


def added_products() -> list[dict[str, Any]]:
    """In the same shape as load_catalog(), plus `shopper`: the newest approved shelf price."""
    conn = get_connection()
    try:
        rows = conn.execute("SELECT id, name, category, size FROM products ORDER BY id").fetchall()
        prices = conn.execute(
            """
            SELECT product_id, price, pieces, size, store, created_at FROM scans WHERE id IN (
                SELECT MAX(scans.id) FROM scans JOIN products ON scans.product_id = 'NEW' || CAST(products.id AS TEXT)
                WHERE review = 'approved' AND seen = 'shelf' GROUP BY product_id
            )
            """
        ).fetchall()
    finally:
        conn.close()
    newest = {r["product_id"]: {k: r[k] for k in ("price", "pieces", "size", "store", "created_at")} for r in prices}
    return [
        {
            "id": f"NEW{r['id']}", "name": r["name"], "variant": "", "category": r["category"], "size": r["size"],
            "area": None, "srp": None, "status": NO_DTI_SRP, "difference": None, "sm": None, "per_100": None,
            "shrunk": None, "history": [], "shopper": newest.get(f"NEW{r['id']}"),
        }
        for r in rows
    ]


def all_products() -> list[dict[str, Any]]:
    """Everything shoppers can find. If the database can't be reached, the DTI and SM products still show."""
    try:
        return load_catalog() + added_products()
    except DatabaseError as error:
        print(f"WARNING: added products couldn't be loaded ({type(error).__name__}).", flush=True)
        return load_catalog()


def _waiting_scan(conn: Any, scan_id: int) -> dict[str, Any]:
    scan = conn.execute("SELECT * FROM scans WHERE id = ?", (scan_id,)).fetchone()
    if scan is None:
        raise AccountError(404, "That scan isn't available.")
    if scan["product_id"] or scan["review"] != "pending":
        raise AccountError(409, "This one was already matched or reviewed. Refresh the page to see it.")
    return dict(scan)


def match_scan(scan_id: int, product_id: str) -> dict[str, Any]:
    """The shopper typed a new name for a product we do have. Check the price again, and keep it waiting."""
    product = next((p for p in all_products() if p["id"] == product_id), None)
    if product is None:
        raise AccountError(404, "We don't have that product.")
    conn = get_connection()
    try:
        result = check_scan(_waiting_scan(conn, scan_id), product)
        conn.execute(
            "UPDATE scans SET product_id = ?, product_name = ?, status = ?, flag = ?, srp = ? WHERE id = ? AND product_id IS NULL AND review = 'pending'",
            (product_id, product["name"], result["status"], result["flag"], result["srp"], scan_id),
        )
        conn.commit()
        return {"id": scan_id, "product_id": product_id}
    finally:
        conn.close()


def add_product(admin: dict[str, Any], scan_id: int, name: str, size: str, category: str) -> dict[str, Any]:
    """Put a scanned product in the list, and approve the scan it came from."""
    listed = all_products()
    if category != OTHER and category not in {p["category"] for p in listed}:
        raise AccountError(422, "Choose a category.")
    wanted = (name.lower(), normalize_size(size), category)
    if any((p["name"].lower(), normalize_size(p["size"] or (p["sm"] or {}).get("size")), p["category"]) == wanted for p in listed):
        raise AccountError(409, f"{name} {size} is already in the list. Match this price to it instead.")
    now = datetime.now(timezone.utc).isoformat()
    conn = get_connection()
    try:
        _waiting_scan(conn, scan_id)
        added = conn.execute(
            "INSERT INTO products (name, category, size, scan_id, added_by, created_at) VALUES (?, ?, ?, ?, ?, ?) RETURNING id",
            (name, category, size, scan_id, admin["id"], now),
        ).fetchone()["id"]
        changed = conn.execute(
            """
            UPDATE scans SET product_id = ?, product_name = ?, size = ?, review = 'approved', reason = NULL, reviewed_by = ?, reviewed_at = ?
            WHERE id = ? AND product_id IS NULL AND review = 'pending'
            """,
            (f"NEW{added}", name, size, admin["id"], now, scan_id),
        )
        if changed.rowcount != 1:  # another admin was faster; closing without a commit undoes the insert
            raise AccountError(409, "This one was already matched or reviewed. Refresh the page to see it.")
        conn.commit()
        return {"id": scan_id, "product_id": f"NEW{added}"}
    finally:
        conn.close()


def remove_product_from(conn: Any, scan_id: int) -> None:
    """When an approval is undone, the product it added leaves the list too. Its other prices wait for review again."""
    product = conn.execute("SELECT id FROM products WHERE scan_id = ?", (scan_id,)).fetchone()
    if product is None:
        return
    conn.execute(
        """
        UPDATE scans SET product_id = NULL, reviewed_by = NULL, reviewed_at = NULL,
            review = CASE WHEN review = 'approved' THEN 'pending' ELSE review END
        WHERE product_id = ?
        """,
        (f"NEW{product['id']}",),
    )
    conn.execute("DELETE FROM products WHERE id = ?", (product["id"],))
