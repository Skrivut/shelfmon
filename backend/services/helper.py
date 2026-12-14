"""The shopping helper. A trained classifier picks the topic, and the answer comes from our price data
or from an answer the team wrote in data/helper_answers.csv. Nothing is generated or made up.
"""

from __future__ import annotations

import csv
from collections import Counter
from typing import Any

from ml.helper_model import Question, understand, words_of
from ml.sm_products import parse_size
from services.catalog import rank_by_name
from services.price_check import ABOVE_SRP, SHEET_PATH, WITHIN_SRP
from services.products import all_products
from services.scans import check_scan

ANSWERS_PATH = SHEET_PATH.parent / "helper_answers.csv"
DATA_TOPICS = ("price", "check_price", "cheapest", "smaller", "price_change")
EXAMPLES = [
    "How much is Argentina corned beef 150g?",
    "Is ₱42 okay for Argentina corned beef 150g?",
    "What's the cheapest corned beef?",
    "Which packs got smaller?",
]
MONTHS = ("January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December")
SHOWN = 5
CLEAR = 0.5  # under this, the page also asks "Not what you meant?"


def load_answers() -> dict[str, dict[str, str]]:
    with open(ANSWERS_PATH, newline="", encoding="utf-8-sig") as handle:
        rows = [{k: (row.get(k) or "").strip() for k in ("topic", "answer", "button", "link")} for row in csv.DictReader(handle)]
    return {r["topic"]: r for r in rows if r["topic"] and r["answer"]}


def peso(amount: float) -> str:
    return f"₱{amount:,.2f}"


def month(text: str) -> str:
    return f"{MONTHS[int(text[5:7]) - 1]} {text[:4]}"


def size_of(product: dict[str, Any]) -> str:
    return product["size"] or (product["sm"] or {}).get("size") or ""


def title(product: dict[str, Any], size: str | None = None) -> str:
    return " ".join(filter(None, (product["name"], size_of(product) if size is None else size)))


def reply(text: str, products: list[dict[str, Any]] = (), examples: list[str] = (), link: dict[str, str] | None = None) -> dict[str, Any]:
    return {"text": text, "products": [p["id"] for p in products][:SHOWN], "examples": list(examples), "link": link}


def _has_size(product: dict[str, Any], size: str) -> bool:
    return parse_size(size) in [parse_size(s) for s in (product["size"], (product["sm"] or {}).get("size")) if s]


def find_products(question: Question, catalog: list[dict[str, Any]]) -> tuple[list[dict[str, Any]], bool]:
    """Products with the most matching words, best first, and whether we're sure about the brand."""
    words = question.product_words
    if not words:
        return [], False
    brands = {words_of(p["name"])[0] for p in catalog} & set(words)
    scored = [(len(set(words) & set(words_of(f"{p['name']} {p['variant']} {p['category']}"))), p) for p in catalog]
    if brands:
        scored = [(n, p) for n, p in scored if brands & set(words_of(f"{p['name']} {p['variant']}"))] or scored
    most = max(n for n, _ in scored)
    ids = {p["id"] for n, p in scored if n == most and n}
    found = [p for p, _ in rank_by_name(" ".join(words), catalog) if p["id"] in ids]
    return found, bool(brands) or not question.unknown_words


def categories_in(question: Question, catalog: list[dict[str, Any]]) -> list[str]:
    """Kinds of product the shopper named: "corned beef" is one, but "soap" could be toilet or laundry soap."""
    words = set(question.product_words)
    names = {p["category"]: set(words_of(p["category"])) for p in catalog}
    whole = [c for c, parts in names.items() if parts <= words]
    return whole or sorted(c for c, parts in names.items() if words and words <= parts)


def _not_found(question: Question, close: list[dict[str, Any]]) -> dict[str, Any]:
    name = " ".join(question.unknown_words)
    if close:
        return reply(f"I couldn't find “{name}” in our list. These are the closest I have:", close)
    return reply(
        f"I couldn't find “{name}” in our list. Try the brand or a shorter name." if name else "Which product do you mean? Include the brand and size if you can.",
        examples=EXAMPLES[:2],
    )


def _fit_size(found: list[dict[str, Any]], size: str) -> tuple[list[dict[str, Any]], str]:
    """Keep the asked size, or say that we don't have it."""
    if not size:
        return found, ""
    same = [p for p in found if _has_size(p, size)]
    return (same, "") if same else (found, f"I don't have the {size} size. ")


def _price(question: Question, catalog: list[dict[str, Any]]) -> dict[str, Any]:
    found, sure = find_products(question, catalog)
    if not found or not sure:
        return _not_found(question, found)
    found, note = _fit_size(found, question.size)
    if len(found) > 1:
        more = f" Here are the closest {SHOWN}." if len(found) > SHOWN else ""
        return reply(f"{note}I found {len(found)} products.{more} Add the size or full name to narrow it down.", found)
    product, sm = found[0], found[0]["sm"]
    store = (sm["branch"] or "SM Markets") + " online" if sm else ""
    parts = []
    if product["srp"] is not None:
        parts.append(f"DTI's suggested price for {title(product, product['size'])} is {peso(product['srp'])}.")
    else:
        parts.append(f"I have no suggested price from DTI for {title(product)}.")
    if sm:
        pack = f"a pack of {sm['pieces']} for {peso(sm['price'])}, or {peso(sm['price_each'])} each" if sm["pieces"] > 1 else f"it for {peso(sm['price'])}"
        size = f" ({sm['size']})" if sm["size"] and product["size"] and parse_size(sm["size"]) != parse_size(product["size"]) else ""
        parts.append(f"{store} listed {pack}{size}.")
    seen = product.get("shopper")
    if seen:
        pack = f"a pack of {seen['pieces']}" if seen["pieces"] > 1 else "it"
        parts.append(f"A shopper saw {pack} for {peso(seen['price'])} at {seen['store']} in {month(seen['created_at'])}.")
    return reply(note + " ".join(parts), found)


def _check(question: Question, catalog: list[dict[str, Any]]) -> dict[str, Any]:
    found, sure = find_products(question, catalog)
    if not found and not question.unknown_words:
        return reply(
            "Tell me the product, its size and the price you saw. You can also scan the tag.",
            examples=[EXAMPLES[1]],
            link={"label": "Scan a price tag", "to": "/app/scan"},
        )
    if not found or not sure:
        return _not_found(question, found)
    found, note = _fit_size(found, question.size)
    if note:  # never judge a price against another size
        return reply(f"{note}We only compare the same size. These are the ones I have:", found)
    if question.amount is None:
        return reply(f"What price did you see? Ask me like this: “Is ₱42 okay for {title(found[0])}?”", found)
    if len(found) > 1:
        return reply(f"Which one costs {peso(question.amount)}? Ask again with the full name and size.", found)

    product, price = found[0], question.amount
    size = question.size or size_of(product)
    result = check_scan({"price": price, "size": size, "pieces": 1}, product)
    name, srp = title(product, size), result["srp"]
    odd = " It's also different from this product's usual prices, so check the tag again." if result["flag"] == "unusual" else ""
    if result["flag"] == "unlikely" or (result["status"] == WITHIN_SRP and price < srp / 2):
        usual = srp if srp is not None else product["sm"] and product["sm"]["price_each"]
        compare = f" The price I have is {peso(usual)}." if usual else ""
        text = f"{peso(price)} is very far from the usual price of {name}.{compare} Check the price and size on the tag again."
    elif result["status"] == ABOVE_SRP:
        text = f"{peso(price)} for {name} is {peso(result['difference'])} above DTI's suggested price of {peso(srp)}.{odd}"
    elif result["status"] == WITHIN_SRP:
        below = f"{peso(-result['difference'])} below" if result["difference"] else "the same as"
        text = f"Yes, that's a fair price. {peso(price)} for {name} is {below} DTI's suggested price{f' of {peso(srp)}' if result['difference'] else ''}.{odd}"
    else:
        reason = f"DTI's price is for {product['size']}, not {size}" if srp is not None else f"I have no suggested price from DTI for {name}"
        text = f"{reason}, so I can't call {peso(price)} fair or overpriced."
        sm = product["sm"]
        if sm and sm["size"] and parse_size(sm["size"]) == parse_size(size):
            gap = round(price - sm["price_each"], 2)
            compare = "the same as" if not gap else f"{peso(abs(gap))} {'more' if gap > 0 else 'less'} than"
            text += f" It's {compare} the {peso(sm['price_each'])} at {sm['branch'] or 'SM Markets'} online."
    return reply(text, found)


def which_kind(kinds: list[str]) -> dict[str, Any]:
    return reply("Which kind do you mean?", examples=[f"Cheapest {k.lower()}" for k in kinds[:SHOWN]])


def _cheapest(question: Question, catalog: list[dict[str, Any]]) -> dict[str, Any]:
    kinds = categories_in(question, catalog)
    if len(kinds) > 1:
        return which_kind(kinds)
    if not kinds:
        found, sure = find_products(question, catalog)
        if not found and not question.unknown_words:
            return reply("Which kind of product?", examples=["Cheapest corned beef", "Cheapest canned sardines", "Cheapest laundry soap"])
        if not found or not sure:
            return _not_found(question, found)
        kinds = list(dict.fromkeys(p["category"] for p in found))
        if len(kinds) > 1:
            return which_kind(kinds)
    priced = [p for p in catalog if p["category"] == kinds[0] and p["per_100"]]
    if not priced:
        return reply(f"I don't have enough sizes and prices to compare {kinds[0].lower()}.")
    unit = Counter(p["per_100"]["unit"] for p in priced).most_common(1)[0][0]
    ranked = sorted((p for p in priced if p["per_100"]["unit"] == unit), key=lambda p: p["per_100"]["price"])
    best = ranked[0]
    label = "100g" if unit == "g" else "100mL"
    size = (best["sm"] or {}).get("size") or best["size"]
    return reply(
        f"Per {label}, the cheapest {kinds[0].lower()} in our list is {title(best, size)}, at {peso(best['per_100']['price'])}. Here are the lowest ones, cheapest first:",
        ranked,
    )


def _smaller(question: Question, catalog: list[dict[str, Any]]) -> dict[str, Any]:
    shrunk = [p for p in catalog if p["shrunk"]]
    if not question.product_words and not question.unknown_words:
        return reply(f"{len(shrunk)} packs in our list got smaller. Here are some of them:", shrunk, link={"label": "See all of them", "to": "/smaller"})
    found, sure = find_products(question, catalog)
    if not found or not sure:
        return _not_found(question, found)
    found = _fit_size(found, question.size)[0]
    smaller = [p for p in found if p["shrunk"]]
    if not smaller:
        name = title(found[0]) if len(found) == 1 else "those products"
        return reply(f"I don't see a smaller pack for {name} in DTI's price lists from 2022 to 2026.", found)
    lines = []
    for p in smaller[:3]:
        before, after = p["shrunk"]["before"], p["shrunk"]["after"]
        price = f"the suggested price stayed at {peso(after['srp'])}" if before["srp"] == after["srp"] else f"the suggested price went from {peso(before['srp'])} to {peso(after['srp'])}"
        lines.append(f"{p['name']} went from {before['size']} to {after['size']}, and {price}.")
    return reply("Yes. " + " ".join(lines), smaller)


def _price_change(question: Question, catalog: list[dict[str, Any]]) -> dict[str, Any]:
    found, sure = find_products(question, catalog)
    if not found or not sure:
        return _not_found(question, found)
    found, note = _fit_size(found, question.size)
    listed = [p for p in found if len(p["history"]) > 1]
    if not listed:
        return reply(f"{note}I don't have older DTI prices for that product.", found)
    if len(listed) > 1:
        return reply(f"{note}Which one do you mean? Open one to see its DTI prices over time, or ask again with the full name and size.", listed)
    product = listed[0]
    first, last = product["history"][0], product["history"][-1]
    change = round(last["srp"] - first["srp"], 2)
    moved = f"went {'up' if change > 0 else 'down'} by {peso(abs(change))}" if change else "is the same"
    return reply(
        f"{note}DTI's suggested price for {title(product, product['size'])} {moved}: {peso(first['srp'])} in {month(first['list'])} and {peso(last['srp'])} in {month(last['list'])}.",
        listed,
    )


DATA_ANSWERS = dict(zip(DATA_TOPICS, (_price, _check, _cheapest, _smaller, _price_change)))


def answer(text: str) -> dict[str, Any]:
    catalog = all_products()
    topic, chance, question = understand(text, [p for p in catalog if "shopper" in p])
    sure = chance >= CLEAR
    # A named product with a price is always a price check, however it's worded.
    if question.product_words and question.amount and topic in (None, "price"):
        topic = "check_price"
    elif topic is None and question.product_words and not question.unknown_words:
        topic = "price"
    if topic in DATA_ANSWERS:
        return {"topic": topic, "sure": sure, **DATA_ANSWERS[topic](question, catalog)}
    written = load_answers().get(topic or "")
    if not written:
        return {"topic": None, "sure": True, **reply("Sorry, I'm not sure what you mean. Try asking another way, or pick one of these.", examples=EXAMPLES)}
    link = {"label": written["button"], "to": written["link"]} if written["button"] and written["link"].startswith("/") else None
    return {"topic": topic, "sure": sure, **reply(written["answer"], examples=EXAMPLES if topic in ("help", "greeting", "off_topic") else (), link=link)}
