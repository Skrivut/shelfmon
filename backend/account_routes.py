"""API routes for accounts, reviewing scans and managing users."""

from __future__ import annotations

from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field

from services import accounts, products, reviews

router = APIRouter(prefix="/api")

Email = Annotated[str, Field(max_length=254, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")]


class LogIn(BaseModel):
    email: Email
    password: str = Field(min_length=1, max_length=128)


class SignUp(BaseModel):
    model_config = ConfigDict(extra="forbid")  # so nobody can slip in a role

    name: Annotated[str, Field(min_length=2, max_length=60)]
    email: Email
    password: str = Field(min_length=8, max_length=128)


class Review(BaseModel):
    decision: Literal["approve", "reject", "undo", "right", "wrong"]
    reason: Literal["price", "product", "store", "not_real"] | None = None


class Match(BaseModel):
    product_id: str = Field(min_length=1, max_length=20)


class NewProduct(BaseModel):
    name: str = Field(max_length=120)
    size: str = Field(max_length=20)
    category: str = Field(max_length=60)


class UserChange(BaseModel):
    role: Literal["customer", "owner", "admin"]
    store: str = Field("", max_length=80)
    active: bool = True


def _token(authorization: str | None) -> str:
    scheme, _, token = (authorization or "").partition(" ")
    return token.strip() if scheme.lower() == "bearer" else ""


def optional_user(authorization: Annotated[str | None, Header()] = None) -> dict[str, Any] | None:
    token = _token(authorization)
    return accounts.user_for(token) if token else None


def current_user(user: Annotated[dict[str, Any] | None, Depends(optional_user)]) -> dict[str, Any]:
    if user is None:
        raise HTTPException(401, "Please log in.")
    return user


def reviewer(user: Annotated[dict[str, Any], Depends(current_user)]) -> dict[str, Any]:
    if user["role"] not in ("owner", "admin"):
        raise HTTPException(403, "Only store owners and admins can do that.")
    return user


def admin_only(user: Annotated[dict[str, Any], Depends(current_user)]) -> dict[str, Any]:
    if user["role"] != "admin":
        raise HTTPException(403, "Only admins can do that.")
    return user


User = Annotated[dict[str, Any], Depends(current_user)]
Reviewer = Annotated[dict[str, Any], Depends(reviewer)]
Admin = Annotated[dict[str, Any], Depends(admin_only)]


@router.post("/auth/signup")
def sign_up(form: SignUp) -> dict[str, Any]:
    name = " ".join(form.name.split())
    if len(name) < 2:
        raise HTTPException(422, "Enter your name.")
    return accounts.sign_up(name, form.email, form.password)


@router.post("/auth/login")
def log_in(form: LogIn, request: Request) -> dict[str, Any]:
    return accounts.log_in(form.email, form.password, request.client.host if request.client else "")


@router.post("/auth/logout")
def log_out(authorization: Annotated[str | None, Header()] = None) -> dict[str, bool]:
    accounts.log_out(_token(authorization))
    return {"ok": True}


@router.get("/auth/me")
def me(user: User) -> dict[str, Any]:
    return accounts.public(user)


@router.get("/my/scans")
def my_scans(user: User) -> list[dict[str, Any]]:
    return reviews.scans_by(user["id"])


@router.get("/stores")
def stores() -> list[str]:
    return reviews.store_names()


@router.get("/catalog/{product_id}/shopper-prices")
def shopper_prices(product_id: str) -> list[dict[str, Any]]:
    return reviews.shopper_prices(product_id)


@router.get("/review/scans")
def scans_to_review(user: Reviewer, done: bool = False) -> dict[str, Any]:
    return reviews.scans_to_review(user, done)


@router.post("/review/scans/{scan_id}")
def review_scan(scan_id: int, review: Review, user: Reviewer) -> dict[str, Any]:
    return reviews.review_scan(user, scan_id, review.decision, review.reason)


@router.post("/review/scans/{scan_id}/match")
def match_scan(scan_id: int, match: Match, _: Admin) -> dict[str, Any]:
    return products.match_scan(scan_id, match.product_id)


@router.post("/review/scans/{scan_id}/add-product")
def add_product(scan_id: int, form: NewProduct, admin: Admin) -> dict[str, Any]:
    name, size = " ".join(form.name.split()), " ".join(form.size.split())
    if len(name) < 2 or not size:
        raise HTTPException(422, "Enter the product's name and size.")
    return products.add_product(admin, scan_id, name, size, form.category)


@router.get("/admin/users")
def users(_: Admin) -> list[dict[str, Any]]:
    return accounts.list_users()


@router.post("/admin/users/{user_id}")
def change_user(user_id: int, change: UserChange, admin: Admin) -> dict[str, bool]:
    accounts.change_user(admin, user_id, change.role, change.store, change.active)
    return {"ok": True}
