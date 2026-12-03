import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { ProtectionEngineService } from "../dist/engine.js";
import { METODOS_DO_SERVICO, LEITURAS_PERMITIDAS } from "../dist/dev-windows-readonly.js";

test("lote das análises agendadas encolhe com o nível; o tempo real fica igual", () => {
  assert.equal(ProtectionEngineService.scheduledBatchFor("normal"), 32);
  assert.equal(ProtectionEngineService.scheduledBatchFor("reduced"), 16);
  assert.equal(ProtectionEngineService.scheduledBatchFor("minimal"), 8);
  assert.equal(ProtectionEngineService.REALTIME_CLAMAV_BATCH, 32);
});

test("resources.setLevel valida o payload e é conhecido mas não é leitura na lane read-only", async () => {
  assert.ok(METODOS_DO_SERVICO.has("resources.setLevel"));
  assert.ok(!LEITURAS_PERMITIDAS.has("resources.setLevel"));
  const engine = new ProtectionEngineService(mkdtempSync(path.join(os.tmpdir(), "cs-res-")));
  try {
    const ok = await engine.dispatch("resources.setLevel", { level: "minimal", gameMode: true });
    assert.deepEqual(ok, { level: "minimal", gameMode: true, scheduledBatch: 8 });
    for (const bad of [undefined, { level: "turbo", gameMode: false }, { level: "normal", gameMode: "sim" }, { level: "normal", gameMode: false, extra: 1 }]) {
      await assert.rejects(engine.dispatch("resources.setLevel", bad), /inválido/);
    }
  } finally {
    await engine.dispose();
  }
});
