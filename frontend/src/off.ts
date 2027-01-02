import { clean, type Nutrients } from "./score.ts";

const ALLERGEN_TAGS: Record<string, string> = {
  "en:gluten": "gluten",
  "en:milk": "leche",
  "en:eggs": "huevo",
  "en:nuts": "frutos secos",
  "en:peanuts": "maní",
  "en:soybeans": "soya",
  "en:fish": "pescado",
  "en:crustaceans": "crustáceos",
  "en:sesame-seeds": "ajonjolí",
};

// El primero que coincida gana.
const CATEGORY_TAGS: [string, string][] = [
  ["en:breads", "pan"],
  ["en:breakfast-cereals", "cereal"],
  ["en:dairies", "lacteo"],
  ["en:beverages", "bebida"],
  ["en:snacks", "snack"],
  ["en:meats", "carne"],
];

const allergen = (tag: string) => ALLERGEN_TAGS[tag] ?? tag.replace(/^\w+:/, "");

/** Peso del paquete: entero entre 1 y 20000, o null. */
export function parseGrams(value: unknown): number | null {
  const n = Math.round(Number(value));
  return n >= 1 && n <= 20000 ? n : null;
}

export type Found = {
  name: string;
  nutrients: Nutrients;
  allergens: string[];
  category: string;
  grams: number | null;
};

/** Devuelve null si el producto no está en Open Food Facts. */
export async function fetchProduct(code: string): Promise<Found | null> {
  if (!/^\d{8,14}$/.test(code)) throw new Error("El código debe tener entre 8 y 14 números.");
  const url = `https://world.openfoodfacts.org/api/v2/product/${code}?fields=product_name,product_name_es,brands,nutriments,allergens_tags,traces_tags,categories_tags,product_quantity`;
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error("Open Food Facts no respondió. Intenta de nuevo.");
  const { product } = await res.json();
  if (!product) return null;
  const n = product.nutriments ?? {};
  return {
    name: [product.product_name_es || product.product_name, product.brands]
      .filter(Boolean)
      .join(" · "),
    nutrients: {
      kcal: clean("kcal", n["energy-kcal_100g"]),
      proteina: clean("proteina", n.proteins_100g),
      azucar: clean("azucar", n.sugars_100g),
      azucarAnadido: clean("azucarAnadido", n["added-sugars_100g"]),
      grasaSat: clean("grasaSat", n["saturated-fat_100g"]),
      fibra: clean("fibra", n.fiber_100g),
      sodio: clean("sodio", n.sodium_100g),
    },
    allergens: [
      ...(product.allergens_tags ?? []).map(allergen),
      ...(product.traces_tags ?? []).map((t: string) => `${allergen(t)} (trazas)`),
    ],
    category: CATEGORY_TAGS.find(([tag]) => product.categories_tags?.includes(tag))?.[1] ?? "",
    grams: parseGrams(product.product_quantity),
  };
}
