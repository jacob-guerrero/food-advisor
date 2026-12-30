import { useState } from "react";
import type { NewPurchase } from "./api.ts";
import { BuyForm } from "./BuyForm.tsx";
import { LiveScanner } from "./LiveScanner.tsx";
import { readLabel } from "./label.ts";
import { fetchProduct } from "./off.ts";
import type { Draft } from "./products.ts";
import { type Key, LABELS, parseLabel } from "./score.ts";

const UNITS: Record<Key, string> = {
  kcal: "kcal",
  proteina: "g",
  azucar: "g",
  azucarAnadido: "g",
  grasaSat: "g",
  fibra: "g",
  sodio: "mg",
};

const canUseCamera = window.isSecureContext && Boolean(navigator.mediaDevices?.getUserMedia);

/** Número a texto como se escribe en la etiqueta. */
const show = (n: number) => String(Math.round(n * 10) / 10).replace(".", ",");

// fetch falla con TypeError o TimeoutError; esos mensajes vienen en inglés.
const message = (error: unknown, fallback: string) =>
  error instanceof Error && error.name === "Error" && error.message ? error.message : fallback;

type Props = {
  index: number;
  draft: Draft;
  saved: Draft[];
  labelReading: boolean;
  onChange: (patch: Partial<Draft>) => void;
  onSave: (product: Draft) => Promise<string>;
  onRemove: (product: Draft) => Promise<string>;
  /** Solo con sesión iniciada. */
  onBuy?: (product: Draft, data: NewPurchase) => Promise<string>;
};

type PhotoProps = { text: string; disabled: boolean; className: string; onFile: (f: File) => void };

function PhotoButton({ text, disabled, className, onFile }: PhotoProps) {
  return (
    <label className={`button ${className}`}>
      {text}
      <input
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        disabled={disabled}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) onFile(file);
        }}
      />
    </label>
  );
}

export function ProductCard(props: Props) {
  const { index, draft, saved, labelReading, onChange, onSave, onRemove, onBuy } = props;
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [live, setLive] = useState(false);
  const savedIndex = saved.findIndex((p) => p.name === draft.name && p.code === draft.code);
  const canSave = draft.name.trim() !== "" && Object.values(draft.values).some(Boolean);

  async function search(code: string) {
    const mine = saved.find((p) => p.code === code);
    if (mine) {
      onChange(mine);
      setStatus("Este es uno de tus productos guardados.");
      return;
    }
    setBusy(true);
    setStatus("Buscando…");
    try {
      const found = await fetchProduct(code);
      if (!found) {
        onChange({ code, name: "", values: {}, allergens: [] });
        setOpen(true);
        setStatus("No está en la base. Copia los datos de la etiqueta y guárdalo.");
        return;
      }
      const values: Draft["values"] = {};
      for (const [key, value] of Object.entries(found.nutrients) as [Key, number?][]) {
        if (value !== undefined) values[key] = show(key === "sodio" ? value * 1000 : value);
      }
      onChange({ code, name: found.name, values, allergens: found.allergens });
      setStatus("Encontrado. Revisa que coincida con la etiqueta.");
    } catch (error) {
      setStatus(message(error, "Sin conexión. Intenta de nuevo o escribe los datos."));
    } finally {
      setBusy(false);
    }
  }

  async function scanPhoto(file: File) {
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

  async function scanLabel(file: File) {
    setBusy(true);
    setStatus("Leyendo la tabla nutricional…");
    try {
      const data = await readLabel(file);
      const values: Draft["values"] = {};
      for (const [key, value] of Object.entries(data.values) as [Key, number | null][]) {
        if (value !== null) values[key] = show(value);
      }
      onChange({ name: draft.name || (data.name ?? ""), values });
      setOpen(true);
      setStatus(
        Object.keys(values).length > 0
          ? "Listo. La IA se puede equivocar: compara con la etiqueta."
          : "No vi valores por 100 g. Escríbelos a mano.",
      );
    } catch (error) {
      setStatus(message(error, "Sin conexión. Intenta de nuevo o escribe los datos."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card">
      <h2>
        <span className="badge">{index + 1}</span>
        {draft.name || `Producto ${index + 1}`}
      </h2>
      {saved.length > 0 && (
        <select
          aria-label={`Usar un producto guardado como producto ${index + 1}`}
          value={savedIndex}
          onChange={(e) => {
            const product = saved[Number(e.target.value)];
            if (product) onChange(product);
            setStatus("");
          }}
        >
          <option value={-1}>Elegir uno de mis productos…</option>
          {saved.map((p, i) => (
            <option key={p.code || p.name} value={i}>
              {p.name}
            </option>
          ))}
        </select>
      )}
      {canUseCamera ? (
        <button type="button" className="primary" disabled={busy} onClick={() => setLive(!live)}>
          {live ? "Cerrar cámara" : "📷 Escanear código de barras"}
        </button>
      ) : (
        <PhotoButton
          text="📷 Escanear código de barras"
          className="primary"
          disabled={busy}
          onFile={scanPhoto}
        />
      )}
      {live && (
        <LiveScanner
          onCode={(code) => {
            setLive(false);
            search(code);
          }}
          onError={() => {
            setLive(false);
            setStatus("No pude abrir la cámara. Revisa el permiso o escribe el número.");
          }}
        />
      )}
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
      {labelReading && (
        <PhotoButton
          text="🧾 Foto de la tabla nutricional"
          className="secondary"
          disabled={busy}
          onFile={scanLabel}
        />
      )}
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
      {canSave && (
        <div className="row">
          <button type="button" onClick={async () => setStatus(await onSave(draft))}>
            💾 Guardar
          </button>
          {savedIndex >= 0 && (
            <button
              type="button"
              onClick={async () => {
                if (!window.confirm(`¿Borrar "${draft.name}" de tus productos?`)) return;
                setStatus(await onRemove(saved[savedIndex]));
              }}
            >
              Borrar
            </button>
          )}
        </div>
      )}
      {canSave && onBuy && (
        <details>
          <summary>🛒 Lo compré</summary>
          <BuyForm onBuy={(data) => onBuy(draft, data)} />
        </details>
      )}
    </section>
  );
}
