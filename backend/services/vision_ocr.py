"""Google Gemini Multimodal Vision OCR + Zero-Setup Demo Fallback."""

from __future__ import annotations

import base64
import json
import os
import re
from typing import Any

import httpx

GEMINI_SCHEMA: dict[str, Any] = {
    "type": "OBJECT",
    "properties": {
        "product_detected": {"type": "BOOLEAN"},
        "product_name": {"type": "STRING"},
        "brand": {"type": "STRING"},
        "category": {"type": "STRING"},
        "net_weight": {"type": "NUMBER"},
        "unit": {"type": "STRING", "enum": ["g", "ml", "kg", "l"]},
        "price": {"type": "NUMBER"},
        "barcode": {"type": "STRING"},
        "confidence": {"type": "NUMBER"},
        "notes": {"type": "STRING"},
    },
    "required": [
        "product_detected",
        "product_name",
        "brand",
        "category",
        "net_weight",
        "unit",
        "price",
        "confidence",
    ],
}


def _normalize_weight_unit(weight: float, unit: str) -> tuple[float, str]:
    u = unit.lower().strip()
    if u == "kg":
        return round(weight * 1000.0, 2), "g"
    if u == "l":
        return round(weight * 1000.0, 2), "ml"
    if u in ("g", "ml"):
        return round(weight, 2), u
    return round(weight, 2), "g"


DEFAULT_FLASH_CANDIDATES = [
    "gemini-flash-latest",
    "gemini-flash-lite-latest",
    "gemini-3.5-flash-lite",
    "gemini-2.5-flash-lite",
    "gemini-3.8-flash",
    "gemini-2.5-flash",
]
_CACHED_MODEL: str | None = None


async def _discover_flash_model(client: httpx.AsyncClient, api_key: str) -> str | None:
    """Query Gemini /v1beta/models to find an active Flash model supporting generateContent."""
    resp = await client.get(
        "https://generativelanguage.googleapis.com/v1beta/models",
        headers={"x-goog-api-key": api_key},
    )
    if resp.status_code != 200:
        return None
    models = resp.json().get("models", [])
    flash_hits = [
        m["name"].removeprefix("models/")
        for m in models
        if "flash" in m.get("name", "").lower()
        and "generateContent" in m.get("supportedGenerationMethods", [])
    ]
    return flash_hits[0] if flash_hits else None


async def extract_product_from_image(
    image_bytes: bytes,
    mime_type: str,
    filename: str = "",
    hint_text: str = "",
) -> dict[str, Any]:
    """Call Gemini Multimodal Vision API with structured JSON schema, or fall back cleanly."""
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    env_model = os.getenv("GEMINI_MODEL", "").strip()

    if api_key:
        b64 = base64.b64encode(image_bytes).decode("utf-8")
        prompt = (
            "You are a Philippine retail price & shrinkflation OCR extractor. "
            "First verify if a real retail product, packaging, barcode, or shelf price tag is clearly visible. "
            "If the image is black, blank, obscured, or shows no retail item, set product_detected=false and confidence=0. "
            "Otherwise set product_detected=true and extract the product name, brand, category "
            "(Instant Noodles, Coffee & Beverages, Canned Goods, Condiments, Dairy & Milk, Personal Care, Snacks, Household), "
            "net weight/volume as a number, unit (g, ml, kg, or l), retail price in PHP (0 if not visible and no hint), "
            "optional barcode digits if visible, confidence (0-1), and brief OCR notes."
        )
        if hint_text:
            prompt += f" User context hint: {hint_text}"

        payload = {
            "contents": [
                {
                    "parts": [
                        {"text": prompt},
                        {"inlineData": {"mimeType": mime_type or "image/jpeg", "data": b64}},
                    ]
                }
            ],
            "generationConfig": {
                "responseMimeType": "application/json",
                "responseSchema": GEMINI_SCHEMA,
                "temperature": 0.1,
            },
        }

        global _CACHED_MODEL
        candidates: list[str] = []
        for m in ([_CACHED_MODEL] if _CACHED_MODEL else []) + ([env_model] if env_model else []) + DEFAULT_FLASH_CANDIDATES:
            if m and m not in candidates:
                candidates.append(m)

        used_model = candidates[0]
        parsed: dict[str, Any] | None = None
        last_status = 0
        last_detail = ""

        try:
            async with httpx.AsyncClient(timeout=25.0) as client:
                for candidate in candidates:
                    url = f"https://generativelanguage.googleapis.com/v1beta/models/{candidate}:generateContent"
                    resp = await client.post(
                        url,
                        headers={"x-goog-api-key": api_key, "Content-Type": "application/json"},
                        json=payload,
                    )
                    if resp.status_code in (404, 429, 500, 502, 503, 504):
                        last_status = resp.status_code
                        last_detail = resp.text[:160]
                        continue
                    if resp.status_code >= 400:
                        last_status = resp.status_code
                        last_detail = resp.text[:160]
                        break
                    data = resp.json()
                    raw_text = data["candidates"][0]["content"]["parts"][0]["text"]
                    parsed = json.loads(raw_text)
                    used_model = candidate
                    _CACHED_MODEL = candidate
                    break

                if parsed is None and last_status == 404:
                    discovered = await _discover_flash_model(client, api_key)
                    if discovered:
                        resp = await client.post(
                            f"https://generativelanguage.googleapis.com/v1beta/models/{discovered}:generateContent",
                            headers={"x-goog-api-key": api_key, "Content-Type": "application/json"},
                            json=payload,
                        )
                        if resp.status_code < 400:
                            data = resp.json()
                            raw_text = data["candidates"][0]["content"]["parts"][0]["text"]
                            parsed = json.loads(raw_text)
                            used_model = discovered
                            _CACHED_MODEL = discovered
                        else:
                            last_status = resp.status_code
                            last_detail = resp.text[:160]
        except ValueError:
            raise
        except Exception as exc:
            raise ValueError(f"Vision OCR failed ({type(exc).__name__}). Try retaking a clear photo.") from exc

        if parsed is None:
            if last_status in (429, 500, 502, 503, 504) and hint_text.strip():
                hint_parsed = parse_spoken_or_text_entry(hint_text)
                if hint_parsed["price"] > 0:
                    hint_parsed["extractor"] = "hint_failover"
                    hint_parsed["notes"] = f"Gemini busy ({last_status}); processed using your text note."
                    return hint_parsed
            if last_status in (429, 503):
                raise ValueError(
                    f"Gemini servers are temporarily busy ({last_status}). Retry in a moment, add a note like 'rexona sachet 10', or use Voice / Tap."
                )
            raise ValueError(
                f"Gemini Vision API error ({last_status or 'unknown'}). "
                f"{last_detail or 'Check your GEMINI_API_KEY or model quota.'}"
            )

        if not parsed.get("product_detected") or float(parsed.get("confidence", 0)) < 0.3:
            raise ValueError("No retail product or price tag detected in the image. Frame the item clearly and try again.")

        price_val = round(float(parsed.get("price", 0)), 2)
        weight_val = float(parsed.get("net_weight", 0))
        if weight_val <= 0:
            raise ValueError("Could not read net weight/volume (g/mL) from the image. Try a closer shot or add a note.")
        if price_val <= 0:
            raise ValueError(
                f"Detected {parsed.get('product_name', 'product')} ({weight_val:g}{parsed.get('unit', 'g')}), "
                "but no price tag was visible. Include the price tag or type e.g. '10 pesos' in the note box."
            )

        w, u = _normalize_weight_unit(weight_val, str(parsed["unit"]))
        return {
            "product_name": parsed["product_name"].strip(),
            "brand": parsed.get("brand", "Generic").strip(),
            "category": parsed.get("category", "Pantry").strip(),
            "net_weight": w,
            "unit": u,
            "price": price_val,
            "barcode": parsed.get("barcode", "") or None,
            "confidence": round(float(parsed.get("confidence", 0.9)), 2),
            "extractor": f"gemini:{used_model}",
            "notes": parsed.get("notes", "Extracted via Gemini Multimodal Vision."),
        }

    return _heuristic_image_fallback(filename=filename, hint_text=hint_text)


def _heuristic_image_fallback(filename: str = "", hint_text: str = "") -> dict[str, Any]:
    """Deterministic fallback when running offline without GEMINI_API_KEY."""
    combined = f"{filename} {hint_text}".strip()
    if combined:
        parsed = parse_spoken_or_text_entry(combined)
        if parsed["price"] > 0:
            parsed["extractor"] = "offline_heuristic_ocr"
            parsed["notes"] = "Demo/Offline mode (set GEMINI_API_KEY in .env for live image OCR)."
            return parsed

    return {
        "product_name": "Lucky Me! Pancit Canton Chilimansi",
        "brand": "Lucky Me!",
        "category": "Instant Noodles",
        "net_weight": 60.0,
        "unit": "g",
        "price": 17.50,
        "barcode": "4807770270017",
        "confidence": 0.84,
        "extractor": "demo_ocr_simulator",
        "notes": "Demo OCR extraction (add GEMINI_API_KEY in .env to enable live camera Vision OCR).",
    }


def parse_spoken_or_text_entry(text: str) -> dict[str, Any]:
    """Extract product name, weight, unit, and PHP price from voice transcript or quick note."""
    raw = text.strip()
    lower = raw.lower()

    # Detect weight e.g. "60g", "60 grams", "200 ml", "1.5l", "1 kg"
    weight = 60.0
    unit = "g"
    w_match = re.search(r"(\d+(?:\.\d+)?)\s*(kg|grams?|g|ml|milliliters?|liters?|l)\b", lower)
    if w_match:
        val = float(w_match.group(1))
        u_raw = w_match.group(2)
        if u_raw.startswith("kg"):
            weight, unit = val * 1000.0, "g"
        elif u_raw.startswith("l") or u_raw.startswith("liter"):
            weight, unit = val * 1000.0, "ml"
        elif u_raw.startswith("m"):
            weight, unit = val, "ml"
        else:
            weight, unit = val, "g"

    # Detect price e.g. "₱17.50", "17.50 pesos", "php 18", or trailing number not used as weight
    price = 0.0
    p_match = re.search(r"(?:₱|php|p\s*)(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s*(?:pesos?|php)\b", lower)
    if p_match:
        price = float(p_match.group(1) or p_match.group(2))
    else:
        # Fallback: find numbers not immediately followed by weight unit
        cleaned_no_weight = re.sub(r"\d+(?:\.\d+)?\s*(?:kg|grams?|g|ml|milliliters?|liters?|l)\b", "", lower)
        nums = re.findall(r"\b\d+(?:\.\d+)?\b", cleaned_no_weight)
        if nums:
            price = float(nums[-1])

    # Strip weight & price tokens to isolate product name
    name_guess = re.sub(r"(?:₱|php)\s*\d+(?:\.\d+)?", "", raw, flags=re.IGNORECASE)
    name_guess = re.sub(r"\b\d+(?:\.\d+)?\s*(?:pesos?|php|kg|grams?|g|ml|milliliters?|liters?|l)\b", "", name_guess, flags=re.IGNORECASE)
    name_guess = re.sub(r"\b\d+(?:\.\d+)?\b", "", name_guess)
    name_guess = re.sub(r"\s+", " ", name_guess).strip(" ,.-")
    if not name_guess:
        name_guess = "Assorted Sari-Sari Item"

    category = _infer_category(name_guess)
    brand = name_guess.split()[0] if name_guess else "Local"

    return {
        "product_name": name_guess,
        "brand": brand,
        "category": category,
        "net_weight": round(weight, 2),
        "unit": unit,
        "price": round(price, 2),
        "barcode": None,
        "confidence": 0.88 if price > 0 else 0.6,
        "extractor": "nlp_voice_parser",
        "notes": "Parsed from voice/quick-tap input.",
    }


def _infer_category(name: str) -> str:
    n = name.lower()
    if any(k in n for k in ("canton", "noodle", "ramen", "bihon", "pancit")):
        return "Instant Noodles"
    if any(k in n for k in ("nescafe", "coffee", "kape", "milo", "tea")):
        return "Coffee & Beverages"
    if any(k in n for k in ("tuna", "sardines", "corned", "meat loaf", "century")):
        return "Canned Goods"
    if any(k in n for k in ("soy", "vinegar", "toyo", "suka", "patis", "datu", "silver swan")):
        return "Condiments"
    if any(k in n for k in ("milk", "bear brand", "alaska", "birch")):
        return "Dairy & Milk"
    return "Pantry"
