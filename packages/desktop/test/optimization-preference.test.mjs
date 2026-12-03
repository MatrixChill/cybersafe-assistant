import { test } from "node:test";
import assert from "node:assert/strict";
import { optimizationPreference, changeOptimizationPreference } from "../src/optimization-preference.ts";

test("preference opts in explicitly, validates values and keeps only a bounded undoable history", () => {
  const clean = optimizationPreference({ profile: "invalid" });
  assert.deepEqual(clean, { profile: "balanced", history: [] });
  assert.throws(() => changeOptimizationPreference(clean, "unsafe", false, 0), /perfil/i);
  const updated = changeOptimizationPreference(clean, "automatic", false, 0);
  assert.equal(updated.profile, "automatic");
  assert.deepEqual(updated.history[0], { from: "balanced", to: "automatic", kind: "selection", at: "1970-01-01T00:00:00.000Z" });
  assert.equal(changeOptimizationPreference(updated, "automatic", false, 0), updated);
  const restored = changeOptimizationPreference(updated, undefined, true, 1);
  assert.equal(restored.profile, "balanced");
  assert.equal(restored.history.at(-1).kind, "undo");
  assert.equal(changeOptimizationPreference(restored, undefined, true, 2), restored);
  assert.deepEqual(optimizationPreference(JSON.parse(JSON.stringify(restored))), restored);
  let many = clean;
  for (let n = 0; n < 100; n++) many = changeOptimizationPreference(many, n % 2 ? "balanced" : "economical", false, n);
  assert.equal(many.history.length, 20);
  assert.equal(optimizationPreference({ profile: "balanced", history: [{ ...updated.history[0], to: "ultra-lite" }] }).history.length, 0);
});
