"""SQLite database initialization and realistic Philippine retail seed data."""

from __future__ import annotations

import json
import os
import sqlite3
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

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
            CREATE TABLE IF NOT EXISTS products (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                canonical_name TEXT NOT NULL UNIQUE,
                brand TEXT NOT NULL,
                category TEXT NOT NULL,
                baseline_weight REAL NOT NULL,
                unit TEXT NOT NULL,
                barcode TEXT
            );

            CREATE TABLE IF NOT EXISTS price_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                product_id INTEGER NOT NULL,
                store_name TEXT NOT NULL,
                store_tier TEXT NOT NULL CHECK (store_tier IN ('supermarket', 'convenience_store', 'sari_sari')),
                price REAL NOT NULL,
                net_weight REAL NOT NULL,
                unit TEXT NOT NULL,
                unit_price REAL NOT NULL,
                source_mode TEXT NOT NULL,
                is_anomaly INTEGER NOT NULL DEFAULT 0,
                anomaly_reason TEXT,
                is_rejected_spam INTEGER NOT NULL DEFAULT 0,
                is_shrinkflation INTEGER NOT NULL DEFAULT 0,
                z_score REAL DEFAULT 0.0,
                latitude REAL,
                longitude REAL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (product_id) REFERENCES products(id)
            );

            CREATE TABLE IF NOT EXISTS creatures (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                product_id INTEGER NOT NULL,
                price_log_id INTEGER,
                name TEXT NOT NULL,
                element TEXT NOT NULL,
                rarity TEXT NOT NULL,
                is_mutant INTEGER NOT NULL DEFAULT 0,
                hp INTEGER NOT NULL,
                attack INTEGER NOT NULL,
                defense INTEGER NOT NULL,
                speed INTEGER NOT NULL,
                lore TEXT NOT NULL,
                svg_dna TEXT NOT NULL,
                store_tier TEXT NOT NULL,
                captured_at TEXT NOT NULL,
                FOREIGN KEY (product_id) REFERENCES products(id)
            );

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

        existing = conn.execute("SELECT COUNT(*) FROM products").fetchone()[0]
        if existing == 0:
            _seed_data(conn)
    finally:
        conn.close()


def _seed_data(conn: sqlite3.Connection) -> None:
    now = datetime.now(timezone.utc)

    products = [
        ("Lucky Me! Pancit Canton Chilimansi", "Lucky Me!", "Instant Noodles", 80.0, "g", "4807770270017"),
        ("Nescafe Creamy White Twin Pack", "Nescafe", "Coffee & Beverages", 58.0, "g", "4800361390818"),
        ("Century Tuna Flakes in Oil", "Century Tuna", "Canned Goods", 180.0, "g", "4800049720121"),
        ("Datu Puti Soy Sauce Pouch", "Datu Puti", "Condiments", 200.0, "ml", "4800024556011"),
        ("Bear Brand Fortified Powdered Milk", "Bear Brand", "Dairy & Milk", 320.0, "g", "4800361339121"),
        ("Silver Swan Special Soy Sauce", "Silver Swan", "Condiments", 385.0, "ml", "4800010011012"),
    ]

    product_ids: dict[str, int] = {}
    for name, brand, cat, weight, unit, barcode in products:
        cur = conn.execute(
            """
            INSERT INTO products (canonical_name, brand, category, baseline_weight, unit, barcode)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (name, brand, cat, weight, unit, barcode),
        )
        product_ids[name] = int(cur.lastrowid)

    # Historical logs over 75 days showing gradual price inflation + recent shrinkflation on 3 items
    seed_logs: list[tuple[Any, ...]] = [
        # Lucky Me! Pancit Canton (80g -> 60g shrinkflation)
        ("Lucky Me! Pancit Canton Chilimansi", "SM Hypermarket", "supermarket", 14.00, 80.0, "g", 75, 0, 0),
        ("Lucky Me! Pancit Canton Chilimansi", "Robinsons Supermarket", "supermarket", 14.50, 80.0, "g", 60, 0, 0),
        ("Lucky Me! Pancit Canton Chilimansi", "7-Eleven Ramos", "convenience_store", 18.00, 80.0, "g", 55, 0, 0),
        ("Lucky Me! Pancit Canton Chilimansi", "Aling Nena Sari-Sari", "sari_sari", 16.00, 80.0, "g", 45, 0, 0),
        ("Lucky Me! Pancit Canton Chilimansi", "Metro Supermarket", "supermarket", 15.00, 80.0, "g", 30, 0, 0),
        ("Lucky Me! Pancit Canton Chilimansi", "Aling Nena Sari-Sari", "sari_sari", 17.00, 60.0, "g", 12, 0, 1),
        ("Lucky Me! Pancit Canton Chilimansi", "7-Eleven Ramos", "convenience_store", 19.00, 60.0, "g", 5, 0, 1),
        ("Lucky Me! Pancit Canton Chilimansi", "SM Hypermarket", "supermarket", 15.50, 60.0, "g", 2, 0, 1),

        # Nescafe Creamy White Twin Pack (58g -> 52g shrinkflation)
        ("Nescafe Creamy White Twin Pack", "Puregold", "supermarket", 14.00, 58.0, "g", 70, 0, 0),
        ("Nescafe Creamy White Twin Pack", "Aling Rosa Sari-Sari", "sari_sari", 16.00, 58.0, "g", 50, 0, 0),
        ("Nescafe Creamy White Twin Pack", "Ministop Fuente", "convenience_store", 18.00, 58.0, "g", 35, 0, 0),
        ("Nescafe Creamy White Twin Pack", "Puregold", "supermarket", 15.00, 52.0, "g", 15, 0, 1),
        ("Nescafe Creamy White Twin Pack", "Aling Rosa Sari-Sari", "sari_sari", 17.00, 52.0, "g", 4, 0, 1),

        # Century Tuna Flakes in Oil (180g -> 155g shrinkflation)
        ("Century Tuna Flakes in Oil", "Robinsons Supermarket", "supermarket", 36.00, 180.0, "g", 68, 0, 0),
        ("Century Tuna Flakes in Oil", "7-Eleven Colon", "convenience_store", 44.00, 180.0, "g", 42, 0, 0),
        ("Century Tuna Flakes in Oil", "Kuya Jun Store", "sari_sari", 40.00, 180.0, "g", 28, 0, 0),
        ("Century Tuna Flakes in Oil", "SM Supermarket", "supermarket", 38.50, 155.0, "g", 10, 0, 1),
        ("Century Tuna Flakes in Oil", "Kuya Jun Store", "sari_sari", 42.00, 155.0, "g", 3, 0, 1),

        # Datu Puti Soy Sauce Pouch (stable 200ml)
        ("Datu Puti Soy Sauce Pouch", "Puregold", "supermarket", 11.50, 200.0, "ml", 62, 0, 0),
        ("Datu Puti Soy Sauce Pouch", "Aling Nena Sari-Sari", "sari_sari", 14.00, 200.0, "ml", 33, 0, 0),
        ("Datu Puti Soy Sauce Pouch", "7-Eleven Ramos", "convenience_store", 16.00, 200.0, "ml", 14, 0, 0),
        ("Datu Puti Soy Sauce Pouch", "Metro Supermarket", "supermarket", 12.25, 200.0, "ml", 2, 0, 0),

        # Bear Brand Powdered Milk (320g -> 300g shrinkflation)
        ("Bear Brand Fortified Powdered Milk", "SM Supermarket", "supermarket", 112.00, 320.0, "g", 72, 0, 0),
        ("Bear Brand Fortified Powdered Milk", "Robinsons Supermarket", "supermarket", 115.00, 320.0, "g", 40, 0, 0),
        ("Bear Brand Fortified Powdered Milk", "7-Eleven Fuente", "convenience_store", 128.00, 320.0, "g", 22, 0, 0),
        ("Bear Brand Fortified Powdered Milk", "SM Supermarket", "supermarket", 118.00, 300.0, "g", 6, 0, 1),

        # Silver Swan Special Soy Sauce (stable 385ml)
        ("Silver Swan Special Soy Sauce", "Metro Supermarket", "supermarket", 21.00, 385.0, "ml", 58, 0, 0),
        ("Silver Swan Special Soy Sauce", "Aling Rosa Sari-Sari", "sari_sari", 25.00, 385.0, "ml", 26, 0, 0),
        ("Silver Swan Special Soy Sauce", "Puregold", "supermarket", 22.00, 385.0, "ml", 7, 0, 0),
    ]

    for p_name, store, tier, price, weight, unit, days_ago, is_anom, is_shrink in seed_logs:
        pid = product_ids[p_name]
        unit_price = round(price / weight, 4)
        ts = (now - timedelta(days=days_ago)).isoformat()
        conn.execute(
            """
            INSERT INTO price_logs (
                product_id, store_name, store_tier, price, net_weight, unit,
                unit_price, source_mode, is_anomaly, anomaly_reason,
                is_rejected_spam, is_shrinkflation, z_score, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                pid,
                store,
                tier,
                price,
                weight,
                unit,
                unit_price,
                "seed",
                is_anom,
                None,
                0,
                is_shrink,
                0.0,
                ts,
            ),
        )

    # Seed 3 starter ShelfMon creatures so ShelfDex isn't empty on first open
    starter_creatures = [
        (
            product_ids["Lucky Me! Pancit Canton Chilimansi"],
            "Cantonox",
            "Noodle",
            "Shrinkflation Mutant",
            1,
            88,
            94,
            62,
            91,
            "Born from a 25% sachet shrinkage in a bustling sari-sari stall. Its coiled noodle armor crackles whenever unit prices spike.",
            json.dumps(
                {
                    "bodyShape": "spiky",
                    "eyeStyle": "visor",
                    "primaryColor": "#f97316",
                    "accentColor": "#a855f7",
                    "auraColor": "#c084fc",
                    "horns": 3,
                    "mutantGlitch": True,
                }
            ),
            "sari_sari",
            (now - timedelta(days=2)).isoformat(),
        ),
        (
            product_ids["Datu Puti Soy Sauce Pouch"],
            "Soyling",
            "Spice",
            "Common",
            0,
            72,
            65,
            78,
            70,
            "A steady pantry guardian found near supermarket condiment aisles. Keeps household budgets balanced with pure 200mL consistency.",
            json.dumps(
                {
                    "bodyShape": "orb",
                    "eyeStyle": "cute",
                    "primaryColor": "#0ea5e9",
                    "accentColor": "#38bdf8",
                    "auraColor": "#7dd3fc",
                    "horns": 1,
                    "mutantGlitch": False,
                }
            ),
            "supermarket",
            (now - timedelta(days=1)).isoformat(),
        ),
        (
            product_ids["Nescafe Creamy White Twin Pack"],
            "Kapevolt",
            "Brew",
            "Rare",
            1,
            80,
            85,
            68,
            96,
            "A caffeinated spark sprite mutated when twin-pack weights quietly dipped from 58g to 52g.",
            json.dumps(
                {
                    "bodyShape": "diamond",
                    "eyeStyle": "fierce",
                    "primaryColor": "#eab308",
                    "accentColor": "#ec4899",
                    "auraColor": "#f472b6",
                    "horns": 2,
                    "mutantGlitch": True,
                }
            ),
            "convenience_store",
            now.isoformat(),
        ),
    ]

    for row in starter_creatures:
        conn.execute(
            """
            INSERT INTO creatures (
                product_id, name, element, rarity, is_mutant,
                hp, attack, defense, speed, lore, svg_dna, store_tier, captured_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            row,
        )

    conn.commit()
