"""ShelfMon backend: product catalog, price tag scans, accounts and reviews."""

from __future__ import annotations

import json
import os
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated, Any, Literal

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field

import database
from account_routes import optional_user, router
from services.accounts import AccountError
from services.catalog import suggest
from services.helper import answer
from services.products import all_products
from services.scans import check_scan, save_scan
from services.tag_reader import read_tag

ML_ARTIFACTS = Path(__file__).resolve().parent / "ml" / "artifacts"


@asynccontextmanager
async def lifespan(_: FastAPI):
    if os.getenv("RENDER") and not database.DATABASE_URL:
        print("WARNING: DATABASE_URL isn't set, so accounts and scans will be erased when Render restarts.", flush=True)
    database.init_db()
    yield


app = FastAPI(
    title="ShelfMon API",
    description="Checks grocery prices against the DTI suggested retail price.",
    version="1.0.0",
    lifespan=lifespan,
)

origins = os.getenv("CORS_ORIGINS", "*").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in origins] if origins != ["*"] else ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router)


@app.exception_handler(AccountError)
def account_error(_: Request, error: AccountError) -> JSONResponse:
    return JSONResponse({"detail": error.message}, error.status)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok", "database": "online" if database.DATABASE_URL else "local file"}


@app.get("/api/catalog")
def catalog() -> list[dict[str, Any]]:
    """DTI, SM Markets and admin-added products, with their price check, pack changes and SRP history."""
    return all_products()


@app.get("/api/catalog/suggest")
def catalog_suggest(q: str = "") -> list[str]:
    """Ids of the closest products when a search finds nothing, for example after a typo."""
    return suggest(q[:100], all_products())


class TagWord(BaseModel):
    text: str = Field(max_length=100)
    height: float = Field(ge=0)


class TagLine(BaseModel):
    text: str = Field(max_length=300)
    words: list[TagWord] = Field(max_length=60)


class TagText(BaseModel):
    lines: list[TagLine] = Field(max_length=100)


class Scan(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    product_id: str | None = Field(None, max_length=20)
    product_name: str = Field(min_length=2, max_length=120)
    size: str = Field("", max_length=20)
    pieces: int = Field(1, ge=1, le=500)
    price: float = Field(gt=0, le=100_000)
    store: str = Field(min_length=2, max_length=80)
    seen: Literal["shelf", "online"]
    source: Literal["camera", "gallery", "typed"]
    confirmed: bool = False  # the shopper checked a price we thought was a mistake


@app.post("/api/scans/read")
def read_price_tag(tag: TagText) -> dict[str, Any]:
    """Find the price, size and likely products in the text of a price tag."""
    return read_tag(tag.model_dump()["lines"], all_products())


@app.post("/api/scans")
def add_scan(scan: Scan, user: Annotated[dict[str, Any] | None, Depends(optional_user)]) -> dict[str, Any]:
    """Judge a scanned price and save it for review. Guests can scan too."""
    product = None
    if scan.product_id:
        product = next((p for p in all_products() if p["id"] == scan.product_id), None)
        if product is None:
            raise HTTPException(404, "We don't have that product.")
    data = scan.model_dump()
    result = check_scan(data, product)
    saved = result["flag"] != "unlikely" or scan.confirmed
    if saved:
        save_scan(data, result, user["id"] if user else None)
    return result | {"saved": saved}


class HelperQuestion(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    text: str = Field(min_length=1, max_length=200)


@app.post("/api/helper")
def ask_helper(question: HelperQuestion) -> dict[str, Any]:
    """Answer a shopper's question from our own data. Questions aren't saved."""
    return answer(question.text)


@app.get("/api/ml/training-report")
def ml_training_report() -> dict[str, Any]:
    """Latest progress and results from ml/train_model.py and the SRP-increase experiment."""

    def read(name: str) -> dict[str, Any] | None:
        path = ML_ARTIFACTS / name
        return json.loads(path.read_text(encoding="utf-8")) if path.exists() else None

    return {
        "training": read("training_report.json"),
        "sm_test": read("sm_test.json"),
        "experiment": read("srp_increase_experiment.json"),
    }
