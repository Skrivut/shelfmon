import tempfile
import unittest
from pathlib import Path

import database
from ml.scan_prices import load_scan_prices
from ml.sm_products import load_sm_products
from ml.train_model import brand_group, load_products, with_scans


class ApprovedScansInTraining(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        _, rows = load_products()
        cls.rows = rows + load_sm_products(rows)

    def setUp(self):
        self.folder = tempfile.TemporaryDirectory()
        self.old_path, database.DB_PATH = database.DB_PATH, Path(self.folder.name) / "test.db"
        database.init_db()

    def tearDown(self):
        database.DB_PATH = self.old_path
        self.folder.cleanup()

    def add(self, price, product_id="DTI193", size="135g", pieces=1, seen="shelf", review="approved"):
        conn = database.get_connection()
        conn.execute(
            """INSERT INTO scans (product_id, product_name, size, pieces, price, seen, store, source, status, flag, review, created_at)
               VALUES (?, 'Test', ?, ?, ?, ?, 'SM City Cebu', 'typed', 'within_srp', 'ok', ?, '2026-12-12')""",
            (product_id, size, pieces, price, seen, review),
        )
        conn.commit()
        conn.close()

    def test_no_scans(self):
        self.assertEqual(load_scan_prices(self.rows), [])

    def test_only_approved_shelf_scans_count(self):
        self.add(15, review="pending")
        self.add(15, review="rejected")
        self.add(15, seen="online")
        self.add(15, product_id=None)
        self.add(15, size="")
        self.add(15, size="135ml")
        self.assertEqual(load_scan_prices(self.rows), [])
        self.add(49)
        found = load_scan_prices(self.rows)
        self.assertEqual([(r["product_id"], r["size_value"], r["srp"]) for r in found], [("DTI193", 135.0, 49)])
        self.assertEqual(found[0]["category"], "Powdered milk")

    def test_repeated_scans_count_once_at_the_middle_price(self):
        for price in (49, 50, 50, 70):
            self.add(price)
        self.add(96, pieces=2)
        self.assertEqual([r["srp"] for r in load_scan_prices(self.rows)], [50])

    def test_scans_of_tested_brands_are_left_out(self):
        self.add(49)
        scans = load_scan_prices(self.rows)
        milk = [r for r in self.rows if r["product_id"] == "DTI193"]
        others = [r for r in self.rows if brand_group(r) != brand_group(milk[0])]
        self.assertEqual(with_scans(others, milk, scans), others)
        self.assertEqual(len(with_scans(milk, others, scans)), len(milk) + 1)


if __name__ == "__main__":
    unittest.main()
