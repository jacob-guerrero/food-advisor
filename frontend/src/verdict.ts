import { type Draft, toNutrients } from "./products.ts";
import { type Goal, type Nutrients, rank, seals } from "./score.ts";

export type Level = "bien" | "moderacion" | "evitar" | "sinDatos";

export const LEVELS: Record<Level, string> = {
  bien: "✅ Bien",
  moderacion: "⚠️ Con moderación",
  evitar: "⛔ Evitar",
  sinDatos: "❔ Faltan datos",
};

/** Alérgenos de la persona que el producto declara, incluidas las trazas. */
export const allergyHits = (product: Draft, allergies: string[]) =>
  product.allergens.filter((a) => allergies.includes(a.replace(" (trazas)", "")));

export function verdict(
  product: Nutrients,
  declared: Draft,
  goal: Goal,
  allergies: string[],
): { level: Level; reasons: string[] } {
  const hits = allergyHits(declared, allergies);
  if (hits.length > 0) return { level: "evitar", reasons: [`contiene ${hits.join(", ")}`] };

  const found = seals(product);
  const reasons = found.map((s) => `exceso en ${s}`);
  let level: Level = found.length >= 2 ? "evitar" : found.length === 1 ? "moderacion" : "bien";

  if (goal === "bajar" && (product.kcal ?? 0) >= 400) {
    reasons.push("muchas calorías");
    if (level === "bien") level = "moderacion";
  }
  if (goal === "musculo" && (product.proteina ?? 0) >= 10) reasons.push("buena proteína");

  // Sin todos los datos no se puede decir que algo está bien.
  const complete = (["kcal", "azucar", "grasaSat", "sodio"] as const).every(
    (k) => product[k] !== undefined,
  );
  if (level === "bien" && !complete) level = "sinDatos";
  // Una lista vacía no significa libre de alérgenos.
  if (allergies.length > 0 && declared.allergens.length === 0) {
    reasons.push("sin datos de alérgenos: revisa la etiqueta");
    if (level === "bien") level = "sinDatos";
  }
  return { level, reasons };
}

/** El mejor producto conocido del mismo tipo que sea claramente mejor que este. */
export function betterThan(
  product: Draft,
  known: Draft[],
  goal: Goal,
  allergies: string[],
): Draft | null {
  if (!product.category) return null;
  const order: Level[] = ["bien", "moderacion", "evitar"];
  const levelOf = (d: Draft) => verdict(toNutrients(d), d, goal, allergies).level;
  const mine = order.indexOf(levelOf(product));
  if (mine <= 0) return null;
  const options = known.filter((k) => {
    const level = order.indexOf(levelOf(k));
    return k.category === product.category && level >= 0 && level < mine;
  });
  if (options.length < 2) return options[0] ?? null;
  try {
    return options[rank(goal, options.map(toNutrients)).order[0]];
  } catch {
    return options[0];
  }
}
