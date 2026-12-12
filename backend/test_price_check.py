"""Run from the backend folder: python test_price_check.py"""

import unittest

from services.price_check import check_price, load_price_sheet, normalize_size, parse_price


class PriceCheckTests(unittest.TestCase):
    def status(self, *args):
        return check_price(*args)["status"]

    def test_dti_listed_products(self):
        self.assertEqual(self.status("36.75", "150g", "36.75", "150g"), "within_srp")
        self.assertEqual(self.status("30", "150g", "36.75", "150g"), "within_srp")
        result = check_price("38.00", "150 g", "36.75", "150g")
        self.assertEqual((result["status"], result["difference"]), ("above_srp", 1.25))

    def test_product_without_dti_srp_gets_no_verdict(self):
        for missing in (None, "", "N/A"):
            result = check_price("22.50", "100g", missing, "")
            self.assertEqual(result["status"], "no_dti_srp")
            self.assertFalse(result["dti_listed"])
            self.assertIsNone(result["difference"])
            self.assertEqual(result["store_price"], 22.5)

    def test_different_or_missing_size_is_not_compared(self):
        self.assertEqual(self.status("49", "130g", "49", "119g"), "size_mismatch")
        self.assertEqual(self.status("49", "", "49", "119g"), "size_mismatch")

    def test_missing_or_bad_price(self):
        for bad in (None, "", "abc", "-5", "0", "nan"):
            self.assertEqual(self.status(bad, "150g", "36.75", "150g"), "no_price")

    def test_multipack_is_judged_per_piece(self):
        result = check_price("54.00", "55g", "9.00", "55g", "6")
        self.assertEqual((result["status"], result["price_each"], result["difference"]), ("within_srp", 9.0, 0.0))
        self.assertEqual(self.status("60.00", "55g", "9.00", "55g", "6"), "above_srp")
        for blank in ("", None, "0", "abc"):
            self.assertEqual(check_price("10", "55g", "9", "55g", blank)["pieces"], 1)

    def test_parsing(self):
        self.assertEqual(parse_price("₱1,022.50"), 1022.5)
        self.assertEqual(normalize_size("1 L"), normalize_size("1000mL"))
        self.assertEqual(normalize_size("1kg"), "1000g")

    def test_real_sheet_loads_with_both_kinds_of_product(self):
        rows = {r["product_id"]: r for r in load_price_sheet()}
        self.assertEqual(rows["SM002"]["product_name"], "Boy Bawang Cornick Garlic")
        self.assertEqual(rows["SM002"]["status"], "no_dti_srp")
        self.assertTrue(any(r["dti_listed"] for r in rows.values()))


if __name__ == "__main__":
    unittest.main()
