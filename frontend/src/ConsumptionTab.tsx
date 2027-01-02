import { useState } from "react";
import type { Consumption, NewConsumption, PantryItem, Product } from "./api.ts";
import { TRACKED, type Tracked, weeklyIntake } from "./intake.ts";
import { parseGrams } from "./off.ts";
import { type Profile, targets } from "./profile.ts";
import { LABELS } from "./score.ts";
import { isoDate } from "./weeks.ts";

const day = (date: string) =>
  new Date(`${date}T00:00`).toLocaleDateString("es-CO", { day: "numeric", month: "short" });

const amount = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 2 });
const UNIT: Record<Tracked, string> = { kcal: "kcal", proteina: "g", azucar: "g", sodio: "mg" };

const EATEN: [string, number | null][] = [
  ["Comí ¼", 0.25],
  ["Comí ½", 0.5],
  ["Comí 1", 1],
  ["Me comí el resto", null],
];

type Props = {
  profile: Profile | null;
  pantry: PantryItem[];
  entries: Consumption[];
  onAdd: (data: NewConsumption) => Promise<void>;
  onUndo: (id: number) => Promise<void>;
  onGrams: (product: Product, grams: number) => Promise<void>;
};

function GramsForm({ name, onSave }: { name: string; onSave: (grams: number) => void }) {
  const [text, setText] = useState("");
  const grams = parseGrams(text);
  return (
    <div className="row">
      <input
        type="number"
        aria-label={`Peso del paquete de ${name} en gramos o ml`}
        placeholder="Peso del paquete (g o ml)"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <button type="button" disabled={grams === null} onClick={() => grams && onSave(grams)}>
        Guardar
      </button>
    </div>
  );
}

export function ConsumptionTab({ profile, pantry, entries, onAdd, onUndo, onGrams }: Props) {
  const [busy, setBusy] = useState(false);
  const daily = profile && targets(profile);

  // Un doble toque no debe anotar dos veces.
  async function add(purchase_id: number, value: number | null, wasted = false) {
    setBusy(true);
    await onAdd({ purchase_id, amount: value, wasted, eaten_on: isoDate(new Date()) });
    setBusy(false);
  }

  return (
    <>
      <section className="card">
        <h2>Lo que hay en casa</h2>
        {pantry.length === 0 && <p className="hint">Nada. Las compras nuevas aparecen aquí.</p>}
        <ul className="list">
          {pantry.map((item) => (
            <li key={item.id} className="pantry">
              <span>
                <strong>{item.product.name}</strong>
                <small>
                  Quedan {amount.format(item.remaining)} de {item.quantity} · comprado{" "}
                  {day(item.bought_on)}
                </small>
              </span>
              {!item.product.grams && (
                <GramsForm name={item.product.name} onSave={(g) => onGrams(item.product, g)} />
              )}
              <div className="actions">
                {EATEN.map(([text, value]) => (
                  <button
                    key={text}
                    type="button"
                    disabled={busy || (value !== null && value > item.remaining)}
                    onClick={() => add(item.id, value)}
                  >
                    {text}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (window.confirm(`¿Botar lo que queda de "${item.product.name}"?`))
                      add(item.id, null, true);
                  }}
                >
                  🗑️ Lo boté
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {weeklyIntake(entries).map((week) => (
        <section key={week.monday} className="card">
          <h2>Semana del {day(week.monday)}</h2>
          {week.days > 0 && (
            <>
              <p className="hint">
                Lo tuyo, promedio de {week.days} {week.days === 1 ? "día anotado" : "días anotados"}
                .
              </p>
              {TRACKED.map((key) => (
                <div key={key}>
                  {LABELS[key]}: <strong>{week.perDay[key]}</strong>
                  {daily && ` de ${daily[key]}`} {UNIT[key]}
                  {week.incomplete.includes(key) && " (faltan datos: es más)"}
                  {daily && key !== "proteina" && week.perDay[key] > daily[key] && (
                    <span className="warning"> ⚠️ por encima</span>
                  )}
                  {daily && (
                    <progress aria-label={LABELS[key]} max={daily[key]} value={week.perDay[key]} />
                  )}
                </div>
              ))}
              {!daily && (
                <p className="hint">Calcula tus metas en “Cuenta” para compararte con ellas.</p>
              )}
            </>
          )}
          {week.wasted > 0 && (
            <p className="warning">
              🗑️ Se botó en casa: {amount.format(week.wasted)} paquetes
              {week.wastedCop > 0 && ` (cerca de $${week.wastedCop.toLocaleString("es-CO")})`}
            </p>
          )}
        </section>
      ))}

      {entries.length > 0 && (
        <details className="card">
          <summary>Corregir lo anotado</summary>
          <ul className="list">
            {entries.slice(0, 20).map((e) => (
              <li key={e.id}>
                <span>
                  <strong>{e.purchase.product.name}</strong>
                  <small>
                    {e.wasted ? "Botado" : "Comido"}: {amount.format(e.packages)} ·{" "}
                    {day(e.eaten_on)}
                  </small>
                </span>
                <button
                  type="button"
                  aria-label={`Deshacer ${e.purchase.product.name}`}
                  onClick={() => onUndo(e.id)}
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
