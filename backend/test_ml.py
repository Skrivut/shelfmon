"""End-to-end verification tests for ShelfMon FastAPI handlers & scikit-learn ML pipeline."""

import asyncio
import tempfile
from pathlib import Path

import database
import main


def run_tests() -> None:
    with tempfile.TemporaryDirectory() as tmpdir:
        database.DB_PATH = Path(tmpdir) / "test_shelfmon.db"
        database.init_db()

        # 1. Health check
        h_json = main.health()
        assert h_json["status"] == "ok"
        assert h_json["counts"]["products"] == 6
        print("[PASS] /api/health:", h_json["gemini_mode"], h_json["counts"])

        # 2. TF-IDF SKU match + Shrinkflation Mutant spawn
        s1 = main.scan_manual(
            main.ManualScanRequest(
                product_name="LM Pancit Canton Chili",
                price=17.50,
                net_weight=60,
                unit="g",
                store_name="Aling Nena Sari-Sari",
                store_tier="sari_sari",
            )
        )
        assert s1["status"] == "verified"
        assert "Lucky Me!" in s1["sku_match"]["canonical_name"]
        assert s1["ml_analysis"]["shrinkflation"]["is_shrinkflation"] is True
        assert s1["creature"]["is_mutant"] == 1
        print(
            "[PASS] TF-IDF + Shrinkflation:",
            s1["sku_match"]["canonical_name"],
            f"sim={s1['sku_match']['similarity']}",
            f"spawned={s1['creature']['name']} ({s1['creature']['rarity']})",
        )

        # 3. Isolation Forest + Z-score spam rejection
        s2 = main.scan_manual(
            main.ManualScanRequest(
                product_name="Lucky Me Pancit Canton Chilimansi",
                price=999.00,
                net_weight=60,
                unit="g",
                store_name="Troll Store",
                store_tier="sari_sari",
            )
        )
        assert s2["status"] == "rejected_spam"
        assert s2["ml_analysis"]["anomaly"]["is_rejected_spam"] is True
        assert s2["creature"] is None
        print(
            "[PASS] Spam Guard:",
            s2["status"],
            f"Z={s2['ml_analysis']['anomaly']['z_score']}",
        )

        # 4. Products + Linear Regression Analytics
        prods = main.list_products()
        assert len(prods) >= 6
        pid = prods[0]["id"]
        ana = main.product_analytics(pid)
        assert "forecast" in ana
        print(
            "[PASS] Analytics & LinearRegression:",
            prods[0]["canonical_name"],
            ana["forecast"]["trend_direction"],
            f"30d=P{ana['forecast']['predicted_30d_unit_price']}/{prods[0]['unit']}",
        )

        # 5. Voice / NLP parser + Offline Vision OCR fallback
        s3 = main.scan_manual(
            main.ManualScanRequest(
                transcript_or_note="Nescafe Creamy White 52g 27 pesos",
                store_name="7-Eleven Night Shift",
                store_tier="convenience_store",
                source_mode="voice_input",
            )
        )
        assert s3["status"] == "verified"
        assert "Nescafe" in s3["sku_match"]["canonical_name"]
        print("[PASS] Voice NLP Parser:", s3["sku_match"]["canonical_name"], "anomaly=", s3["ml_analysis"]["anomaly"]["is_anomaly"])

        from services.vision_ocr import _heuristic_image_fallback
        ocr = _heuristic_image_fallback(
            filename="canton.jpg",
            hint_text="Lucky Me Pancit Canton 60g 18 pesos",
        )
        assert ocr["price"] == 18.0
        print("[PASS] Vision OCR Fallback:", ocr["product_name"], ocr["price"], ocr["extractor"])

        # 6. ShelfDex + ML Lab metrics
        dex = main.list_shelfdex()
        metrics = main.ml_metrics()
        assert len(dex) >= 5
        assert len(metrics["pipeline"]) == 3
        print(f"[PASS] ShelfDex={len(dex)} creatures, ML pipeline modules={len(metrics['pipeline'])}")


if __name__ == "__main__":
    run_tests()
