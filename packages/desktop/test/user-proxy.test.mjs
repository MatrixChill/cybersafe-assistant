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
