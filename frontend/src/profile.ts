import type { Goal } from "./score.ts";

export const GOALS: Record<Goal, string> = {
  musculo: "Ganar músculo",
  bajar: "Bajar de peso",
  subir: "Subir de peso",
};

export const ALLERGENS = [
  "gluten",
  "leche",
  "huevo",
  "frutos secos",
  "maní",
  "soya",
  "pescado",
  "crustáceos",
  "ajonjolí",
];

export const CATEGORIES: Record<string, string> = {
  "": "Sin elegir",
  pan: "Pan y arepas",
  lacteo: "Lácteos",
  cereal: "Cereales",
  bebida: "Bebidas",
  snack: "Pasabocas",
  carne: "Carnes",
  otro: "Otro",
};

export type Profile = {
  goal: Goal;
  allergies: string[];
  weight_kg: number | null;
  height_cm: number | null;
  age: number | null;
  sex: "f" | "m" | null;
  activity: "baja" | "media" | "alta" | null;
};

export type Targets = {
  kcal: number;
  proteina: number;
  azucar: number;
  grasaSat: number;
  sodio: number;
};

const ACTIVITY = { baja: 1.2, media: 1.375, alta: 1.55 };
const EXTRA_KCAL: Record<Goal, number> = { musculo: 200, bajar: -400, subir: 300 };
const PROTEIN_PER_KG: Record<Goal, number> = { musculo: 1.6, bajar: 1.4, subir: 1.2 };

/** Metas diarias aproximadas (Mifflin-St Jeor). Null si faltan datos. */
export function targets(p: Profile): Targets | null {
  const { weight_kg, height_cm, age, sex, activity, goal } = p;
  if (!weight_kg || !height_cm || !age || !sex || !activity) return null;
  const rest = 10 * weight_kg + 6.25 * height_cm - 5 * age + (sex === "m" ? 5 : -161);
  // Nunca por debajo del gasto en reposo.
  const kcal = Math.max(rest, rest * ACTIVITY[activity] + EXTRA_KCAL[goal]);
  return {
    kcal: Math.round(kcal / 50) * 50,
    proteina: Math.round(weight_kg * PROTEIN_PER_KG[goal]),
    azucar: Math.round((kcal * 0.1) / 4),
    grasaSat: Math.round((kcal * 0.1) / 9),
    sodio: 2000,
  };
}
