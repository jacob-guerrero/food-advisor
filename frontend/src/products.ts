import { type Key, type Nutrients, parseLabel } from "./score.ts";

export type Draft = {
  /** Solo en productos guardados en el servidor. */
  id?: number;
  code: string;
  name: string;
  values: Partial<Record<Key, string>>;
  allergens: string[];
  category?: string;
  /** Gramos o ml por paquete. */
  grams?: number | null;
};

export const emptyDraft = (): Draft => ({ code: "", name: "", values: {}, allergens: [] });

const STORE = "mis-productos";

/** Lo guardado puede estar corrupto o ser de otra versión: se descarta lo que no cuadre. */
export function parseSaved(json: string | null): Draft[] {
  try {
    const list: unknown = JSON.parse(json ?? "[]");
    if (!Array.isArray(list)) return [];
    return list.filter(
      (p): p is Draft =>
        typeof p?.name === "string" &&
        typeof p.code === "string" &&
        Array.isArray(p.allergens) &&
        typeof p.values === "object" &&
        p.values !== null &&
        Object.values(p.values).every((v) => typeof v === "string"),
    );
  } catch {
    return [];
  }
}

const id = (p: Draft) => p.code || p.name.trim().toLowerCase();

export const upsert = (list: Draft[], product: Draft): Draft[] =>
  [...list.filter((p) => id(p) !== id(product)), product].sort((a, b) =>
    a.name.localeCompare(b.name, "es"),
  );

export const remove = (list: Draft[], product: Draft): Draft[] =>
  list.filter((p) => id(p) !== id(product));

export const loadSaved = () => {
  try {
    return parseSaved(localStorage.getItem(STORE));
  } catch {
    return [];
  }
};

/** Devuelve false si el navegador no deja guardar (modo privado, sin espacio). */
export function storeSaved(list: Draft[]): boolean {
  try {
    localStorage.setItem(STORE, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

export function toNutrients(draft: Draft): Nutrients {
  const out: Nutrients = {};
  for (const [key, text] of Object.entries(draft.values) as [Key, string][]) {
    const value = parseLabel(key, text);
    if (value !== undefined) out[key] = value;
  }
  return out;
}
