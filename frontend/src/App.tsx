import { useEffect, useState } from "react";
import { Account } from "./Account.tsx";
import {
  api,
  explain,
  health,
  type Me,
  type NewPurchase,
  type Product,
  type Purchase,
} from "./api.ts";
import { ProductCard } from "./ProductCard.tsx";
import { Purchases } from "./Purchases.tsx";
import {
  type Draft,
  emptyDraft,
  loadSaved,
  remove,
  storeSaved,
  toNutrients,
  upsert,
} from "./products.ts";
import { type Goal, type Key, LABELS, rank, seals } from "./score.ts";

const GOALS: Record<Goal, string> = {
  musculo: "Ganar músculo",
  bajar: "Bajar de peso",
  subir: "Subir de peso",
};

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

type Tab = "comparar" | "compras" | "cuenta";

const TABS: Record<Tab, string> = { comparar: "Comparar", compras: "Compras", cuenta: "Cuenta" };

export function App() {
  const [tab, setTab] = useState<Tab>("comparar");
  const [goal, setGoal] = useState<Goal>("musculo");
  const [drafts, setDrafts] = useState([emptyDraft(), emptyDraft()]);
  const [local, setLocal] = useState(loadSaved);
  const [server, setServer] = useState({ accounts: false, labelReading: false });
  const [me, setMe] = useState<Me | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [error, setError] = useState("");
  const saved = me ? products : local;

  useEffect(() => {
    health().then((found) => {
      setServer(found);
      // Sin sesión responde 401: es normal.
      if (found.accounts) api.me().then(setMe, () => {});
    });
  }, []);

  async function refresh() {
    const [p, b] = await Promise.all([api.products(), api.purchases()]);
    setProducts(p);
    setPurchases(b);
  }

  async function signedIn(user: Me | null) {
    setMe(user);
    setProducts([]);
    setPurchases([]);
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: solo cuando cambia la persona.
  useEffect(() => {
    if (!me) return;
    async function load() {
      // Lo que estaba guardado en el celular pasa a la cuenta.
      const pending = loadSaved();
      for (const product of pending) await api.saveProduct(product);
      if (pending.length > 0 && storeSaved([])) setLocal([]);
      await refresh();
    }
    setError("");
    load().catch((e) => setError(explain(e)));
  }, [me?.username]);

  async function save(product: Draft) {
    if (!me) {
      const list = upsert(local, product);
      if (!storeSaved(list)) return "No se pudo guardar.";
      setLocal(list);
      return "Guardado en este celular.";
    }
    try {
      await api.saveProduct(product);
      await refresh();
      return "Guardado en tu hogar.";
    } catch (e) {
      return explain(e, { 401: "Tu sesión venció. Entra de nuevo." });
    }
  }

  async function forget(product: Draft) {
    if (!me || product.id === undefined) {
      const list = remove(local, product);
      if (!storeSaved(list)) return "No se pudo borrar.";
      setLocal(list);
      return "Borrado de tus productos.";
    }
    try {
      await api.deleteProduct(product.id);
      await refresh();
      return "Borrado de tus productos.";
    } catch (e) {
      return explain(e, { 409: "Tiene compras registradas; no se puede borrar." });
    }
  }

  async function buy(product: Draft, data: NewPurchase) {
    try {
      // Guarda primero para que la compra apunte a los datos que se ven en pantalla.
      const { id } = await api.saveProduct(product);
      await api.addPurchase({ ...data, product_id: id });
      await refresh();
      return "Compra registrada.";
    } catch (e) {
      return explain(e, { 401: "Tu sesión venció. Entra de nuevo." });
    }
  }

  return (
    <main>
      {server.accounts && (
        <nav className="tabs">
          {Object.entries(TABS).map(([value, text]) => (
            <button
              key={value}
              type="button"
              aria-current={tab === value ? "page" : undefined}
              onClick={() => setTab(value as Tab)}
            >
              {text}
            </button>
          ))}
        </nav>
      )}
      {error && <p className="warning">{error}</p>}
      {tab === "cuenta" && <Account me={me} onChange={signedIn} />}
      {tab === "compras" &&
        (me ? (
          <Purchases
            products={products}
            purchases={purchases}
            onBuy={buy}
            onDelete={(p) =>
              api
                .deletePurchase(p.id)
                .then(refresh)
                .catch((e) => setError(explain(e)))
            }
          />
        ) : (
          <p className="hint">Entra en “Cuenta” para registrar tus compras.</p>
        ))}
      {tab === "comparar" && (
        <>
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
              labelReading={server.labelReading}
              onSave={save}
              onRemove={forget}
              onBuy={me ? buy : undefined}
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
        </>
      )}
      <footer>
        Orientación general, no es consejo médico. Si tienes alergias o una condición de salud, lee
        siempre la etiqueta: la base puede estar incompleta. Datos de{" "}
        <a href="https://co.openfoodfacts.org">Open Food Facts</a> (licencia ODbL).
      </footer>
    </main>
  );
}
