from datetime import date, timedelta

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app import accounts, catalog, consumption, purchases
from app.db import Base, get_db, make_engine

PASSWORD = "clave-de-prueba"
PAN = {"code": "", "name": "Pan", "values": {"kcal": "250"}, "allergens": []}


@pytest.fixture
def app():
    accounts.failures.clear()
    engine = make_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine)
    api = FastAPI()
    for module in (accounts, catalog, purchases, consumption):
        api.include_router(module.router)

    def db():
        with Session(engine) as session:
            yield session

    api.dependency_overrides[get_db] = db
    return api


def register(app, username, invite=""):
    client = TestClient(app)
    body = {"username": username, "password": PASSWORD, "consent": True, "invite_code": invite}
    res = client.post("/api/v1/auth/register", json=body)
    assert res.status_code == 201, res.text
    return client, res.json()


def buy(client, product_id, **extra):
    body = {"product_id": product_id, "quantity": 2, "bought_on": str(date.today()), **extra}
    return client.post("/api/v1/purchases", json=body)


def test_household_shares_and_strangers_do_not(app):
    ana, me = register(app, "ana")
    beto, _ = register(app, "beto", me["invite_code"])
    eva, _ = register(app, "eva")

    product = ana.put("/api/v1/products", json=PAN).json()
    purchase = buy(ana, product["id"], price_cop=5000).json()

    assert [p["buyer"] for p in beto.get("/api/v1/purchases").json()] == ["ana"]
    assert eva.get("/api/v1/purchases").json() == []
    assert eva.get("/api/v1/products").json() == []
    assert buy(eva, product["id"]).status_code == 404
    assert eva.delete(f"/api/v1/purchases/{purchase['id']}").status_code == 404
    assert eva.delete(f"/api/v1/products/{product['id']}").status_code == 404


def test_saving_again_replaces_and_bought_products_stay(app):
    ana, _ = register(app, "ana")
    first = ana.put("/api/v1/products", json=PAN).json()
    second = ana.put("/api/v1/products", json={**PAN, "name": "pan "}).json()
    assert first["id"] == second["id"]
    buy(ana, first["id"])
    assert ana.delete(f"/api/v1/products/{first['id']}").status_code == 409


def test_rejects_bad_input(app):
    ana, _ = register(app, "ana")
    product = ana.put("/api/v1/products", json=PAN).json()
    tomorrow_and_more = str(date.today() + timedelta(days=3))
    assert buy(ana, product["id"], quantity=0).status_code == 422
    assert buy(ana, product["id"], bought_on=tomorrow_and_more).status_code == 422
    assert ana.put("/api/v1/products", json={**PAN, "values": {"x": "1"}}).status_code == 422


def test_login_logout_and_lockout(app):
    ana, _ = register(app, "ana")
    ana.post("/api/v1/auth/logout")
    assert ana.get("/api/v1/me").status_code == 401

    good = {"username": "Ana", "password": PASSWORD}
    assert ana.post("/api/v1/auth/login", json=good).status_code == 200
    bad = {"username": "ana", "password": "otra-clave-mala"}
    codes = [ana.post("/api/v1/auth/login", json=bad).status_code for _ in range(6)]
    assert codes == [401] * 5 + [429]


def test_consent_and_duplicates(app):
    register(app, "ana")
    client = TestClient(app)
    body = {"username": "ana", "password": PASSWORD, "consent": True}
    assert client.post("/api/v1/auth/register", json=body).status_code == 409
    body = {"username": "leo", "password": PASSWORD, "consent": False}
    assert client.post("/api/v1/auth/register", json=body).status_code == 422


def test_deleting_the_last_account_erases_the_household(app):
    ana, me = register(app, "ana")
    beto, _ = register(app, "beto", me["invite_code"])
    product = ana.put("/api/v1/products", json=PAN).json()
    buy(ana, product["id"])

    def erase(client, password=PASSWORD):
        return client.request("DELETE", "/api/v1/me", json={"password": password})

    assert erase(ana, "no-es-la-clave").status_code == 403
    assert erase(ana).status_code == 204
    assert [p["buyer"] for p in beto.get("/api/v1/purchases").json()] == [None]
    assert erase(beto).status_code == 204
    body = {"username": "leo", "password": PASSWORD, "consent": True}
    body["invite_code"] = me["invite_code"]
    assert TestClient(app).post("/api/v1/auth/register", json=body).status_code == 404


def test_profile_is_private_and_needs_consent(app):
    ana, me = register(app, "ana")
    beto, _ = register(app, "beto", me["invite_code"])
    profile = {"goal": "bajar", "allergies": ["maní"], "weight_kg": 60}

    assert ana.put("/api/v1/me/profile", json=profile).status_code == 422
    saved = ana.put("/api/v1/me/profile", json={**profile, "consent": True}).json()
    assert saved["profile"]["allergies"] == ["maní"]
    assert beto.get("/api/v1/me").json()["profile"] is None
    child = {**profile, "consent": True, "age": 12}
    assert ana.put("/api/v1/me/profile", json=child).status_code == 422
    assert ana.delete("/api/v1/me/profile").status_code == 204
    assert ana.get("/api/v1/me").json()["profile"] is None


def eat(client, purchase_id, amount, **extra):
    body = {"purchase_id": purchase_id, "amount": amount, "eaten_on": str(date.today()), **extra}
    return client.post("/api/v1/consumption", json=body)


def test_eating_empties_the_pantry_and_stays_private(app):
    ana, me = register(app, "ana")
    beto, _ = register(app, "beto", me["invite_code"])
    eva, _ = register(app, "eva")
    product = ana.put("/api/v1/products", json={**PAN, "grams": 500}).json()
    purchase = buy(ana, product["id"]).json()["id"]  # 2 paquetes

    def left():
        return [p["remaining"] for p in beto.get("/api/v1/pantry").json()]

    mine = eat(ana, purchase, 0.5).json()
    assert left() == [1.5]
    assert eat(eva, purchase, 1).status_code == 404
    assert eat(ana, purchase, 3).status_code == 422
    # Sin cantidad: todo lo que quedaba.
    assert eat(beto, purchase, None, wasted=True).json()["packages"] == 1.5
    assert left() == []
    assert eat(beto, purchase, 1).status_code == 409

    # Lo comido es de cada quien; lo botado es del hogar.
    assert [e["wasted"] for e in ana.get("/api/v1/consumption").json()] == [True, False]
    assert [e["wasted"] for e in beto.get("/api/v1/consumption").json()] == [True]
    assert beto.delete(f"/api/v1/consumption/{mine['id']}").status_code == 404
    assert ana.delete(f"/api/v1/consumption/{mine['id']}").status_code == 204
    assert left() == [0.5]
    assert ana.delete(f"/api/v1/purchases/{purchase}").status_code == 204
    assert beto.get("/api/v1/consumption").json() == []
