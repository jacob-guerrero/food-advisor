import { useState } from "react";
import type { NewPurchase, Product, Purchase } from "./api.ts";
import { BuyForm } from "./BuyForm.tsx";
import { toNutrients } from "./products.ts";
import { type Goal, seals } from "./score.ts";
import { VerdictNote } from "./VerdictNote.tsx";
import { byWeek } from "./weeks.ts";

const pesos = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  maximumFractionDigits: 0,
});

const day = (date: string) =>
  new Date(`${date}T00:00`).toLocaleDateString("es-CO", { day: "numeric", month: "short" });

type Props = {
  goal: Goal;
  allergies: string[];
  products: Product[];
  purchases: Purchase[];
  onBuy: (product: Product, data: NewPurchase) => Promise<string>;
  onDelete: (purchase: Purchase) => void;
};

export function Purchases(props: Props) {
  const { products, purchases, goal, allergies, onBuy, onDelete } = props;
  const [chosen, setChosen] = useState(0);
  const product = products.find((p) => p.id === chosen);
  const weeks = byWeek(purchases.map((p) => ({ ...p, seals: seals(toNutrients(p.product)) })));

  return (
    <>
      <section className="card">
        <h2>Compré algo</h2>
        {products.length === 0 ? (
          <p className="hint">Primero guarda un producto desde Comparar.</p>
        ) : (
          <select
            aria-label="Producto comprado"
            value={chosen}
            onChange={(e) => setChosen(Number(e.target.value))}
          >
            <option value={0}>Elegir producto…</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        )}
        {product && <BuyForm key={product.id} onBuy={(data) => onBuy(product, data)} />}
      </section>
      {weeks.length === 0 && <p className="hint">Aún no hay compras registradas.</p>}
      {weeks.map((week) => (
        <section key={week.monday} className="card">
          <h2>Semana del {day(week.monday)}</h2>
          <p className="total">
            {pesos.format(week.total)}
            {week.unpriced > 0 && <small> · {week.unpriced} sin precio</small>}
          </p>
          {Object.entries(week.seals).length > 0 && (
            <p>
              {Object.entries(week.seals).map(([seal, units]) => (
                <span key={seal} className="seal">
                  {units} × exceso en {seal}
                </span>
              ))}
            </p>
          )}
          <ul className="list">
            {week.items.map((item) => (
              <li key={item.id}>
                <span>
                  <strong>
                    {item.quantity} × {item.product.name}
                  </strong>
                  <small>
                    {day(item.bought_on)}
                    {item.price_cop !== null && ` · ${pesos.format(item.price_cop)}`}
                    {item.buyer && ` · ${item.buyer}`}
                  </small>
                  <VerdictNote
                    short
                    product={toNutrients(item.product)}
                    draft={item.product}
                    goal={goal}
                    allergies={allergies}
                  />
                </span>
                <button
                  type="button"
                  aria-label={`Borrar la compra de ${item.product.name}`}
                  onClick={() => {
                    if (window.confirm(`¿Borrar la compra de "${item.product.name}"?`))
                      onDelete(item);
                  }}
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
