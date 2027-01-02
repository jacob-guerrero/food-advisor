from datetime import date, timedelta

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, joinedload

from app.accounts import current_user
from app.db import get_db
from app.models import Consumption, Purchase, User
from app.purchases import WEEKS, PastDate, PurchaseOut
from app.purchases import out as purchase_out

router = APIRouter(prefix="/api/v1")


class ConsumptionIn(BaseModel):
    purchase_id: int
    # Paquetes. None: todo lo que quedaba.
    amount: float | None = Field(None, ge=0.25, le=1)
    wasted: bool = False
    eaten_on: PastDate


class ConsumptionOut(BaseModel):
    id: int
    packages: float
    wasted: bool
    eaten_on: date
    purchase: PurchaseOut


class PantryItem(PurchaseOut):
    remaining: float


def out(c: Consumption) -> ConsumptionOut:
    return ConsumptionOut(
        id=c.id,
        packages=c.packages,
        wasted=c.wasted,
        eaten_on=c.eaten_on,
        purchase=purchase_out(c.purchase),
    )


def used_up():
    return (
        select(func.coalesce(func.sum(Consumption.packages), 0))
        .where(Consumption.purchase_id == Purchase.id)
        .correlate(Purchase)
        .scalar_subquery()
    )


@router.get("/pantry")
def pantry(user: User = Depends(current_user), db: Session = Depends(get_db)) -> list[PantryItem]:
    remaining = Purchase.quantity - used_up()
    rows = db.execute(
        select(Purchase, remaining)
        .options(joinedload(Purchase.product), joinedload(Purchase.user))
        .where(Purchase.household_id == user.household_id, remaining > 0)
        .order_by(Purchase.bought_on, Purchase.id)
    )
    return [PantryItem(**purchase_out(p).model_dump(), remaining=left) for p, left in rows]


@router.get("/consumption")
def history(
    user: User = Depends(current_user), db: Session = Depends(get_db)
) -> list[ConsumptionOut]:
    """Lo que comió la persona y lo que botó el hogar."""
    rows = db.scalars(
        select(Consumption)
        .options(joinedload(Consumption.purchase).joinedload(Purchase.product))
        .where(
            Consumption.household_id == user.household_id,
            or_(Consumption.user_id == user.id, Consumption.wasted),
            Consumption.eaten_on >= date.today() - timedelta(weeks=WEEKS),
        )
        .order_by(Consumption.eaten_on.desc(), Consumption.id.desc())
    )
    return [out(c) for c in rows]


@router.post("/consumption", status_code=201)
def add(
    data: ConsumptionIn, user: User = Depends(current_user), db: Session = Depends(get_db)
) -> ConsumptionOut:
    # Bloquea la compra para que dos personas no gasten lo mismo a la vez.
    purchase = db.scalar(select(Purchase).where(Purchase.id == data.purchase_id).with_for_update())
    if purchase is None or purchase.household_id != user.household_id:
        raise HTTPException(404, "unknown purchase")
    spent = db.scalar(
        select(func.coalesce(func.sum(Consumption.packages), 0)).where(
            Consumption.purchase_id == purchase.id
        )
    )
    left = purchase.quantity - spent
    if left <= 0:
        raise HTTPException(409, "nothing left")
    entry = Consumption(
        household_id=user.household_id,
        user_id=user.id,
        purchase=purchase,
        packages=min(data.amount or left, left),
        wasted=data.wasted,
        eaten_on=data.eaten_on,
    )
    db.add(entry)
    db.commit()
    return out(entry)


@router.delete("/consumption/{entry_id}", status_code=204)
def undo(entry_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)) -> None:
    entry = db.get(Consumption, entry_id)
    mine = entry is not None and entry.household_id == user.household_id
    if not mine or not (entry.user_id == user.id or entry.wasted):
        raise HTTPException(404, "not found")
    db.delete(entry)
    db.commit()
