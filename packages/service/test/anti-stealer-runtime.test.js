import test from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { AntiStealerRuntime, profileForLevel } from "../dist/anti-stealer-runtime.js";

// Integração serviço + supervisor com um monitor falso. Só caminhos e PIDs inventados.
function harness() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cs-as-"));
  let line = () => {}, exit = () => {};
  const kid = { onLine: (cb) => (line = cb), onExit: (cb) => (exit = cb), kill: () => {} };
  let now = 1_000_000;
  const rt = new AntiStealerRuntime({ baseDir: dir, spawnChild: () => kid, now: () => now });
  return { rt, dir, emit: (o) => line(JSON.stringify(o)), exit: (c) => exit(c), tick: (ms) => (now += ms), at: () => now };
}
const HOME = process.platform === "win32" ? "C:\\Users\\demo\\AppData\\Local\\Google\\Chrome\\User Data" : "/home/demo/.config/google-chrome";

test("perfis: o monitor nunca é desligado pelo perfil", () => {
  assert.equal(profileForLevel("minimal", false), "ultra-lite");
  assert.equal(profileForLevel("normal", true), "economy");
});

test("cadeia completa: acesso, rede correlacionada, achado no histórico e exportação anonimizada", () => {
  const h = harness();
  h.rt.start();
  h.emit({ type: "ready", pid: 1 });
  const exe = process.platform === "win32" ? "C:\\Users\\demo\\AppData\\Local\\Temp\\upd.exe" : "/tmp/upd";
  const sep = process.platform === "win32" ? "\\" : "/";
  h.emit({ type: "open", at: h.at(), pid: 77, start: 5, exe, path: `${HOME}${sep}Local State` });
  h.emit({ type: "open", at: h.at() + 1, pid: 77, start: 5, exe, path: `${HOME}${sep}Default${sep}Login Data` });
  h.rt.assessNow();
  h.rt.noteConnections([{ processPid: 77, processName: path.basename(exe), remoteAddress: "203.0.113.5", domain: "api.telegram.org", direction: "outbound", observedAt: "" }]);
  h.emit({ type: "open", at: h.at() + 2, pid: 77, start: 5, exe, path: `${HOME}${sep}Default${sep}Cookies` });
  h.rt.assessNow();
  const st = h.rt.getState();
  assert.equal(st.monitor.state, "active");
  assert.ok(st.findings.length >= 1);
  const top = st.findings[0];
  assert.notEqual(top.stage, "confirmed"); // sem outro motor, nunca é confirmado
  assert.ok(top.reasons.some((reason) => reason.includes("api.telegram.org")));
  assert.ok(fs.existsSync(path.join(h.dir, "anti-stealer-history.json")));
  const rep = JSON.stringify(h.rt.exportReport());
  assert.ok(!rep.includes("demo"));
  h.rt.stop();
});

test("PID reutilizado não mistura leituras nem transfere ligações ambíguas", (t) => {
  const h = harness();
  t.after(() => {
    h.rt.stop();
    fs.rmSync(h.dir, { recursive: true, force: true });
  });
  h.rt.start();
  h.emit({ type: "ready", pid: 1 });
  h.emit({ type: "open", at: h.at(), pid: 77, start: 5, exe: "/tmp/first", path: `${HOME}/Default/Login Data` });
  h.rt.assessNow();
  h.tick(1000);
  h.rt.noteConnections([{ processPid: 77, processName: "second", remoteAddress: "203.0.113.5", domain: "api.telegram.org", direction: "outbound", observedAt: "" }]);
  h.emit({ type: "open", at: h.at(), pid: 77, start: 6, exe: "/tmp/second", path: `${HOME}/Default/Cookies` });
  h.rt.assessNow();

  const findings = h.rt.getState().findings;
  assert.deepEqual(findings.map(({ processPath, categories }) => ({ processPath, categories })), [
    { processPath: "/tmp/second", categories: ["browser-cookies"] },
    { processPath: "/tmp/first", categories: ["browser-passwords"] },
  ]);
  assert.ok(findings.every(({ reasons }) => !reasons.some((reason) => reason.includes("api.telegram.org"))));
  assert.deepEqual(h.rt.flaggedProcesses(), []);
});

test("histórico persiste entre reinícios do serviço", () => {
  const h = harness();
  h.rt.start();
  h.emit({ type: "open", at: h.at(), pid: 9, start: 1, exe: "/tmp/x", path: `${HOME}/Default/Login Data` });
  h.rt.assessNow();
  h.rt.stop();
  const again = new AntiStealerRuntime({ baseDir: h.dir, spawnChild: () => ({ onLine() {}, onExit() {}, kill() {} }), now: h.at });
  assert.ok(h.rt.getState().findings.length > 0);
  assert.equal(again.getState().findings.length, h.rt.getState().findings.length);
});

test("sem binário nativo o estado é 'unsupported' e explicado", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cs-as-"));
  const rt = new AntiStealerRuntime({ baseDir: dir, binaryPath: null });
  const st = rt.getState();
  assert.equal(st.monitor.state, "unsupported");
  assert.ok(st.monitor.detail.length > 10);
});

test("monitor sem privilégios aparece como indisponível", () => {
  const h = harness();
  h.rt.start();
  h.emit({ type: "unavailable", reason: "missing-cap-sys-admin" });
  h.exit(3);
  assert.equal(h.rt.getState().monitor.state, "unavailable");
  h.rt.stop();
});
