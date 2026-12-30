import hashlib
import hmac
import os
import secrets
import time
from datetime import UTC, datetime, timedelta
from typing import Literal

from fastapi import APIRouter, Cookie, Depends, HTTPException, Response
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Household, LoginSession, Purchase, User

COOKIE = "session"
DAYS = 30
MAX_FAILURES = 5
WINDOW = 15 * 60

router = APIRouter(prefix="/api/v1")

# shortcut: intentos fallidos en memoria de un solo proceso; con varios, guardarlos en la base.
failures: dict[str, list[float]] = {}


class Credentials(BaseModel):
    username: str = Field(min_length=3, max_length=30, pattern=r"^[A-Za-z0-9_.-]+$")
    password: str = Field(min_length=8, max_length=128)


class Registration(Credentials):
    consent: bool
    invite_code: str = Field("", max_length=32)


class Password(BaseModel):
    password: str = Field(max_length=128)


Allergen = Literal[
    "gluten",
    "leche",
    "huevo",
    "frutos secos",
    "maní",
    "soya",
    "pescado",
    "crustáceos",
    "ajonjolí",
]


class Profile(BaseModel):
    goal: Literal["musculo", "bajar", "subir"] = "musculo"
    allergies: list[Allergen] = Field([], max_length=9)
    weight_kg: float | None = Field(None, ge=30, le=300)
    height_cm: float | None = Field(None, ge=120, le=230)
    # Las metas diarias son para adultos.
    age: int | None = Field(None, ge=18, le=100)
    sex: Literal["f", "m"] | None = None
    activity: Literal["baja", "media", "alta"] | None = None


class ProfileIn(Profile):
    # Autorización expresa: son datos sensibles (Ley 1581 de 2012).
    consent: Literal[True]


class Me(BaseModel):
    username: str
    invite_code: str
    members: list[str]
    profile: Profile | None


def scrypt(password: str, salt: bytes) -> bytes:
    return hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1)


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    return f"{salt.hex()}:{scrypt(password, salt).hex()}"


def password_matches(password: str, stored: str) -> bool:
    salt, digest = stored.split(":")
    return hmac.compare_digest(scrypt(password, bytes.fromhex(salt)), bytes.fromhex(digest))


def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def start_session(db: Session, response: Response, user: User) -> None:
    token = secrets.token_urlsafe(32)
    expires = datetime.now(UTC) + timedelta(days=DAYS)
    db.execute(delete(LoginSession).where(LoginSession.expires_at < datetime.now(UTC)))
    db.add(LoginSession(token_hash=token_hash(token), user_id=user.id, expires_at=expires))
    db.commit()
    response.set_cookie(
        COOKIE,
        token,
        max_age=DAYS * 86400,
        httponly=True,
        samesite="lax",
        # En la red local se usa http; ponlo en true al publicar con HTTPS.
        secure=os.getenv("COOKIE_SECURE") == "true",
    )


def current_user(db: Session = Depends(get_db), token: str = Cookie("", alias=COOKIE)) -> User:
    user = db.scalar(
        select(User)
        .join(LoginSession, LoginSession.user_id == User.id)
        .where(
            LoginSession.token_hash == token_hash(token),
            LoginSession.expires_at > datetime.now(UTC),
        )
    )
    if user is None:
        raise HTTPException(401, "not logged in")
    return user


def me_of(user: User) -> Me:
    return Me(
        username=user.username,
        invite_code=user.household.invite_code,
        members=sorted(u.username for u in user.household.users),
        profile=user.profile,
    )


@router.post("/auth/register", status_code=201)
def register(data: Registration, response: Response, db: Session = Depends(get_db)) -> Me:
    if not data.consent:
        raise HTTPException(422, "consent is required")
    if data.invite_code:
        household = db.scalar(
            select(Household).where(Household.invite_code == data.invite_code.strip())
        )
        if household is None:
            raise HTTPException(404, "unknown invite code")
    else:
        household = Household(invite_code=secrets.token_urlsafe(9))
    user = User(
        household=household,
        username=data.username.lower(),
        password_hash=hash_password(data.password),
        consent_at=datetime.now(UTC),
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError as error:
        raise HTTPException(409, "username taken") from error
    start_session(db, response, user)
    return me_of(user)


@router.post("/auth/login")
def login(data: Credentials, response: Response, db: Session = Depends(get_db)) -> Me:
    name = data.username.lower()
    now = time.monotonic()
    recent = [t for t in failures.get(name, []) if now - t < WINDOW]
    if len(recent) >= MAX_FAILURES:
        raise HTTPException(429, "too many attempts")
    user = db.scalar(select(User).where(User.username == name))
    if user is None or not password_matches(data.password, user.password_hash):
        failures[name] = [*recent, now]
        raise HTTPException(401, "wrong username or password")
    failures.pop(name, None)
    start_session(db, response, user)
    return me_of(user)


@router.post("/auth/logout", status_code=204)
def logout(
    response: Response, db: Session = Depends(get_db), token: str = Cookie("", alias=COOKIE)
) -> None:
    db.execute(delete(LoginSession).where(LoginSession.token_hash == token_hash(token)))
    db.commit()
    response.delete_cookie(COOKIE)


@router.get("/me")
def me(user: User = Depends(current_user)) -> Me:
    return me_of(user)


@router.put("/me/profile")
def save_profile(
    data: ProfileIn, user: User = Depends(current_user), db: Session = Depends(get_db)
) -> Me:
    consent = datetime.now(UTC).isoformat()
    user.profile = {**data.model_dump(exclude={"consent"}), "consent_at": consent}
    db.commit()
    return me_of(user)


@router.delete("/me/profile", status_code=204)
def delete_profile(user: User = Depends(current_user), db: Session = Depends(get_db)) -> None:
    user.profile = None
    db.commit()


@router.delete("/me", status_code=204)
def delete_account(
    data: Password,
    response: Response,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
) -> None:
    if not password_matches(data.password, user.password_hash):
        raise HTTPException(403, "wrong password")
    household = user.household
    last = len(household.users) == 1
    db.delete(user)
    db.flush()
    if last:
        # Las compras primero: no dejan borrar sus productos.
        db.execute(delete(Purchase).where(Purchase.household_id == household.id))
        db.execute(delete(Household).where(Household.id == household.id))
    db.commit()
    response.delete_cookie(COOKIE)
