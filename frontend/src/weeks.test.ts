import assert from "node:assert/strict";
import { test } from "node:test";
import { byWeek, mondayOf, parsePrice } from "./weeks.ts";

test("la semana empieza el lunes, también cruzando de año", () => {
  assert.equal(mondayOf("2026-12-28"), "2026-12-28");
  assert.equal(mondayOf("2027-01-03"), "2026-12-28");
});

test("precios como se escriben en Colombia", () => {
  assert.equal(parsePrice("12.500"), 12500);
  assert.equal(parsePrice("$ 3000"), 3000);
  assert.equal(parsePrice(""), null);
  assert.equal(parsePrice("12,5"), undefined);
  assert.equal(parsePrice("-1"), undefined);
});

test("suma gasto y sellos por semana", () => {
  const item = { quantity: 2, price_cop: 5000, seals: ["sodio"] };
  const weeks = byWeek([
    { ...item, bought_on: "2026-12-29" },
    { ...item, bought_on: "2026-12-28", price_cop: null },
    { ...item, bought_on: "2026-12-20" },
  ]);
  assert.deepEqual(
    weeks.map((w) => [w.monday, w.total, w.unpriced, w.seals.sodio]),
    [
      ["2026-12-28", 5000, 1, 4],
      ["2026-12-14", 5000, 0, 2],
    ],
  );
});
