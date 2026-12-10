import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { NetworkShieldRuntime, collectIntervalMs } from "../dist/network-shield-runtime.js";

const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), "cs-ns-"));
const direct = [24, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const proxyBytes = (h) => { const b = [...h].map((c) => c.charCodeAt(0)); return [24, 0, 0, 0, 0, 0, 0, 0, 3, 0, 0, 0, b.length, 0, 0, 0, ...b, 0, 0, 0, 0]; };

function rig(over = {}) {
  let now = 1_000_000;
  const state = { fw: [{ name: "Public", enabled: true }], posture: { dnsOk: true, dns: ["192.168.1.1", "fec0:0:0:ffff::1"], winhttp: direct }, flagged: [] };
  const rt = new NetworkShieldRuntime({
    baseDir: dir(), platform: "win32", now: () => now, flagged: () => state.flagged,
    sources: { firewall: async () => state.fw, posture: async () => state.posture, ...over },
  });
  return { rt, state, tick: (ms) => { now += ms; } };
}

test("primeira recolha é referência; alterações seguintes vão para o histórico", async () => {
  const { rt, state, tick } = rig();
  assert.deepEqual(await rt.collectNow(), []);
  const s = rt.getState();
  assert.deepEqual(s.dns.servers, ["192.168.1.1"]);
  assert.equal(s.proxy.enabled, false);
  assert.deepEqual(s.coverage.missing, ["connections"]);
  state.fw = [{ name: "Public", enabled: false }];
  state.posture = { ...state.posture, winhttp: proxyBytes("10.0.0.5:3128") };
  tick(60_000);
  const ev = await rt.collectNow();
  assert.deepEqual(ev.map((e) => e.kind).sort(), ["firewall-profile-off", "proxy-enabled"]);
  assert.equal(rt.getState().events.length, 2);
});

test("fonte que falha fica indisponível e não gera alterações falsas", async () => {
  const { rt, state, tick } = rig();
  await rt.collectNow();
  state.posture = null;
  tick(60_000);
  assert.deepEqual(await rt.collectNow(), []);
  const s = rt.getState();
  assert.equal(s.dns.state, "unavailable");
  assert.equal(s.coverage.state, "partial");
  const r2 = rig({ firewall: async () => { throw new Error("x"); } });
  await r2.rt.collectNow();
  assert.equal(r2.rt.getState().firewall.state, "unavailable");
});

test("ligação de processo sinalizado só com amostragem recente", async () => {
  const { rt, state, tick } = rig();
  state.flagged = [{ pid: 7, identity: "7@55", processPath: "C:\\t\\x.exe", verdict: "likely-stealer", lastSeenAt: 1_000_000 }];
  rt.noteConnections([{ processPid: 7, processName: "x", remoteAddress: "203.0.113.7", remotePort: 443, direction: "outbound", observedAt: "" }]);
  const ev = await rt.collectNow();
  assert.equal(ev.length, 1);
  assert.equal(ev[0].kind, "flagged-process-connection");
  tick(10 * 60_000);
  await rt.collectNow();
  assert.equal(rt.getState().connections.state, "unavailable", "amostragem antiga não conta como cobertura");
});

test("histórico persiste com permissões restritas e sobrevive a reinício", async () => {
  const d = dir();
  let now = 5_000;
  const mk = () => new NetworkShieldRuntime({ baseDir: d, platform: "win32", now: () => now, flagged: () => [], sources: { firewall: async () => fw, posture: async () => null } });
  let fw = [{ name: "Public", enabled: true }];
  const a = mk();
  await a.collectNow();
  fw = [{ name: "Public", enabled: false }];
  now += 1000;
  await a.collectNow();
  a.stop();
  const b = mk();
  assert.equal(b.getState().events.length, 1);
  if (process.platform !== "win32") assert.equal(fs.statSync(path.join(d, "network-shield-history.json")).mode & 0o077, 0);
});

test("intervalos por perfil", () => {
  assert.equal(collectIntervalMs("balanced"), 60_000);
  assert.equal(collectIntervalMs("ultra-lite"), 300_000);
});

test("Linux: resolv.conf e proxy do ambiente; firewall fica indisponível", async () => {
  const rt = new NetworkShieldRuntime({ baseDir: dir(), platform: "linux", flagged: () => [], sources: { resolvConf: async () => "nameserver 10.0.0.1\n", proxyEnv: () => ({ https_proxy: "http://10.0.0.9:8080" }) } });
  await rt.collectNow();
  const s = rt.getState();
  assert.deepEqual(s.dns.servers, ["10.0.0.1"]);
  assert.equal(s.proxy.enabled, true);
  assert.equal(s.firewall.state, "unavailable");
});

test("Linux: o estado e o histórico só mostram o destino do proxy", async (t) => {
  const baseDir = dir();
  t.after(() => fs.rmSync(baseDir, { recursive: true, force: true }));
  const env = {};
  const rt = new NetworkShieldRuntime({
    baseDir, platform: "linux", flagged: () => [], sources: { proxyEnv: () => env },
  });
  await rt.collectNow();
  env.https_proxy = "http://fixture-user:fixture-password@proxy.example:8080/private?token=fixture#fragment";
  const events = await rt.collectNow();
  assert.deepEqual(rt.getState().proxy, { state: "ok", enabled: true, server: "proxy.example:8080" });
  assert.equal(events[0].kind, "proxy-enabled");
  assert.match(events[0].summary, /proxy\.example:8080/);
  assert.doesNotMatch(fs.readFileSync(path.join(baseDir, "network-shield-history.json"), "utf8"), /fixture|private|fragment/);

  env.https_proxy = "socks5h://fixture-user:fixture-password@[2001:db8::1]:1080";
  await rt.collectNow();
  assert.equal(rt.getState().proxy.server, "[2001:db8::1]:1080");

  env.https_proxy = "http://";
  await rt.collectNow();
  assert.deepEqual(rt.getState().proxy, { state: "ok", enabled: true });
});

test("arrancar duas vezes só arma um temporizador", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const baseDir = dir();
  t.after(() => fs.rmSync(baseDir, { recursive: true, force: true }));
  let reads = 0;
  const rt = new NetworkShieldRuntime({
    baseDir, platform: "win32", flagged: () => [],
    sources: { firewall: async () => { reads++; return null; } },
  });
  rt.start();
  rt.start();
  t.mock.timers.tick(1);
  rt.stop();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(reads, 1);
});

test("parar durante uma recolha impede a publicação e novas recolhas", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const baseDir = dir();
  t.after(() => fs.rmSync(baseDir, { recursive: true, force: true }));
  let release;
  const pending = new Promise((resolve) => { release = resolve; });
  let reads = 0;
  const rt = new NetworkShieldRuntime({
    baseDir, platform: "win32", flagged: () => [],
    sources: { firewall: () => { reads++; return pending; } },
  });

  rt.start();
  t.mock.timers.tick(1);
  assert.equal(reads, 1);
  rt.stop();
  release(null);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(rt.getState().cost.collections, 0);
  t.mock.timers.tick(120_000);
  assert.equal(reads, 1);
});

test("Linux: serviço de firewall ativo é lido, marcado como base 'service' e desligar o serviço é alteração", async () => {
  let fw = [{ name: "ufw", enabled: true }];
  const rt = new NetworkShieldRuntime({ baseDir: dir(), platform: "linux", flagged: () => [], sources: { firewall: async () => fw, resolvConf: async () => "nameserver 10.0.0.1\n", proxyEnv: () => ({}) } });
  await rt.collectNow();
  let s = rt.getState();
  assert.equal(s.firewall.state, "ok");
  assert.equal(s.firewall.basis, "service");
  assert.deepEqual(s.firewall.profiles, [{ name: "ufw", enabled: true }]);
  fw = null; // nenhum serviço ativo: indisponível, nunca "desligado"
  await rt.collectNow();
  s = rt.getState();
  assert.equal(s.firewall.state, "unavailable");
});
