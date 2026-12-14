"""Gives every test its own empty database, so tests never touch real accounts or scans.

Tests use a temporary SQLite file. To test PostgreSQL too, set SHELFMON_TEST_PG to the link of an empty
database on this computer. Its tables are deleted before each test, so any other address is refused.
"""

from __future__ import annotations

import os
import tempfile
import unittest
from pathlib import Path

from psycopg.conninfo import conninfo_to_dict

import database

TEST_PG = os.getenv("SHELFMON_TEST_PG", "")


def fresh_database(test: unittest.TestCase) -> None:
    test.addCleanup(setattr, database, "DATABASE_URL", database.DATABASE_URL)
    test.addCleanup(setattr, database, "DB_PATH", database.DB_PATH)
    if TEST_PG:
        if conninfo_to_dict(TEST_PG).get("host") not in ("localhost", "127.0.0.1"):
            raise RuntimeError("SHELFMON_TEST_PG must be a database on this computer.")
        database.DATABASE_URL = TEST_PG
        conn = database.get_connection()
        conn.execute("DROP TABLE IF EXISTS products, scans, sessions, users")
        conn.commit()
        conn.close()
    else:
        folder = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        test.addCleanup(folder.cleanup)
        database.DATABASE_URL = ""
        database.DB_PATH = Path(folder.name) / "test.db"
    database.init_db()
