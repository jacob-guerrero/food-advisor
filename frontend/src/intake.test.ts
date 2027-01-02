import assert from "node:assert/strict";
import { test } from "node:test";
import type { Consumption } from "./api.ts";
import { weeklyIntake } from "./intake.ts";

const entry = (eaten_on: string, packages: number, extra: Partial<Consumption> = {}) =>
  ({
    packages,
    eaten_on,
    wasted: false,
    purchase: {
      quantity: 2,
      price_cop: 10000,
      product: {
        grams: 500,
        values: { kcal: "250", proteina: "10", azucar: "4", sodio: "400" },
      },
    },
    ...extra,
  }) as unknown as Consumption;

test("promedia por día anotado y separa lo botado", () => {
  const [week] = weeklyIntake([
    entry("2026-12-28", 0.5),
    entry("2026-12-29", 0.5),
    entry("2026-12-29", 1, { wasted: true }),
  ]);
  assert.deepEqual(week.perDay, { kcal: 625, proteina: 25, azucar: 10, sodio: 1000 });
  assert.equal(week.days, 2);
  assert.equal(week.wasted, 1);
  assert.equal(week.wastedCop, 5000);
  assert.deepEqual(week.incomplete, []);
});

test("sin peso del paquete no inventa cantidades", () => {
  const sinPeso = entry("2026-12-28", 1);
  sinPeso.purchase.product.grams = null;
  const [week] = weeklyIntake([sinPeso]);
  assert.equal(week.perDay.kcal, 0);
  assert.equal(week.incomplete.length, 4);
});

test("una semana con solo desperdicio no divide por cero", () => {
  const [week] = weeklyIntake([entry("2026-12-28", 1, { wasted: true })]);
  assert.equal(week.days, 0);
  assert.equal(week.perDay.kcal, 0);
});
