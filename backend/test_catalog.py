"""Run from the backend folder: python test_catalog.py"""

import unittest

from services.catalog import find_shrunk_packs, load_catalog, suggest


def dti_row(product_id, bulletin, size, srp, name="Soap"):
    return {
        "product_id": product_id, "bulletin": bulletin, "category": "Toilet soap", "product_name": name,
        "size": f"{size}g", "size_value": str(size), "size_unit": "g", "area": "nationwide", "market": "all",
        "dti_srp": str(srp),
    }


class ShrunkPackTest(unittest.TestCase):
    def test_smaller_pack_replacing_a_bigger_one(self):
        found = find_shrunk_packs([dti_row("A", "2024-01", 100, 20), dti_row("B", "2026-05", 90, 20)])
        self.assertEqual((found["B"]["less_pct"], found["B"]["per_unit_increase_pct"]), (10, 11))

    def test_not_shrunk(self):
        bigger = [dti_row("A", "2024-01", 100, 20), dti_row("B", "2026-05", 110, 20)]
        tiny_change = [dti_row("A", "2024-01", 100, 20), dti_row("B", "2026-05", 98, 20)]
        too_different = [dti_row("A", "2024-01", 100, 20), dti_row("B", "2026-05", 50, 12)]
        both_still_sold = [dti_row("A", "2024-01", 100, 20), dti_row("A", "2026-05", 100, 20), dti_row("B", "2026-05", 90, 18)]
        small_was_always_there = [
            dti_row("A", "2024-01", 100, 20), dti_row("B", "2024-01", 90, 18), dti_row("B", "2026-05", 90, 18),
        ]
        for rows in (bigger, tiny_change, too_different, both_still_sold, small_was_always_there):
            self.assertEqual(find_shrunk_packs(rows), {})


class CatalogTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.catalog = load_catalog()
        cls.by_id = {p["id"]: p for p in cls.catalog}

    def test_ids_are_unique(self):
        self.assertEqual(len(self.by_id), len(self.catalog))

    def test_listed_multipack(self):
        kopiko = self.by_id["DTI072"]
        self.assertEqual((kopiko["sm"]["pieces"], kopiko["sm"]["price_each"], kopiko["difference"]), (30, 7.98, -0.52))

    def test_product_without_srp(self):
        snack = self.by_id["SM002"]
        self.assertEqual((snack["srp"], snack["status"], snack["shrunk"], snack["history"]), (None, "no_dti_srp", None, []))

    def test_shared_dti_entry_gets_its_history(self):
        self.assertEqual(self.by_id["SM046"]["history"], self.by_id["DTI128"]["history"])

    def test_real_shrunk_packs(self):
        sizes = {(p["shrunk"]["before"]["size"], p["shrunk"]["after"]["size"]) for p in self.catalog if p["shrunk"]}
        self.assertLessEqual({("130g", "119g"), ("410mL", "370mL"), ("28g", "20g")}, sizes)

    def test_misspelled_search(self):
        names = [self.by_id[i]["name"] for i in suggest("argentna corned beaf", self.catalog)]
        self.assertTrue(any("Argentina Corned Beef" in n for n in names), names)
        self.assertEqual(suggest("", self.catalog), [])
        self.assertEqual(suggest("zzqqxx", self.catalog), [])


if __name__ == "__main__":
    unittest.main()
