import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRendererRecovery } from "../src/renderer-recovery.ts";

test("launch-failed em ciclo: espera crescente e desiste ao fim de 3 quedas", () => {
  const r = createRendererRecovery();
  const d = [0, 3, 6, 9].map((t) => r.decide("launch-failed", t, false));
  assert.deepEqual(d.slice(0, 3).map((x) => x.delayMs), [2000, 4000, 6000]);
  assert.deepEqual(d[3], { action: "give-up", reason: "too-many-failures" });
});

test("durante o encerramento nunca recarrega", () => {
  const r = createRendererRecovery();
  assert.deepEqual(r.decide("crashed", 0, true), { action: "give-up", reason: "quitting" });
});

test("quedas espaçadas além da janela voltam a recarregar; reset limpa o contador", () => {
  const r = createRendererRecovery({ windowMs: 1000 });
  for (const t of [0, 10, 20]) r.decide("crashed", t, false);
  assert.equal(r.decide("crashed", 30, false).action, "give-up");
  assert.equal(r.decide("crashed", 2000, false).action, "reload");
  r.reset();
  assert.deepEqual(r.decide("crashed", 2001, false), { action: "reload", delayMs: 250 });
});

test("main: recarga passa pela política, com atraso, e sinais POSIX marcam a saída", () => {
  const src = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
  const handler = src.slice(src.indexOf('"render-process-gone"'), src.indexOf('"unresponsive"'));
  assert.match(handler, /rendererRecovery\.decide\(/);
  assert.match(handler, /setTimeout\(/);
  assert.doesNotMatch(handler, /\n\s{6}mainWindow\.reload\(\)/, "sem recarga imediata");
  assert.match(src, /for \(const signal of \["SIGTERM", "SIGINT", "SIGHUP"\] as const\)[\s\S]{0,200}isQuitting = true;[\s\S]{0,80}app\.quit\(\)/);
});

test("main: limite de falhas da GPU só é relaxado no encerramento Linux", () => {
  const src = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
  assert.match(src, /function relaxGpuCrashLimitForShutdown\(\) \{\s*if \(process\.platform !== "linux"\) return;/);
  assert.match(src, /app\.on\("before-quit", \(event\) => \{\s*if \(typeof relaxGpuCrashLimitForShutdown === "function"\) relaxGpuCrashLimitForShutdown\(\);/);
  const chamadas = src.match(/appendSwitch\("disable-gpu-process-crash-limit"\)/g) ?? [];
  assert.equal(chamadas.length, 1, "só dentro da função de encerramento, nunca no arranque");
});

test("serviço: SIGTERM em POSIX fecha pelo shutdown() com prazo", () => {
  const src = readFileSync(new URL("../../service/src/index.ts", import.meta.url), "utf8");
  assert.match(src, /process\.platform !== "win32"[\s\S]{0,900}service\.shutdown\(\)[\s\S]{0,200}process\.exit\(0\)/);
});
