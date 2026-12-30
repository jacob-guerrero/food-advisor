/** Fecha local como AAAA-MM-DD. */
export const isoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function mondayOf(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const day = new Date(y, m - 1, d);
  day.setDate(day.getDate() - ((day.getDay() + 6) % 7));
  return isoDate(day);
}

/** Pesos colombianos sin centavos: "12.500" o "12500". Vacío es null; inválido, undefined. */
export function parsePrice(text: string): number | null | undefined {
  const t = text.trim().replace(/^\$\s*/, "");
  if (t === "") return null;
  if (!/^(\d+|\d{1,3}(\.\d{3})+)$/.test(t)) return undefined;
  const n = Number(t.replaceAll(".", ""));
  return n <= 100_000_000 ? n : undefined;
}

type Item = { bought_on: string; quantity: number; price_cop: number | null; seals: string[] };

export type Week<T> = {
  monday: string;
  items: T[];
  /** Suma de los precios anotados (el precio es el total de la compra). */
  total: number;
  unpriced: number;
  /** Unidades compradas con cada sello. */
  seals: Record<string, number>;
};

export function byWeek<T extends Item>(items: T[]): Week<T>[] {
  const weeks = new Map<string, Week<T>>();
  for (const item of items) {
    const monday = mondayOf(item.bought_on);
    const week = weeks.get(monday) ?? { monday, items: [], total: 0, unpriced: 0, seals: {} };
    weeks.set(monday, week);
    week.items.push(item);
    week.total += item.price_cop ?? 0;
    if (item.price_cop === null) week.unpriced += 1;
    for (const seal of item.seals) week.seals[seal] = (week.seals[seal] ?? 0) + item.quantity;
  }
  return [...weeks.values()].sort((a, b) => b.monday.localeCompare(a.monday));
}
