"""Run from the backend folder: python test_scans.py"""

import unittest

from fastapi.testclient import TestClient

import database
from main import app
from services.catalog import load_catalog
from services.tag_reader import find_price, read_tag
from testing import fresh_database


def tag(*lines):
    """Lines as Tesseract gives them. Each is text, or (text, letter height)."""
    pairs = [(line, 40) if isinstance(line, str) else line for line in lines]
    return [{"text": text, "words": [{"text": w, "height": height} for w in text.split()]} for text, height in pairs]


class TagReaderTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.catalog = load_catalog()
        cls.names = {p["id"]: p["name"] for p in cls.catalog}

    def read(self, *lines):
        return read_tag(tag(*lines), self.catalog)

    def test_real_ocr_output(self):
        result = self.read("ARGENTINA CORNED BEEF", "150G", ("£38.50", 150), "4800187244670 1 2/12/26")
        self.assertEqual((result["matches"][0], result["price"], result["size"], result["sure"]), ("DTI092", 38.5, "150g", True))
        result = self.read("LUCKY ME INSTANT MAMI", "CHICKEN 55G 6PCS", ('P54"', 150))
        self.assertEqual((result["matches"][0], result["price"], result["pieces"]), ("DTI128", None, 6))
        result = self.read("WILKINS DISTILLED WATER 500ML", ("17.00", 150))
        self.assertEqual((self.names[result["matches"][0]], result["size"], result["price"]), ("Wilkins", "500mL", 17.0))

    def test_price_choice(self):
        self.assertEqual(find_price(tag("WAS 24.00", ("P23.00", 150))), 23.0)
        self.assertEqual(find_price(tag(("WAS 24.00", 200), "P23.00")), 23.0)
        self.assertEqual(find_price(tag("₱1,022.50")), 1022.5)
        self.assertEqual(find_price(tag("₱ 38,50")), 38.5)
        for unreadable in ("F225", "P29\"", "12/12/26", "4800187244670", "12.50 kg", "0.00", ""):
            self.assertIsNone(find_price(tag(unreadable)), unreadable)

    def test_several_products(self):
        page = self.read("ARGENTINA CORNED BEEF 150G", "P36.75", "DELIMONDO CORNED BEEF 380G", "P184.00")
        self.assertEqual((page["several"], page["price"], page["sure"]), (True, None, False))
        self.assertTrue(self.read("P2400", "P2525")["several"])  # blurry prices without the dot
        for one in (["WAS 24.00", ("P23.00", 100)], [("P38.50", 150), ("12.25", 30)], ["REG 24.00", "P23.00"], ["P17.00"], []):
            self.assertFalse(self.read(*one)["several"], one)

    def test_grams_before_ounces(self):
        self.assertEqual(self.read("OISHI PRAWN CRACKERS 2.12 oz. (60g)", "24.00")["size"], "60g")
        self.assertEqual(self.read("PIATTOS 1.5 oz", "24.00")["size"], "1.5oz")

    def test_unknown_or_empty_tag(self):
        self.assertEqual(self.read()["matches"], [])
        self.assertFalse(self.read("OISHI PRAWN CRACKERS 60G", "P19.75")["sure"])
        self.assertFalse(self.read("PUREGOLD CORNED BEEF 150G", "P30.00")["sure"])

    def test_number_brand_and_misread_letter(self):
        self.assertEqual(self.names[self.read("555 SARDINES IN TOMATO SAUCE 155G")["matches"][0]], "555 Sardines In Tomato Sauce")
        result = self.read("SAFEGUAPD PURE WHITE 119G")
        self.assertEqual((result["matches"][0], result["sure"]), ("DTI221", True))


class ScanApiTest(unittest.TestCase):
    def setUp(self):
        fresh_database(self)
        self.client = TestClient(app)
        self.client.__enter__()
        self.addCleanup(self.client.__exit__, None, None, None)

    def scan(self, **changes):
        body = {"product_id": "DTI092", "product_name": "Argentina Corned Beef", "size": "150g", "price": 38.5, "store": "SM City Cebu", "seen": "shelf", "source": "camera"}
        return self.client.post("/api/scans", json=body | changes)

    def rows(self):
        conn = database.get_connection()
        try:
            return [dict(r) for r in conn.execute("SELECT * FROM scans").fetchall()]
        finally:
            conn.close()

    def test_overpriced_scan_is_saved_for_review(self):
        result = self.scan().json()
        self.assertEqual((result["status"], result["difference"], result["saved"]), ("above_srp", 1.75, True))
        self.assertEqual([(r["product_id"], r["review"]) for r in self.rows()], [("DTI092", "pending")])

    def test_likely_mistake_needs_confirming(self):
        result = self.scan(price=3850).json()
        self.assertEqual((result["flag"], result["saved"]), ("unlikely", False))
        self.assertEqual(self.rows(), [])
        self.assertTrue(self.scan(price=3850, confirmed=True).json()["saved"])
        self.assertEqual(self.rows()[0]["flag"], "unlikely")

    def test_multipack_and_smaller_pack(self):
        pack = self.scan(product_id="DTI128", product_name="Mami", size="55g", price=54, pieces=6).json()
        self.assertEqual((pack["status"], pack["price_each"]), ("within_srp", 9.0))
        small = self.scan(size="140g", price=36.75).json()
        self.assertEqual((small["status"], small["smaller_pack"]), ("size_mismatch", {"listed_size": "150g", "less_pct": 7}))

    def test_products_without_a_dti_price(self):
        self.assertEqual(self.scan(product_id="SM002", product_name="Boy Bawang", size="100g", price=25).json()["status"], "no_dti_srp")
        new = self.scan(product_id=None, product_name="Oishi Prawn Crackers", size="60g", price=19.75).json()
        self.assertEqual((new["status"], new["flag"], new["saved"]), ("no_dti_srp", "unchecked", True))

    def test_bad_input(self):
        self.assertEqual(self.scan(product_id="NOPE").status_code, 404)
        for bad in ({"price": 0}, {"price": -5}, {"price": "abc"}, {"pieces": 0}, {"store": " "}, {"product_name": ""}, {"size": "x" * 50}, {"seen": "dream"}, {"source": "photo"}):
            self.assertEqual(self.scan(**bad).status_code, 422, bad)
        self.assertEqual(self.rows(), [])

    def test_online_and_gallery_are_recorded(self):
        self.assertTrue(self.scan(seen="online", source="gallery", store="SM Markets").json()["saved"])
        self.assertEqual([(r["seen"], r["source"]) for r in self.rows()], [("online", "gallery")])

    def test_reading_endpoint(self):
        result = self.client.post("/api/scans/read", json={"lines": tag("SAFEGUARD PURE WHITE", "119G", ("P52.75", 150))}).json()
        self.assertEqual((result["matches"][0], result["price"]), ("DTI221", 52.75))


if __name__ == "__main__":
    unittest.main()
