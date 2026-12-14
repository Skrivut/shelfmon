"""Run from the backend folder: python test_accounts.py"""

import unittest

from fastapi.testclient import TestClient

import database
from main import app
from services import accounts
from testing import TEST_PG, fresh_database

PASSWORD = "only-for-tests"


class AccountsTest(unittest.TestCase):
    def setUp(self):
        fresh_database(self)
        accounts._failed.clear()
        self.client = TestClient(app)
        self.client.__enter__()
        self.addCleanup(self.client.__exit__, None, None, None)

    def call(self, method, path, token=None, **body):
        headers = {"Authorization": f"Bearer {token}"} if token else {}
        return self.client.request(method, f"/api{path}", headers=headers, json=body or None)

    def sign_up(self, name="Ana"):
        data = self.call("POST", "/auth/signup", name=name, email=f"{name}@example.com", password=PASSWORD).json()
        return data["token"], data["user"]["id"]

    def admin(self):
        accounts.make_admin("Boss", "boss@example.com", PASSWORD)
        return self.call("POST", "/auth/login", email="boss@example.com", password=PASSWORD).json()["token"]

    def owner(self, admin, store="SM City Cebu"):
        token, user_id = self.sign_up("Owner")
        self.assertEqual(self.call("POST", f"/admin/users/{user_id}", admin, role="owner", store=store).status_code, 200)
        return token

    def scan(self, token=None, **changes):
        body = {"product_id": "DTI092", "product_name": "Argentina Corned Beef", "size": "150g", "price": 36.75, "store": "SM City Cebu", "seen": "shelf", "source": "camera"}
        self.assertTrue(self.call("POST", "/scans", token, **(body | changes)).json()["saved"])
        conn = database.get_connection()
        try:
            return conn.execute("SELECT MAX(id) AS id FROM scans").fetchone()["id"]
        finally:
            conn.close()

    def test_sign_up_log_in_and_out(self):
        token, _ = self.sign_up()
        me = self.call("GET", "/auth/me", token).json()
        self.assertEqual((me["role"], me["email"]), ("customer", "ana@example.com"))
        self.assertNotIn("password_hash", me)
        self.assertEqual(self.call("POST", "/auth/signup", name="Ana", email="ANA@example.com", password=PASSWORD).status_code, 409)
        self.assertEqual(self.call("POST", "/auth/login", email="Ana@Example.com", password=PASSWORD).status_code, 200)
        self.call("POST", "/auth/logout", token)
        self.assertEqual(self.call("GET", "/auth/me", token).status_code, 401)

    def test_passwords_and_tokens_are_not_stored(self):
        token, _ = self.sign_up()
        conn = database.get_connection()
        stored = str([dict(r) for table in ("users", "sessions") for r in conn.execute(f"SELECT * FROM {table}").fetchall()])
        conn.close()
        self.assertIn("ana@example.com", stored)
        self.assertNotIn(PASSWORD, stored)
        self.assertNotIn(token, stored)

    def test_bad_sign_ups(self):
        good = {"name": "Ana", "email": "ana@example.com", "password": PASSWORD}
        for bad in ({"password": "short"}, {"password": "x" * 200}, {"email": "ana"}, {"name": " "}, {"name": "   "}, {"role": "admin"}):
            self.assertEqual(self.call("POST", "/auth/signup", **(good | bad)).status_code, 422, bad)

    def test_wrong_password_and_limit(self):
        self.sign_up()
        wrong = self.call("POST", "/auth/login", email="ana@example.com", password="nope")
        unknown = self.call("POST", "/auth/login", email="nobody@example.com", password="nope")
        self.assertEqual((wrong.status_code, wrong.json()), (unknown.status_code, unknown.json()))
        for _ in range(4):
            self.call("POST", "/auth/login", email="ana@example.com", password="nope")
        self.assertEqual(self.call("POST", "/auth/login", email="ana@example.com", password=PASSWORD).status_code, 429)

    def test_who_may_do_what(self):
        customer, _ = self.sign_up()
        admin = self.admin()
        owner = self.owner(admin)
        for path, allowed in (("/review/scans", (owner, admin)), ("/admin/users", (admin,)), ("/my/scans", (customer, owner, admin))):
            for token in (None, "made-up", customer, owner, admin):
                expected = 200 if token in allowed else 403 if token in (customer, owner) else 401
                self.assertEqual(self.call("GET", path, token).status_code, expected, (path, token))
        scan = self.scan()
        self.assertEqual(self.call("POST", f"/review/scans/{scan}", customer, decision="approve").status_code, 403)
        self.assertEqual(self.call("POST", f"/review/scans/{scan}", owner, decision="approve").status_code, 403)
        self.assertEqual(self.call("POST", "/admin/users/1", owner, role="admin").status_code, 403)

    def test_admin_changes_accounts(self):
        admin = self.admin()
        token, user_id = self.sign_up()
        self.assertEqual(self.call("POST", f"/admin/users/{user_id}", admin, role="owner").status_code, 422)  # needs a store
        self.assertEqual(self.call("POST", "/admin/users/999", admin, role="customer").status_code, 404)
        self.assertEqual(self.call("POST", f"/admin/users/{user_id}", admin, role="customer", active=False).status_code, 200)
        self.assertEqual(self.call("GET", "/auth/me", token).status_code, 401)
        self.assertEqual(self.call("POST", "/auth/login", email="ana@example.com", password=PASSWORD).status_code, 403)
        own_id = self.call("GET", "/auth/me", admin).json()["id"]
        self.assertEqual(self.call("POST", f"/admin/users/{own_id}", admin, role="customer").status_code, 400)

    def test_admin_approves_rejects_and_undoes(self):
        customer, _ = self.sign_up()
        admin = self.admin()
        scan = self.scan(customer, price=38.5)
        prices = lambda: self.call("GET", "/catalog/DTI092/shopper-prices").json()
        self.assertEqual(prices(), [])
        row = self.call("GET", "/review/scans", admin).json()["scans"][0]
        self.assertEqual((row["shopper"], row["review"]), ("Ana", "pending"))
        self.call("POST", f"/review/scans/{scan}", admin, decision="approve")
        self.assertEqual([p["price"] for p in prices()], [38.5])
        self.assertNotIn("user_id", prices()[0])
        self.call("POST", f"/review/scans/{scan}", admin, decision="undo")
        self.assertEqual(prices(), [])
        self.assertEqual(self.call("POST", f"/review/scans/{scan}", admin, decision="reject").status_code, 422)  # needs a reason
        self.call("POST", f"/review/scans/{scan}", admin, decision="reject", reason="price")
        mine = self.call("GET", "/my/scans", customer).json()
        self.assertEqual([(s["review"], s["reason"]) for s in mine], [("rejected", "price")])

    def test_online_prices_are_not_shown_as_shelf_prices(self):
        scan = self.scan(seen="online", store="SM Markets")
        self.call("POST", f"/review/scans/{scan}", self.admin(), decision="approve")
        self.assertEqual(self.call("GET", "/catalog/DTI092/shopper-prices").json(), [])

    def test_owner_only_handles_their_store(self):
        admin = self.admin()
        owner = self.owner(admin)
        customer, _ = self.sign_up()
        here = self.scan(customer, store="sm  city cebu")
        other, online = self.scan(store="Puregold"), self.scan(seen="online")
        listed = self.call("GET", "/review/scans", owner).json()
        self.assertEqual([s["id"] for s in listed["scans"]], [here])
        self.assertIsNone(listed["scans"][0]["shopper"])  # the store can't see who scanned
        for scan in (other, online, 999):
            self.assertEqual(self.call("POST", f"/review/scans/{scan}", owner, decision="right").status_code, 404)
        self.assertEqual(self.call("POST", f"/review/scans/{here}", owner, decision="right").json()["review"], "approved")

    def test_owner_cannot_reject_or_approve_odd_or_own_scans(self):
        admin = self.admin()
        owner = self.owner(admin)
        high, odd, own = self.scan(price=36.75), self.scan(price=3850, confirmed=True), self.scan(owner)
        self.assertEqual(self.call("POST", f"/review/scans/{high}", owner, decision="wrong", reason="price").json()["review"], "pending")
        self.assertEqual(self.call("POST", f"/review/scans/{odd}", owner, decision="right").json()["review"], "pending")
        self.assertEqual(self.call("POST", f"/review/scans/{own}", owner, decision="right").status_code, 403)
        waiting = {s["id"]: s for s in self.call("GET", "/review/scans", admin).json()["scans"]}
        self.assertEqual((waiting[high]["owner_says"], waiting[high]["owner_reason"], waiting[odd]["owner_says"]), ("wrong", "price", "right"))
        self.assertEqual(next(iter(waiting)), odd)  # odd prices come first
        self.call("POST", f"/review/scans/{high}", admin, decision="approve")
        self.assertEqual(self.call("POST", f"/review/scans/{high}", owner, decision="wrong", reason="price").status_code, 409)

    def test_stores(self):
        self.owner(self.admin(), "Gaisano  Main")
        self.assertEqual(self.call("GET", "/stores").json(), ["7-Eleven MJ Cuenco", "Gaisano Main", "Metro Colon", "SM City Cebu"])

    def test_admin_command_can_run_again(self):
        self.assertEqual(accounts.make_admin("Boss", "boss@example.com", PASSWORD), "created")
        self.assertEqual(accounts.make_admin("Boss", "BOSS@example.com", "a-new-one"), "updated")
        self.assertEqual(self.call("POST", "/auth/login", email="boss@example.com", password=PASSWORD).status_code, 401)
        self.assertEqual(self.call("POST", "/auth/login", email="boss@example.com", password="a-new-one").status_code, 200)

    def test_data_survives_a_restart(self):
        token, _ = self.sign_up()
        database.init_db()
        self.assertEqual(self.call("GET", "/auth/me", token).status_code, 200)

    @unittest.skipIf(TEST_PG, "only old SQLite files need this")
    def test_old_database(self):
        # A file from before accounts and added products gets what's missing and keeps its rows.
        conn = database.get_connection()
        conn.executescript(f"DROP TABLE products; DROP TABLE scans; {database.TABLES.format(id='INTEGER PRIMARY KEY AUTOINCREMENT')} DROP TABLE products;")
        conn.execute(
            """INSERT INTO scans (product_id, product_name, size, price, seen, store, source, status, flag, created_at)
            VALUES ('DTI092', 'Argentina', '150g', 37, 'shelf', 'SM City Cebu', 'typed', 'above_srp', 'ok', '2026-12-01')"""
        )
        conn.commit()
        conn.close()
        database.init_db()
        self.assertEqual(self.scan(), 2)
        self.assertEqual(len(self.call("GET", "/review/scans", self.admin()).json()["scans"]), 2)


if __name__ == "__main__":
    unittest.main()
