export type Goal = "musculo" | "bajar" | "subir";
export type Key = "kcal" | "proteina" | "azucar" | "azucarAnadido" | "grasaSat" | "fibra" | "sodio";
/** Valores por 100 g o 100 ml. Sodio en gramos. */
export type Nutrients = Partial<Record<Key, number>>;

export const REQUIRED: Key[] = ["kcal", "proteina", "azucar"];

export const LABELS: Record<Key, string> = {
  kcal: "calorías",
  proteina: "proteína",
  azucar: "azúcar",
  azucarAnadido: "azúcar añadido",
  grasaSat: "grasa saturada",
  fibra: "fibra",
  sodio: "sodio",
};

// Referencias diarias aproximadas, para poder sumar nutrientes con unidades distintas.
const REF: Record<Key, number> = {
  kcal: 2000,
  proteina: 50,
  azucar: 50,
  azucarAnadido: 50,
  grasaSat: 20,
  fibra: 25,
  sodio: 2,
};

const WEIGHTS: Record<Goal, Record<Key, number>> = {
  musculo: {
    kcal: 0,
    proteina: 3,
    azucar: -1,
    azucarAnadido: 0,
    grasaSat: -0.5,
    fibra: 0.5,
    sodio: -0.5,
  },
  bajar: {
    kcal: -3,
    proteina: 1.5,
    azucar: -1.5,
    azucarAnadido: 0,
    grasaSat: -0.5,
    fibra: 1.5,
    sodio: -0.5,
  },
  subir: {
    kcal: 3,
    proteina: 2,
    azucar: -0.5,
    azucarAnadido: 0,
    grasaSat: -0.5,
    fibra: 0,
    sodio: -0.5,
  },
};

// Puntos que resta cada sello; estimación propia.
const SEAL_PENALTY = 0.15;

/**
 * Sellos estimados con los umbrales de la Resolución 2492 de 2022 (sólidos, por 100 g).
 * No cubre grasas trans, edulcorantes ni las excepciones (p. ej. alimentos sin procesar).
 */
export function seals(p: Nutrients): string[] {
  const out: string[] = [];
  const { kcal, sodio, grasaSat } = p;
  // La norma mide azúcares libres; si la etiqueta no trae añadidos, se usa el total.
  const sugar = p.azucarAnadido ?? p.azucar;
  if (kcal && sugar !== undefined && sugar * 4 >= kcal * 0.1) out.push("azúcares");
  if (kcal && grasaSat !== undefined && grasaSat * 9 >= kcal * 0.1) out.push("grasas saturadas");
  if (sodio !== undefined && (sodio >= 0.3 || (kcal && sodio * 1000 >= kcal))) out.push("sodio");
  return out;
}

export type Ranking = {
  /** Índices de los productos, del mejor al peor. */
  order: number[];
  /** Por qué gana el primero frente al segundo. */
  pros: Key[];
  cons: Key[];
  tie: boolean;
  /** Nutrientes que faltan en algún producto y por eso no contaron. */
  ignored: Key[];
};

export function rank(goal: Goal, products: Nutrients[]): Ranking {
  if (products.length < 2) throw new Error("Se necesitan al menos 2 productos");
  const keys = Object.keys(REF) as Key[];
  // Solo cuentan los nutrientes que todos tienen: un dato faltante no puede valer como cero.
  const used = keys.filter((k) => products.every((p) => p[k] !== undefined));
  const missing = REQUIRED.filter((k) => !used.includes(k));
  if (missing.length > 0) throw new Error(`Faltan datos: ${missing.map((k) => LABELS[k])}`);

  const part = (p: Nutrients, k: Key) => (WEIGHTS[goal][k] * (p[k] as number)) / REF[k];
  const scores = products.map((p) =>
    used.reduce((sum, k) => sum + part(p, k), -SEAL_PENALTY * seals(p).length),
  );
  const order = scores.map((_, i) => i).sort((a, b) => scores[b] - scores[a]);
  const [best, second] = [products[order[0]], products[order[1]]];
  const diff = used.map((k) => ({ k, d: part(best, k) - part(second, k) }));
  return {
    order,
    pros: diff
      .filter((x) => x.d > 0.02)
      .sort((a, b) => b.d - a.d)
      .map((x) => x.k),
    cons: diff
      .filter((x) => x.d < -0.02)
      .sort((a, b) => a.d - b.d)
      .map((x) => x.k),
    tie: scores[order[0]] - scores[order[1]] < 0.05,
    ignored: keys.filter((k) => !used.includes(k) && WEIGHTS[goal][k] !== 0),
  };
}

const MAX: Record<Key, number> = {
  kcal: 900,
  proteina: 100,
  azucar: 100,
  azucarAnadido: 100,
  grasaSat: 100,
  fibra: 100,
  sodio: 40,
};

/** Valida un número externo (API). Devuelve undefined si no es creíble. */
export function clean(key: Key, value: unknown): number | undefined {
  if (value === null || value === "" || value === undefined) return undefined;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 && n <= MAX[key] ? n : undefined;
}

/** Lo que la persona copia de la etiqueta: coma decimal y sodio en mg. */
export function parseLabel(key: Key, text: string): number | undefined {
  let t = text.trim();
  if (key === "sodio" && /^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replaceAll(".", "");
  if (!/^\d+([.,]\d+)?$/.test(t)) return undefined;
  const n = Number(t.replace(",", "."));
  return clean(key, key === "sodio" ? n / 1000 : n);
}
