from datetime import date, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import AfterValidator, BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.accounts import current_user
from app.catalog import ProductOut
from app.db import get_db
from app.models import Product, Purchase, User

# shortcut: la historia se limita a las últimas semanas; paginar si hace falta más.
WEEKS = 12

router = APIRouter(prefix="/api/v1/purchases")


def not_in_the_future(value: date) -> date:
    # Un día de margen por la diferencia horaria entre el celular y el servidor.
    if value > date.today() + timedelta(days=1):
        raise ValueError("date in the future")
    return value


PastDate = Annotated[date, AfterValidator(not_in_the_future)]


class PurchaseIn(BaseModel):
    product_id: int
    quantity: int = Field(ge=1, le=100)
    price_cop: int | None = Field(None, ge=0, le=100_000_000)
    bought_on: PastDate


class PurchaseOut(BaseModel):
    id: int
    quantity: int
    price_cop: int | None
    bought_on: date
    buyer: str | None
    product: ProductOut


def out(p: Purchase) -> PurchaseOut:
    return PurchaseOut(
        id=p.id,
        quantity=p.quantity,
        price_cop=p.price_cop,
        bought_on=p.bought_on,
        buyer=p.user.username if p.user else None,
        product=ProductOut.model_validate(p.product),
    )


@router.get("")
def history(user: User = Depends(current_user), db: Session = Depends(get_db)) -> list[PurchaseOut]:
    rows = db.scalars(
        select(Purchase)
        .options(joinedload(Purchase.product), joinedload(Purchase.user))
        .where(
            Purchase.household_id == user.household_id,
            Purchase.bought_on >= date.today() - timedelta(weeks=WEEKS),
        )
        .order_by(Purchase.bought_on.desc(), Purchase.id.desc())
    )
    return [out(p) for p in rows]


@router.post("", status_code=201)
def add(
    data: PurchaseIn, user: User = Depends(current_user), db: Session = Depends(get_db)
) -> PurchaseOut:
    product = db.get(Product, data.product_id)
    if product is None or product.household_id != user.household_id:
        raise HTTPException(404, "unknown product")
    purchase = Purchase(household_id=user.household_id, user=user, **data.model_dump())
    db.add(purchase)
    db.commit()
    return out(purchase)


@router.delete("/{purchase_id}", status_code=204)
def remove(
    purchase_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)
) -> None:
    purchase = db.get(Purchase, purchase_id)
    if purchase is None or purchase.household_id != user.household_id:
        raise HTTPException(404, "not found")
    db.delete(purchase)
    db.commit()
