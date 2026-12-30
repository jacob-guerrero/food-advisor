import assert from "node:assert/strict";
import { test } from "node:test";
import type { Draft } from "./products.ts";
import { type Profile, targets } from "./profile.ts";
import { betterThan, verdict } from "./verdict.ts";

const draft = (name: string, values: Draft["values"], allergens: string[] = []): Draft => ({
  code: "",
  name,
  values,
  allergens,
  category: "pan",
});
const sano = { kcal: 250, proteina: 12, azucar: 3, grasaSat: 1, sodio: 0.2 };

test("un alérgeno, incluso en trazas, manda sobre todo lo demás", () => {
  const d = draft("x", {}, ["maní (trazas)"]);
  assert.equal(verdict(sano, d, "musculo", ["maní"]).level, "evitar");
});

test("con alergias, no tener datos no es estar libre", () => {
  assert.equal(verdict(sano, draft("x", {}), "musculo", []).level, "bien");
  assert.equal(verdict(sano, draft("x", {}), "musculo", ["leche"]).level, "sinDatos");
});

test("sellos y meta definen la marca", () => {
  const d = draft("x", {});
  assert.equal(verdict({ ...sano, azucar: 20 }, d, "musculo", []).level, "moderacion");
  assert.equal(verdict({ ...sano, azucar: 20, sodio: 0.5 }, d, "musculo", []).level, "evitar");
  assert.equal(verdict({ ...sano, kcal: 450 }, d, "bajar", []).level, "moderacion");
  assert.equal(verdict({ kcal: 100 }, d, "bajar", []).level, "sinDatos");
});

test("la alternativa es del mismo tipo, mejor y sin alérgenos", () => {
  const good = { kcal: "250", proteina: "12", azucar: "3", grasaSat: "1", sodio: "200" };
  const dulce = draft("dulce", { ...good, azucar: "25" });
  const integral = draft("integral", good);
  assert.equal(betterThan(dulce, [integral], "musculo", [])?.name, "integral");
  assert.equal(betterThan(dulce, [{ ...integral, category: "snack" }], "musculo", []), null);
  const conMani = { ...integral, allergens: ["maní"] };
  assert.equal(betterThan(dulce, [conMani], "musculo", ["maní"]), null);
});

test("metas diarias solo con todos los datos", () => {
  const p: Profile = {
    goal: "bajar",
    allergies: [],
    weight_kg: 70,
    height_cm: 175,
    age: 30,
    sex: "m",
    activity: "media",
  };
  assert.deepEqual(targets(p), { kcal: 1850, proteina: 98, azucar: 47, grasaSat: 21, sodio: 2000 });
  assert.equal(targets({ ...p, sex: null }), null);
});
