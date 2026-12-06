"""Skannerz-inspired procedural ShelfMon creature generator."""

from __future__ import annotations

import hashlib
import json
from typing import Any

CATEGORY_ELEMENTS: dict[str, tuple[str, str, str]] = {
    "Instant Noodles": ("Noodle", "#f97316", "#fdba74"),
    "Coffee & Beverages": ("Brew", "#eab308", "#fde047"),
    "Canned Goods": ("Steel", "#06b6d4", "#67e8f9"),
    "Condiments": ("Spice", "#0ea5e9", "#7dd3fc"),
    "Dairy & Milk": ("Cream", "#10b981", "#6ee7b7"),
    "Pantry": ("Spark", "#6366f1", "#a5b4fc"),
}

PREFIXES: dict[str, list[str]] = {
    "Noodle": ["Canton", "Miki", "Ramen", "Sachet", "Wok"],
    "Brew": ["Kape", "Roast", "Crema", "Java", "Mocha"],
    "Steel": ["Tuna", "Tin", "Flake", "Alloy", "Can"],
    "Spice": ["Soy", "Tang", "Zest", "Tide", "Drop"],
    "Cream": ["Milko", "Dairy", "Frost", "Lacto", "Whey"],
    "Spark": ["Tag", "Shelf", "Scan", "Peso", "Barya"],
}

SUFFIXES = ["mon", "ox", "ling", "volt", "claw", "fin", "byte", "puff"]
SHAPES = ["orb", "spiky", "diamond", "hex", "shield"]
EYES = ["cute", "visor", "fierce", "cyber"]


def generate_creature(
    product_name: str,
    category: str,
    store_tier: str,
    is_shrinkflation: bool,
    is_anomaly: bool,
    unit_price: float,
    weight_drop_pct: float = 0.0,
) -> dict[str, Any]:
    """Generate a unique procedural ShelfMon creature card from scan metadata."""
    element, primary, aura = CATEGORY_ELEMENTS.get(category, ("Spark", "#6366f1", "#a5b4fc"))

    seed_str = f"{product_name}|{store_tier}|{is_shrinkflation}|{round(unit_price, 2)}"
    digest = hashlib.sha256(seed_str.encode("utf-8")).digest()

    pref_list = PREFIXES.get(element, PREFIXES["Spark"])
    prefix = pref_list[digest[0] % len(pref_list)]
    suffix = SUFFIXES[digest[1] % len(SUFFIXES)]
    name = f"{prefix}{suffix}".capitalize()

    if is_shrinkflation:
        rarity = "Shrinkflation Mutant"
        accent = "#a855f7"
        aura = "#c084fc"
        mutant_glitch = True
    elif is_anomaly:
        rarity = "Inflation Apex"
        accent = "#ef4444"
        aura = "#fca5a5"
        mutant_glitch = False
    elif store_tier == "sari_sari":
        rarity = "Rare"
        accent = "#14b8a6"
        mutant_glitch = False
    elif store_tier == "convenience_store":
        rarity = "Uncommon"
        accent = "#f59e0b"
        mutant_glitch = False
    else:
        rarity = "Common"
        accent = "#38bdf8"
        mutant_glitch = False

    bonus = 18 if is_shrinkflation else (12 if is_anomaly else 0)
    hp = 62 + (digest[2] % 30) + bonus
    attack = 58 + (digest[3] % 34) + bonus
    defense = 55 + (digest[4] % 32)
    speed = 60 + (digest[5] % 35) + (8 if store_tier == "sari_sari" else 0)

    tier_label = {
        "supermarket": "supermarket aisle",
        "convenience_store": "24/7 convenience shelf",
        "sari_sari": "neighborhood sari-sari window",
    }.get(store_tier, "local retail shelf")

    if is_shrinkflation:
        lore = (
            f"Mutated in a {tier_label} after {product_name} shrank by {abs(weight_drop_pct):.1f}%. "
            f"Feeds on hidden unit-price hikes (₱{unit_price:.3f}/unit)."
        )
    elif is_anomaly:
        lore = (
            f"Awakened by an unusual price spike spotted in a {tier_label}. "
            f"Alerts nearby shoppers to check competing shelves."
        )
    else:
        lore = (
            f"Synthesized from a verified {product_name} scan at a {tier_label}. "
            f"Helps crowdsource fair local price benchmarks."
        )

    svg_dna = {
        "bodyShape": SHAPES[digest[6] % len(SHAPES)],
        "eyeStyle": EYES[digest[7] % len(EYES)],
        "primaryColor": primary,
        "accentColor": accent,
        "auraColor": aura,
        "horns": (digest[8] % 3) + 1,
        "mutantGlitch": mutant_glitch,
    }

    return {
        "name": name,
        "element": element,
        "rarity": rarity,
        "is_mutant": 1 if is_shrinkflation else 0,
        "hp": min(120, hp),
        "attack": min(120, attack),
        "defense": min(120, defense),
        "speed": min(120, speed),
        "lore": lore,
        "svg_dna": json.dumps(svg_dna),
        "svg_dna_obj": svg_dna,
        "store_tier": store_tier,
    }
