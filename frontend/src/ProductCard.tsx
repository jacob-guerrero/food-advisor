import { useState } from "react";
import { fetchProduct } from "./off.ts";
import { type Key, LABELS, parseLabel } from "./score.ts";

export type Draft = {
  code: string;
  name: string;
  values: Partial<Record<Key, string>>;
  allergens: string[];
};

export const emptyDraft = (): Draft => ({ code: "", name: "", values: {}, allergens: [] });

const UNITS: Record<Key, string> = {
  kcal: "kcal",
  proteina: "g",
  azucar: "g",
  grasaSat: "g",
  fibra: "g",
  sodio: "mg",
};

type Props = { index: number; draft: Draft; onChange: (patch: Partial<Draft>) => void };

export function ProductCard({ index, draft, onChange }: Props) {
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);

  async function search(code: string) {
    setBusy(true);
    setStatus("Buscando…");
    try {
      const found = await fetchProduct(code);
      if (!found) {
        onChange({ code, name: "", values: {}, allergens: [] });
        setOpen(true);
        setStatus("No está en la base. Copia los datos de la etiqueta (columna por 100 g).");
        return;
      }
      const values: Draft["values"] = {};
      for (const [key, value] of Object.entries(found.nutrients) as [Key, number?][]) {
        if (value === undefined) continue;
        const shown = key === "sodio" ? Math.round(value * 1000) : Math.round(value * 10) / 10;
        values[key] = String(shown).replace(".", ",");
      }
      onChange({ code, name: found.name, values, allergens: found.allergens });
      setStatus("Encontrado. Revisa que coincida con la etiqueta.");
    } catch (error) {
      // fetch falla con TypeError o TimeoutError; esos mensajes vienen en inglés.
      const own = error instanceof Error && error.name === "Error";
      setStatus(own ? error.message : "Sin conexión. Intenta de nuevo o escribe los datos.");
    } finally {
      setBusy(false);
    }
  }

  async function scan(file: File) {
    setStatus("Leyendo el código…");
    const url = URL.createObjectURL(file);
    try {
      // Se carga solo al escanear: la librería es pesada.
      const { BrowserMultiFormatReader } = await import("@zxing/browser");
      const result = await new BrowserMultiFormatReader().decodeFromImageUrl(url);
      await search(result.getText());
    } catch {
      setStatus("No pude leer el código. Toma la foto más cerca y con luz, o escribe el número.");
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  return (
    <section className="card">
      <h2>
        <span className="badge">{index + 1}</span>
        {draft.name || `Producto ${index + 1}`}
      </h2>
      <label className="button primary">
        📷 Escanear código de barras
        <input
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) scan(file);
          }}
        />
      </label>
      <div className="row">
        <input
          aria-label={`Código de barras del producto ${index + 1}`}
          placeholder="o escribe el número"
          inputMode="numeric"
          value={draft.code}
          onChange={(e) => onChange({ code: e.target.value.trim() })}
        />
        <button type="button" disabled={busy || !draft.code} onClick={() => search(draft.code)}>
          Buscar
        </button>
      </div>
      <p role="status">{status}</p>
      <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary>Ver o escribir los datos</summary>
        <label>
          Nombre
          <input value={draft.name} onChange={(e) => onChange({ name: e.target.value })} />
        </label>
        <p className="hint">Valores por 100 g o 100 ml</p>
        <div className="grid">
          {(Object.keys(UNITS) as Key[]).map((key) => {
            const text = draft.values[key] ?? "";
            return (
              <label key={key}>
                {LABELS[key]} ({UNITS[key]})
                <input
                  inputMode="decimal"
                  value={text}
                  aria-invalid={text !== "" && parseLabel(key, text) === undefined}
                  onChange={(e) => onChange({ values: { ...draft.values, [key]: e.target.value } })}
                />
              </label>
            );
          })}
        </div>
      </details>
      {draft.allergens.length > 0 && (
        <p className="warning">⚠️ Contiene: {draft.allergens.join(", ")}</p>
      )}
    </section>
  );
}
