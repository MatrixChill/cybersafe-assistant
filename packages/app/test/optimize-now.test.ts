import test from "node:test";
import assert from "node:assert/strict";
import { describeMeasured } from "../src/components/OptimizeNowPanel";

test("measured text separates identified from moved-to-bin and never says freed", () => {
  const t = describeMeasured({ action: "temp-cleanup", status: "done", detail: "", measured: { identifiedBytes: 2 * 1048576, movedToRecycleBinBytes: 1048576, failed: 2 } }) ?? "";
  assert.match(t, /identificado/); assert.match(t, /Reciclagem/); assert.match(t, /2 ignorados/);
  assert.doesNotMatch(t, /libertad/i);
  assert.equal(describeMeasured({ action: "power-battery", status: "skipped", detail: "" }), null);
  assert.match(describeMeasured({ action: "power-restore", status: "done", detail: "", measured: { planBefore: "Equilibrado", planAfter: "Alto" } }) ?? "", /Equilibrado → Alto/);
});
