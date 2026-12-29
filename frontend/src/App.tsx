import { useEffect, useState } from "react";
import { labelReadingEnabled } from "./label.ts";
import { ProductCard } from "./ProductCard.tsx";
import { type Draft, emptyDraft, loadSaved, remove, storeSaved, upsert } from "./products.ts";
import { type Goal, type Key, LABELS, type Nutrients, parseLabel, rank, seals } from "./score.ts";

const GOALS: Record<Goal, string> = {
  musculo: "Ganar músculo",
  bajar: "Bajar de peso",
  subir: "Subir de peso",
};

function toNutrients(draft: Draft): Nutrients {
  const out: Nutrients = {};
  for (const [key, text] of Object.entries(draft.values) as [Key, string][]) {
    const value = parseLabel(key, text);
    if (value !== undefined) out[key] = value;
  }
  return out;
}

const list = (keys: Key[]) => keys.map((k) => LABELS[k]).join(", ");

function Result({ goal, drafts }: { goal: Goal; drafts: Draft[] }) {
  const filled = drafts
    .map((d, i) => ({ name: d.name || `Producto ${i + 1}`, draft: d }))
    .filter((p) => Object.values(p.draft.values).some(Boolean));
  if (filled.length < 2) return <p className="hint">Agrega al menos 2 productos para comparar.</p>;

  let ranking: ReturnType<typeof rank>;
  try {
    ranking = rank(
      goal,
      filled.map((p) => toNutrients(p.draft)),
    );
  } catch (error) {
    return <p className="warning">{(error as Error).message}. Complétalos en cada producto.</p>;
  }
  const { order, pros, cons, tie, ignored } = ranking;
  return (
    <section className="result" aria-live="polite">
      <h2>{tie ? "Están muy parejos" : `Te conviene: ${filled[order[0]].name}`}</h2>
      {!tie && pros.length > 0 && <p>✅ Mejor en: {list(pros)}.</p>}
      {!tie && cons.length > 0 && <p>➖ Peor en: {list(cons)}.</p>}
      <ol>
        {order.map((i) => {
          const found = seals(toNutrients(filled[i].draft));
          return (
            <li key={i}>
              {filled[i].name}
              {found.map((s) => (
                <span key={s} className="seal">
                  Exceso en {s}
                </span>
              ))}
            </li>
          );
        })}
      </ol>
      <p className="hint">Sellos estimados con los datos; manda el que trae el empaque.</p>
      {ignored.length > 0 && <p>No se comparó (faltan datos): {list(ignored)}.</p>}
    </section>
  );
}

export function App() {
  const [goal, setGoal] = useState<Goal>("musculo");
  const [drafts, setDrafts] = useState([emptyDraft(), emptyDraft()]);

  const [saved, setSaved] = useState(loadSaved);
  const [labelReading, setLabelReading] = useState(false);

  useEffect(() => {
    labelReadingEnabled().then(setLabelReading);
  }, []);

  function update(list: Draft[]) {
    const ok = storeSaved(list);
    if (ok) setSaved(list);
    return ok;
  }

  return (
    <main>
      <header>
        <h1>¿Cuál me conviene?</h1>
        <p>Compara 2 o 3 productos según tu meta.</p>
      </header>
      <fieldset className="goals">
        <legend>Mi meta</legend>
        {Object.entries(GOALS).map(([value, text]) => (
          <label key={value}>
            <input
              type="radio"
              name="meta"
              className="hidden"
              checked={goal === value}
              onChange={() => setGoal(value as Goal)}
            />
            {text}
          </label>
        ))}
      </fieldset>
      {drafts.map((draft, index) => (
        <ProductCard
          // biome-ignore lint/suspicious/noArrayIndexKey: las tarjetas solo se agregan al final.
          key={index}
          index={index}
          draft={draft}
          saved={saved}
          labelReading={labelReading}
          onSave={(p) => update(upsert(saved, p))}
          onRemove={(p) => update(remove(saved, p))}
          onChange={(patch) =>
            setDrafts((all) => all.map((d, i) => (i === index ? { ...d, ...patch } : d)))
          }
        />
      ))}
      {drafts.length < 3 && (
        <button
          type="button"
          className="add"
          onClick={() => setDrafts((all) => [...all, emptyDraft()])}
        >
          + Agregar otro producto
        </button>
      )}
      <Result goal={goal} drafts={drafts} />
      <footer>
        Orientación general, no es consejo médico. Si tienes alergias o una condición de salud, lee
        siempre la etiqueta: la base puede estar incompleta. Datos de{" "}
        <a href="https://co.openfoodfacts.org">Open Food Facts</a> (licencia ODbL).
      </footer>
    </main>
  );
}
