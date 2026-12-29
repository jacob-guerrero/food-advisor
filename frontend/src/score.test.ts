import assert from "node:assert/strict";
import { test } from "node:test";
import { clean, parseLabel, rank, seals } from "./score.ts";

const integral = { kcal: 250, proteina: 12, azucar: 4, fibra: 7 };
const dulce = { kcal: 380, proteina: 7, azucar: 22 };

test("la meta cambia el ganador", () => {
  assert.equal(rank("musculo", [dulce, integral]).order[0], 1);
  assert.equal(rank("bajar", [dulce, integral]).order[0], 1);
  const denso = { kcal: 450, proteina: 10, azucar: 8 };
  assert.equal(rank("subir", [denso, integral]).order[0], 0);
  assert.equal(rank("bajar", [denso, integral]).order[0], 1);
});

test("un dato que no está en todos no cuenta", () => {
  assert.ok(rank("bajar", [integral, dulce]).ignored.includes("fibra"));
});

test("productos iguales empatan y sin datos básicos no hay ranking", () => {
  assert.equal(rank("bajar", [dulce, dulce]).tie, true);
  assert.throws(() => rank("bajar", [dulce, { kcal: 100 }]));
});

test("lee la etiqueta como se escribe en Colombia", () => {
  assert.equal(parseLabel("proteina", "7,5"), 7.5);
  assert.equal(parseLabel("sodio", "1.200"), 1.2);
  assert.equal(parseLabel("sodio", "350"), 0.35);
  assert.equal(parseLabel("azucar", "-3"), undefined);
  assert.equal(parseLabel("azucar", "300"), undefined);
  assert.equal(clean("kcal", "abc"), undefined);
});

test("sellos según la Resolución 2492", () => {
  assert.deepEqual(seals(dulce), ["azúcares"]);
  assert.deepEqual(seals({ kcal: 250, azucar: 12, azucarAnadido: 0, sodio: 0.4 }), ["sodio"]);
  assert.deepEqual(seals({ kcal: 500, grasaSat: 10 }), ["grasas saturadas"]);
  assert.deepEqual(seals({}), []);
});
