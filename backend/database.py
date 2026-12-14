"""Shoppers' scans, accounts and logins, and products added by an admin. Other products come from the files in data/.

On a laptop everything is saved in a SQLite file. Online, DATABASE_URL points to a PostgreSQL database
such as Neon, because Render's free plan erases files. Queries are written once, in SQL both understand,
with ? for values.
"""

from __future__ import annotations

import os
import sqlite3
from getpass import getpass
from pathlib import Path
from typing import Any

import psycopg
from dotenv import load_dotenv
from psycopg.rows import dict_row

load_dotenv()

# Holds the database's password, so it belongs in Render's settings, never in Git.
DATABASE_URL = os.getenv("DATABASE_URL", "").strip()
DB_PATH = Path(os.getenv("SHELFMON_DB") or Path(__file__).resolve().parent / "shelfmon.db")

# A value that must be unique, such as an email, is already taken.
DuplicateError = (sqlite3.IntegrityError, psycopg.errors.UniqueViolation)
DatabaseError = (sqlite3.Error, psycopg.Error)

# {id} is the one part the two databases spell differently.
TABLES = """
    -- Prices scanned by shoppers. product_id is the catalog id, or NULL for a product we don't have yet.
    CREATE TABLE IF NOT EXISTS scans (
        id {id},
        product_id TEXT,
        product_name TEXT NOT NULL,
        size TEXT NOT NULL,
        pieces INTEGER NOT NULL DEFAULT 1,
        price DOUBLE PRECISION NOT NULL,
        seen TEXT NOT NULL CHECK (seen IN ('shelf', 'online')),
        store TEXT NOT NULL,
        -- A gallery photo could be old or from the internet, so reviewers should check it more carefully.
        source TEXT NOT NULL CHECK (source IN ('camera', 'gallery', 'typed')),
        status TEXT NOT NULL,
        flag TEXT NOT NULL CHECK (flag IN ('ok', 'unusual', 'unlikely', 'unchecked')),
        srp DOUBLE PRECISION,
        review TEXT NOT NULL DEFAULT 'pending' CHECK (review IN ('pending', 'approved', 'rejected')),
        created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
        id {id},
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'owner', 'admin')),
        store TEXT, -- the store a store owner answers for
        active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id),
        expires_at TEXT NOT NULL
    );

    -- Products an admin added from a scan. Their catalog id is NEW plus this id, such as NEW3.
    CREATE TABLE IF NOT EXISTS products (
        id {id},
        name TEXT NOT NULL,
        category TEXT NOT NULL,
        size TEXT NOT NULL,
        scan_id INTEGER NOT NULL REFERENCES scans(id),
        added_by INTEGER NOT NULL REFERENCES users(id),
        created_at TEXT NOT NULL
    );
"""

# Added to scans after the table was first made. user_id is NULL for guests.
SCAN_COLUMNS = {
    "user_id": "INTEGER REFERENCES users(id)",
    "owner_says": "TEXT CHECK (owner_says IN ('right', 'wrong'))",
    "owner_reason": "TEXT",
    "reason": "TEXT",
    "reviewed_by": "INTEGER REFERENCES users(id)",
    "reviewed_at": "TEXT",
}


class OnlineConnection:
    """Makes a PostgreSQL connection work like the SQLite one."""

    def __init__(self, url: str) -> None:
        # Neon's database sleeps when unused, so the first connection can take a few seconds.
        # Its pooled links don't support prepared statements, so those are turned off.
        self._conn = psycopg.connect(url, row_factory=dict_row, connect_timeout=20, prepare_threshold=None)

    def execute(self, sql: str, values: Any = None) -> psycopg.Cursor:
        return self._conn.execute(sql.replace("?", "%s") if values else sql, values or None)

    def commit(self) -> None:
        self._conn.commit()

    def close(self) -> None:
        self._conn.close()


def get_connection() -> sqlite3.Connection | OnlineConnection:
    """Rows are read by column name: row["price"]."""
    if DATABASE_URL:
        return OnlineConnection(DATABASE_URL)
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def init_db() -> None:
    conn = get_connection()
    try:
        if DATABASE_URL:
            conn.execute(TABLES.format(id="INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY"))
            for name, kind in SCAN_COLUMNS.items():
                conn.execute(f"ALTER TABLE scans ADD COLUMN IF NOT EXISTS {name} {kind}")
        else:
            conn.executescript(TABLES.format(id="INTEGER PRIMARY KEY AUTOINCREMENT"))
            present = {row["name"] for row in conn.execute("PRAGMA table_info(scans)")}
            for name, kind in SCAN_COLUMNS.items():
                if name not in present:
                    conn.execute(f"ALTER TABLE scans ADD COLUMN {name} {kind}")
        conn.commit()
    finally:
        conn.close()


def use_online() -> None:
    """Ask for the online database's link, for commands run on a laptop. It's hidden and never saved."""
    global DATABASE_URL
    print("Paste the connection link from Neon, then press Enter. It stays hidden.")
    url = getpass("Connection link: ").strip().strip("'\"")
    if not url.startswith(("postgres://", "postgresql://")):
        raise SystemExit("That isn't a connection link. It should start with postgresql://. Nothing was changed.")
    DATABASE_URL = url
    try:
        get_connection().close()
    except psycopg.Error:  # its message can include parts of the link, so it isn't shown
        raise SystemExit("Couldn't connect. Check the link and your internet. Nothing was changed.") from None
