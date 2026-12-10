import { test } from "node:test";
import assert from "node:assert/strict";
import { parseRegQuery, readUserProxy } from "../src/user-proxy.ts";

const H = "\r\nHKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Internet Settings\r\n";
test("sem proxy: ProxyEnable 0x0", () => {
  assert.deepEqual(parseRegQuery(H + "    ProxyEnable    REG_DWORD    0x0\r\n    MigrateProxy    REG_DWORD    0x1\r\n"), { state: "ok", enabled: false });
});
test("proxy manual e PAC (dados sintéticos)", () => {
  const on = parseRegQuery(H + "    ProxyEnable    REG_DWORD    0x1\r\n    ProxyServer    REG_SZ    127.0.0.1:8888\r\n");
  assert.deepEqual(on, { state: "ok", enabled: true, server: "127.0.0.1:8888" });
  const off = parseRegQuery(H + "    ProxyEnable    REG_DWORD    0x0\r\n    ProxyServer    REG_SZ    127.0.0.1:8888\r\n");
  assert.deepEqual(off, { state: "ok", enabled: false }, "servidor guardado mas desligado não conta");
  const pac = parseRegQuery(H + "    ProxyEnable    REG_DWORD    0x0\r\n    AutoConfigURL    REG_SZ    http://wpad.example.test/proxy.pac\r\n");
  assert.deepEqual(pac, { state: "ok", enabled: true, autoConfigUrl: "http://wpad.example.test/proxy.pac" });
});
test("saída vazia ou erro: indisponível; fora do Windows: não se aplica", async () => {
  assert.equal(parseRegQuery("").state, "unavailable");
  assert.equal((await readUserProxy("win32", (_f, _a, cb) => cb(new Error("x"), ""))).state, "unavailable");
  assert.equal((await readUserProxy("linux")).state, "not-applicable");
  let args;
  await readUserProxy("win32", (f, a, cb) => { args = [f, a]; cb(null, H + "    ProxyEnable    REG_DWORD    0x0\r\n"); });
  assert.ok(args[0].includes("System32") && args[0].toLowerCase().endsWith("reg.exe"), args[0]);
  assert.deepEqual(args[1].slice(0, 1), ["query"]);
});

import { createUserProxyWatcher } from "../src/user-proxy.ts";
test("proxy da conta: primeira leitura é referência; ativar, mudar e desativar geram eventos", () => {
  const w = createUserProxyWatcher();
  const off = { state: "ok", enabled: false };
  assert.equal(w.observe(off, 1).length, 0);
  assert.equal(w.observe({ state: "unavailable", enabled: false }, 2).length, 0, "indisponível não gera evento");
  let ev = w.observe({ state: "ok", enabled: true, server: "127.0.0.1:8080" }, 3);
  assert.equal(ev.at(-1).kind, "proxy-enabled"); assert.equal(ev.at(-1).severity, "warning");
  ev = w.observe({ state: "ok", enabled: true, server: "127.0.0.1:8080" }, 4);
  assert.equal(ev.length, 1, "leitura igual não repete o evento");
  ev = w.observe({ state: "ok", enabled: true, server: "10.0.0.9:3128" }, 5);
  assert.equal(ev.at(-1).kind, "proxy-changed");
  ev = w.observe(off, 6);
  assert.equal(ev.at(-1).kind, "proxy-disabled"); assert.equal(ev.at(-1).severity, "info");
  assert.equal(ev.length, 3);
});
test("proxy da conta: o histórico em memória tem limite", () => {
  const w = createUserProxyWatcher(2);
  w.observe({ state: "ok", enabled: false }, 0);
  for (let i = 1; i <= 6; i++) w.observe({ state: "ok", enabled: i % 2 === 1, server: "127.0.0.1:1" }, i);
  assert.equal(w.observe({ state: "ok", enabled: false }, 9).length, 2);
});
