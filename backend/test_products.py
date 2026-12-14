"""Run from the backend folder: python -m unittest test_products"""

import unittest
from unittest.mock import patch

import database
import test_accounts  # not the class itself, or its tests would run twice

CHIPS = {"product_id": None, "product_name": "oishi prawn", "size": "60g", "price": 19.75}
FORM = {"name": "Oishi Prawn Crackers", "size": "60g", "category": "Snacks"}


class AddedProductsTest(unittest.TestCase):
    setUp, call, sign_up, admin, owner, scan = (
        getattr(test_accounts.AccountsTest, name) for name in ("setUp", "call", "sign_up", "admin", "owner", "scan")
    )

    def add(self, token, scan, **changes):
        return self.call("POST", f"/review/scans/{scan}/add-product", token, **(FORM | changes))

    def added(self):
        return [p for p in self.call("GET", "/catalog").json() if p["id"].startswith("NEW")]

    def waiting(self, token):
        return {s["id"]: s for s in self.call("GET", "/review/scans", token).json()["scans"]}

    def test_added_product_can_be_found_and_scanned(self):
        admin = self.admin()
        customer, _ = self.sign_up()
        scan = self.scan(customer, **CHIPS)
        self.assertEqual(self.added(), [])
        product_id = self.add(admin, scan).json()["product_id"]
        product = self.added()[0]
        self.assertEqual((product["id"], product["name"], product["category"], product["srp"]), (product_id, "Oishi Prawn Crackers", "Snacks", None))
        self.assertEqual((product["shopper"]["price"], product["shopper"]["store"]), (19.75, "SM City Cebu"))
        self.assertEqual([p["price"] for p in self.call("GET", f"/catalog/{product_id}/shopper-prices").json()], [19.75])
        self.assertEqual([(s["product_name"], s["review"]) for s in self.call("GET", "/my/scans", customer).json()], [("Oishi Prawn Crackers", "approved")])
        self.assertIn(product_id, self.call("GET", "/catalog/suggest?q=oishi pron").json())
        tag = [{"text": t, "words": [{"text": w, "height": 40} for w in t.split()]} for t in ("OISHI PRAWN CRACKERS 60G", "P21.00")]
        self.assertEqual(self.call("POST", "/scans/read", lines=tag).json()["matches"][0], product_id)

        # Its approved price now catches mistakes and smaller packs, but is never a DTI price.
        again = CHIPS | {"product_id": product_id, "store": "SM City Cebu", "seen": "shelf", "source": "typed"}
        self.assertEqual(self.call("POST", "/scans", **(again | {"price": 1975})).json()["flag"], "unlikely")
        small = self.call("POST", "/scans", **(again | {"size": "54g"})).json()
        self.assertEqual((small["status"], small["smaller_pack"]["less_pct"]), ("no_dti_srp", 10))

    def test_only_admins_can_add_or_match(self):
        admin = self.admin()
        owner = self.owner(admin)
        customer, _ = self.sign_up()
        scan = self.scan(**CHIPS)
        for token, status in ((None, 401), (customer, 403), (owner, 403)):
            self.assertEqual(self.add(token, scan).status_code, status)
            self.assertEqual(self.call("POST", f"/review/scans/{scan}/match", token, product_id="DTI092").status_code, status)
        self.assertEqual(self.added(), [])

    def test_a_store_owner_cannot_approve_a_product_we_do_not_have(self):
        admin = self.admin()
        owner = self.owner(admin)
        scan = self.scan(**CHIPS)
        self.assertEqual(self.call("POST", f"/review/scans/{scan}", owner, decision="right").json()["review"], "pending")
        self.assertEqual(self.waiting(admin)[scan]["owner_says"], "right")

    def test_bad_or_repeated_products(self):
        admin = self.admin()
        first, second = self.scan(**CHIPS), self.scan(**CHIPS)
        for bad in ({"name": " "}, {"name": "x" * 121}, {"size": " "}, {"category": "Spaceships"}):
            self.assertEqual(self.add(admin, first, **bad).status_code, 422, bad)
        self.assertEqual(self.add(admin, first, name="argentina  corned beef", size="150 g", category="Corned beef").status_code, 409)
        self.assertEqual(self.add(admin, 999).status_code, 404)
        self.assertEqual(self.add(admin, first).status_code, 200)
        self.assertEqual(self.add(admin, first, name="Another name").status_code, 409)  # already added
        self.assertEqual(self.add(admin, second, name="OISHI prawn crackers").status_code, 409)
        self.assertEqual(self.add(admin, second, size="90g", category="Other").status_code, 200)  # another size is another product
        self.assertEqual([p["size"] for p in self.added()], ["60g", "90g"])

    def test_match_to_a_product_we_have(self):
        admin = self.admin()
        scan = self.scan(product_id=None, product_name="argentina cornbeef", size="150g", price=42)
        self.assertEqual(self.call("POST", f"/review/scans/{scan}/match", admin, product_id="NOPE").status_code, 404)
        self.assertEqual(self.call("POST", f"/review/scans/{scan}/match", admin, product_id="DTI092").status_code, 200)
        row = self.waiting(admin)[scan]  # still waiting, but now compared with DTI's price
        self.assertEqual((row["product_id"], row["product_name"], row["status"], row["srp"]), ("DTI092", "Argentina Corned Beef", "above_srp", 36.75))
        self.assertEqual(self.call("POST", f"/review/scans/{scan}/match", admin, product_id="DTI193").status_code, 409)

    def test_undo_takes_the_product_out(self):
        admin = self.admin()
        first, second = self.scan(**CHIPS), self.scan(**CHIPS, store="Metro Colon")
        product_id = self.add(admin, first).json()["product_id"]
        self.call("POST", f"/review/scans/{second}/match", admin, product_id=product_id)
        self.call("POST", f"/review/scans/{second}", admin, decision="approve")
        done = {s["id"]: s["added"] for s in self.call("GET", "/review/scans?done=true", admin).json()["scans"]}
        self.assertEqual(done, {first: True, second: False})
        self.call("POST", f"/review/scans/{second}", admin, decision="undo")  # only undoes that price
        self.assertEqual(len(self.added()), 1)
        self.call("POST", f"/review/scans/{second}", admin, decision="approve")
        self.call("POST", f"/review/scans/{first}", admin, decision="undo")
        self.assertEqual(self.added(), [])
        self.assertEqual([(s["product_id"], s["review"]) for s in self.waiting(admin).values()], [(None, "pending")] * 2)
        self.assertNotEqual(self.add(admin, first).json()["product_id"], product_id)  # an old link never opens another product

    def test_helper_knows_added_products(self):
        ask = lambda text: self.call("POST", "/helper", text=text).json()
        self.assertIn("couldn't find", ask("How much is Oishi prawn crackers?")["text"])
        admin = self.admin()
        self.add(admin, self.scan(**CHIPS))
        self.assertIn("A shopper saw it for ₱19.75 at SM City Cebu", ask("How much is Oishi prawn crackers?")["text"])
        self.assertIn("can't call ₱25.00 fair", ask("Is 25 pesos fair for Oishi prawn crackers 60g?")["text"])
        self.add(admin, self.scan(**CHIPS), name="Cheapest How Much Chips", size="30g")  # must not confuse the helper
        self.assertEqual(ask("What's the cheapest corned beef?")["topic"], "cheapest")

    def test_listed_products_still_show_without_the_database(self):
        with patch("services.products.get_connection", side_effect=database.DatabaseError[0]("down")), patch("builtins.print"):
            self.assertEqual(len(self.call("GET", "/catalog").json()), 251)


if __name__ == "__main__":
    unittest.main()
