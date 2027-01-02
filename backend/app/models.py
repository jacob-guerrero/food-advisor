from datetime import date, datetime

from sqlalchemy import JSON, DateTime, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


class Household(Base):
    __tablename__ = "households"
    id: Mapped[int] = mapped_column(primary_key=True)
    invite_code: Mapped[str] = mapped_column(String(32), unique=True)
    users: Mapped[list["User"]] = relationship(back_populates="household")


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    household_id: Mapped[int] = mapped_column(ForeignKey("households.id", ondelete="CASCADE"))
    username: Mapped[str] = mapped_column(String(30), unique=True)
    password_hash: Mapped[str] = mapped_column(String(200))
    consent_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    # Meta, alergias y medidas. Datos sensibles: solo los ve la propia persona.
    profile: Mapped[dict | None] = mapped_column(JSON)
    household: Mapped[Household] = relationship(back_populates="users")


class LoginSession(Base):
    __tablename__ = "sessions"
    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class Product(Base):
    __tablename__ = "products"
    id: Mapped[int] = mapped_column(primary_key=True)
    household_id: Mapped[int] = mapped_column(
        ForeignKey("households.id", ondelete="CASCADE"), index=True
    )
    code: Mapped[str] = mapped_column(String(14))
    name: Mapped[str] = mapped_column(String(200))
    # Texto tal como se escribe en la etiqueta; el navegador lo interpreta.
    values: Mapped[dict] = mapped_column(JSON)
    allergens: Mapped[list] = mapped_column(JSON)
    category: Mapped[str] = mapped_column(String(20), server_default="")
    # Gramos o ml por paquete, para saber cuánto se comió.
    grams: Mapped[int | None]


class Purchase(Base):
    __tablename__ = "purchases"
    id: Mapped[int] = mapped_column(primary_key=True)
    household_id: Mapped[int] = mapped_column(
        ForeignKey("households.id", ondelete="CASCADE"), index=True
    )
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id", ondelete="RESTRICT"))
    quantity: Mapped[int]
    price_cop: Mapped[int | None]
    bought_on: Mapped[date]
    product: Mapped[Product] = relationship()
    user: Mapped[User | None] = relationship()


class Consumption(Base):
    __tablename__ = "consumptions"
    id: Mapped[int] = mapped_column(primary_key=True)
    household_id: Mapped[int] = mapped_column(
        ForeignKey("households.id", ondelete="CASCADE"), index=True
    )
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    purchase_id: Mapped[int] = mapped_column(
        ForeignKey("purchases.id", ondelete="CASCADE"), index=True
    )
    # En paquetes: 0.5 es medio paquete.
    packages: Mapped[float]
    wasted: Mapped[bool]
    eaten_on: Mapped[date]
    purchase: Mapped[Purchase] = relationship()
