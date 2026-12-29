import assert from "node:assert/strict";
import { test } from "node:test";
import { parseSaved, remove, upsert } from "./products.ts";

const pan = { code: "123", name: "Pan", values: { kcal: "250" }, allergens: [] };

test("guardar reemplaza el mismo producto y borrar lo quita", () => {
  const list = upsert([pan], { ...pan, name: "Pan nuevo" });
  assert.equal(list.length, 1);
  assert.equal(list[0].name, "Pan nuevo");
  assert.deepEqual(remove(list, pan), []);
});

test("datos corruptos no rompen la app", () => {
  assert.deepEqual(parseSaved("{no"), []);
  assert.deepEqual(parseSaved('{"a":1}'), []);
  assert.deepEqual(parseSaved('[null, {"name":"x"}]'), []);
  assert.equal(parseSaved(JSON.stringify([pan])).length, 1);
});
