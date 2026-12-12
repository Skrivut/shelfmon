"""The SQLite database: shoppers' scans, accounts and logins. Products come from the files in data/."""

from __future__ import annotations

import os
import sqlite3
from pathlib import Path

from dotenv import load_dotenv

load_dotenv()

# SHELFMON_DB can point to a permanent disk when the app is online, or to a separate test database.
DB_PATH = Path(os.getenv("SHELFMON_DB") or Path(__file__).resolve().parent / "shelfmon.db")

# Added to scans after the table was first made. user_id is NULL for guests.
SCAN_COLUMNS = {
    "user_id": "INTEGER REFERENCES users(id)",
    "owner_says": "TEXT CHECK (owner_says IN ('right', 'wrong'))",
    "owner_reason": "TEXT",
    "reason": "TEXT",
    "reviewed_by": "INTEGER REFERENCES users(id)",
    "reviewed_at": "TEXT",
}


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def init_db() -> None:
    conn = get_connection()
    try:
        conn.executescript(
            """
            -- Prices scanned by shoppers. product_id is the catalog id, or NULL for a product we don't have yet.
            CREATE TABLE IF NOT EXISTS scans (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                product_id TEXT,
                product_name TEXT NOT NULL,
                size TEXT NOT NULL,
                pieces INTEGER NOT NULL DEFAULT 1,
                price REAL NOT NULL,
                seen TEXT NOT NULL CHECK (seen IN ('shelf', 'online')),
                store TEXT NOT NULL,
                -- A gallery photo could be old or from the internet, so reviewers should check it more carefully.
                source TEXT NOT NULL CHECK (source IN ('camera', 'gallery', 'typed')),
                status TEXT NOT NULL,
                flag TEXT NOT NULL CHECK (flag IN ('ok', 'unusual', 'unlikely', 'unchecked')),
                srp REAL,
                review TEXT NOT NULL DEFAULT 'pending' CHECK (review IN ('pending', 'approved', 'rejected')),
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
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
            """
        )
        present = {row["name"] for row in conn.execute("PRAGMA table_info(scans)")}
        for name, kind in SCAN_COLUMNS.items():
            if name not in present:
                conn.execute(f"ALTER TABLE scans ADD COLUMN {name} {kind}")
        conn.commit()
    finally:
        conn.close()
