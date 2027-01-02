from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, StringConstraints
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.accounts import current_user
from app.db import get_db
from app.models import Product, Purchase, User

router = APIRouter(prefix="/api/v1/products")

Nutrient = Literal["kcal", "proteina", "azucar", "azucarAnadido", "grasaSat", "fibra", "sodio"]
Short = Annotated[str, StringConstraints(max_length=40)]
Category = Literal["", "pan", "lacteo", "cereal", "bebida", "snack", "carne", "otro"]


class ProductIn(BaseModel):
    code: str = Field("", pattern=r"^\d{0,14}$")
    name: str = Field(min_length=1, max_length=200)
    values: dict[Nutrient, Annotated[str, StringConstraints(max_length=10)]]
    allergens: list[Short] = Field([], max_length=30)
    category: Category = ""
    grams: int | None = Field(None, ge=1, le=20000)


class ProductOut(ProductIn):
    model_config = ConfigDict(from_attributes=True)
    id: int


@router.get("")
def list_products(
    user: User = Depends(current_user), db: Session = Depends(get_db)
) -> list[ProductOut]:
    rows = db.scalars(
        select(Product).where(Product.household_id == user.household_id).order_by(Product.name)
    )
    return [ProductOut.model_validate(p) for p in rows]


@router.put("")
def save_product(
    data: ProductIn, user: User = Depends(current_user), db: Session = Depends(get_db)
) -> ProductOut:
    """Crea o reemplaza: mismo código de barras o, sin código, mismo nombre."""
    same = (
        Product.code == data.code
        if data.code
        else (Product.code == "") & (func.lower(Product.name) == data.name.strip().lower())
    )
    product = db.scalar(select(Product).where(Product.household_id == user.household_id, same))
    if product is None:
        product = Product(household_id=user.household_id)
        db.add(product)
    for field, value in data.model_dump().items():
        setattr(product, field, value)
    product.name = data.name.strip()
    db.commit()
    return ProductOut.model_validate(product)


@router.delete("/{product_id}", status_code=204)
def delete_product(
    product_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)
) -> None:
    product = db.get(Product, product_id)
    if product is None or product.household_id != user.household_id:
        raise HTTPException(404, "not found")
    if db.scalar(select(Purchase.id).where(Purchase.product_id == product.id).limit(1)):
        raise HTTPException(409, "product has purchases")
    db.delete(product)
    db.commit()
