import type { Consumption } from "./api.ts";
import { toNutrients } from "./products.ts";
import { mondayOf } from "./weeks.ts";

export const TRACKED = ["kcal", "proteina", "azucar", "sodio"] as const;
export type Tracked = (typeof TRACKED)[number];

export type WeekIntake = {
  monday: string;
  /** Promedio por día anotado. Sodio en mg. */
  perDay: Record<Tracked, number>;
  days: number;
  /** Nutrientes a los que les faltan datos: el total real es mayor. */
  incomplete: Tracked[];
  wasted: number;
  wastedCop: number;
};

export function weeklyIntake(entries: Consumption[]): WeekIntake[] {
  const weeks = new Map<string, Consumption[]>();
  for (const e of entries) {
    const monday = mondayOf(e.eaten_on);
    weeks.set(monday, [...(weeks.get(monday) ?? []), e]);
  }
  return [...weeks]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([monday, list]) => {
      const eaten = list.filter((e) => !e.wasted);
      const thrown = list.filter((e) => e.wasted);
      const days = new Set(eaten.map((e) => e.eaten_on)).size;
      const perDay = { kcal: 0, proteina: 0, azucar: 0, sodio: 0 };
      const incomplete = new Set<Tracked>();
      for (const { packages, purchase } of eaten) {
        const { grams } = purchase.product;
        const per100 = toNutrients(purchase.product);
        for (const key of TRACKED) {
          const value = per100[key];
          if (!grams || value === undefined) incomplete.add(key);
          else perDay[key] += (value * grams * packages) / 100 / days;
        }
      }
      perDay.sodio *= 1000;
      for (const key of TRACKED) perDay[key] = Math.round(perDay[key]);
      return {
        monday,
        perDay,
        days,
        incomplete: [...incomplete],
        wasted: thrown.reduce((sum, e) => sum + e.packages, 0),
        wastedCop: Math.round(
          thrown.reduce(
            (sum, e) => sum + ((e.purchase.price_cop ?? 0) * e.packages) / e.purchase.quantity,
            0,
          ),
        ),
      };
    });
}
