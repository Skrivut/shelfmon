"""Run from the backend folder: python -m unittest test_helper"""

import unittest

from fastapi.testclient import TestClient

from main import app
from ml.helper_model import TEST_PATH, load_questions, question_words, read_question, understand
from ml.train_helper import problems
from testing import fresh_database


class HelperTest(unittest.TestCase):
    def setUp(self):
        fresh_database(self)
        self.client = TestClient(app)

    def ask(self, text):
        response = self.client.post("/api/helper", json={"text": text})
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()

    def test_files_are_consistent(self):
        self.assertEqual(problems(load_questions()), [])

    def test_understands_new_questions(self):
        test = load_questions(TEST_PATH)
        right = sum(understand(q["question"])[0] == q["topic"] for q in test)
        self.assertGreaterEqual(right / len(test), 0.65)

    def test_reads_product_size_and_price(self):
        ordinary = question_words(load_questions())
        for text, size, amount in (
            ("Is ₱1,042.50 ok for Argentina 150g", "150g", 1042.5),
            ("P42 for argentina 150 g", "150g", 42),
            ("argentina 42 pesos", "", 42),
            ("555 sardines 155g", "155g", None),
            ("how much was argentina in 2022", "", None),
        ):
            q = read_question(text, ordinary)
            self.assertEqual((q.size, q.amount), (size, amount), text)
        self.assertEqual(read_question("argentna corned beef", ordinary).product_words, ["argentina", "corned", "beef"])

    def test_price(self):
        found = self.ask("How much is Argentina corned beef 150g?")
        self.assertEqual(found["products"], ["DTI092"])
        self.assertIn("₱36.75", found["text"])
        self.assertIn("no suggested price", self.ask("magkano ang purefoods luncheon meat 340g")["text"])

    def test_checks_a_price(self):
        for price, words in (("36.75", "Yes, that's a fair price"), ("42", "₱5.25 above"), ("367.50", "very far"), ("5", "very far")):
            self.assertIn(words, self.ask(f"Is ₱{price} okay for Argentina corned beef 150g?")["text"])
        no_srp = self.ask("Is 215 pesos fair for Purefoods luncheon meat 340g?")["text"]
        self.assertIn("can't call ₱215.00 fair or overpriced", no_srp)
        self.assertIn("₱27.00 more", no_srp)

    def test_never_judges_another_size_or_unknown_product(self):
        for text in ("Is 20 pesos fair for Argentina corned beef 90g?", "Is 20 pesos fair for Oishi prawn crackers?", "Is 42 fair for Argentina?"):
            answer = self.ask(text)["text"]
            self.assertNotIn("fair price", answer)
            self.assertNotIn("above DTI", answer)
        self.assertIn("couldn't find", self.ask("How much is Oishi prawn crackers?")["text"])

    def test_cheapest_is_sorted(self):
        catalog = {p["id"]: p for p in self.client.get("/api/catalog").json()}
        found = [catalog[i] for i in self.ask("What's the cheapest corned beef?")["products"]]
        self.assertEqual({p["category"] for p in found}, {"Corned beef"})
        prices = [p["per_100"]["price"] for p in found]
        self.assertEqual(prices, sorted(prices))
        self.assertIn("Cheapest laundry soap", self.ask("cheapest soap")["examples"])

    def test_smaller_packs_and_old_prices(self):
        self.assertIn("from 130g to 119g", self.ask("Did Safeguard Pure White 119g get smaller?")["text"])
        self.assertIn("8 packs", self.ask("Which packs got smaller?")["text"])
        self.assertIn("went up by ₱2.00", self.ask("Did the price of Argentina corned beef 150g go up?")["text"])

    def test_app_questions_and_everything_else(self):
        self.assertEqual(self.ask("Do I need an account?")["topic"], "accounts")
        self.assertEqual(self.ask("Tell me a joke")["topic"], "off_topic")
        self.assertIsNone(self.ask("asdfgh qwerty")["topic"])
        for text in ("?", "₱", "0", "g" * 200, "Is ₱0 fair for Argentina corned beef 150g?", "<script>alert(1)</script>"):
            self.ask(text)
        self.assertEqual(self.client.post("/api/helper", json={"text": " "}).status_code, 422)
        self.assertEqual(self.client.post("/api/helper", json={"text": "a" * 201}).status_code, 422)


if __name__ == "__main__":
    unittest.main()
