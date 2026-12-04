import test from "node:test";
import assert from "node:assert/strict";
import { hiddenReleaseDelayMs, hiddenReleaseRemainingMs, shouldReleaseHiddenWindow } from "../src/window-release.ts";

test("liberta mais cedo quanto mais apertado está o computador", () => {
  assert.ok(hiddenReleaseDelayMs("minimal") < hiddenReleaseDelayMs("reduced"));
  assert.ok(hiddenReleaseDelayMs("reduced") < hiddenReleaseDelayMs("normal"));
  assert.equal(hiddenReleaseDelayMs(null), hiddenReleaseDelayMs("normal"));
  assert.equal(hiddenReleaseDelayMs("minimal"), 30_000);
});

test("agravar a pressão usa o tempo já passado com o renderer escondido", () => {
  assert.equal(hiddenReleaseRemainingMs("normal", 20_000), 580_000);
  assert.equal(hiddenReleaseRemainingMs("minimal", 20_000), 10_000);
  assert.equal(hiddenReleaseRemainingMs("minimal", 35_000), 0);
  assert.equal(hiddenReleaseRemainingMs("reduced", 35_000), 85_000);
});

test("só liberta uma janela escondida e sem diálogo pendente", () => {
  assert.equal(shouldReleaseHiddenWindow({ visible: false, quitting: false, awaitingRenderer: false }), true);
  assert.equal(shouldReleaseHiddenWindow({ visible: true, quitting: false, awaitingRenderer: false }), false);
  assert.equal(shouldReleaseHiddenWindow({ visible: false, quitting: true, awaitingRenderer: false }), false);
  assert.equal(shouldReleaseHiddenWindow({ visible: false, quitting: false, awaitingRenderer: true }), false);
});
