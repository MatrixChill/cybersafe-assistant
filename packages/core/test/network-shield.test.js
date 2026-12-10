import { test } from "node:test";
import assert from "node:assert/strict";
import { diffPosture, correlateFlagged, networkCoverage, NetworkEventHistory } from "../dist/network-shield.js";

const snap = (o = {}) => ({
  at: 1000,
  firewall: { state: "ok", profiles: [{ name: "Domain", enabled: true }, { name: "Private", enabled: true }, { name: "Public", enabled: true }] },
  dns: { state: "ok", servers: ["192.168.1.1"] },
  proxy: { state: "ok", enabled: false },
  connections: { state: "ok", perProcess: true, items: [] },
  ...o,
});

test("perfil de firewall desligado gera aviso; ligado gera informação", () => {
  const off = snap({ at: 2000, firewall: { state: "ok", profiles: [{ name: "Public", enabled: false }] } });
  const ev = diffPosture(snap(), off);
  assert.deepEqual(ev.map((e) => [e.kind, e.severity]), [["firewall-profile-off", "warning"]]);
  assert.equal(diffPosture(off, snap())[0].kind, "firewall-profile-on");
});

test("mudança de DNS e ordem/maiúsculas diferentes", () => {
  assert.equal(diffPosture(snap(), snap({ dns: { state: "ok", servers: ["192.168.1.1 "] } })).length, 0);
  const ev = diffPosture(snap(), snap({ dns: { state: "ok", servers: ["203.0.113.9"] } }));
  assert.equal(ev[0].kind, "dns-changed");
  assert.match(ev[0].summary, /192\.168\.1\.1 → 203\.0\.113\.9/);
});

test("proxy ativado, mudado e desativado", () => {
  const on = snap({ proxy: { state: "ok", enabled: true, server: "127.0.0.1:8888" } });
  assert.equal(diffPosture(snap(), on)[0].kind, "proxy-enabled");
  assert.equal(diffPosture(on, snap({ proxy: { state: "ok", enabled: true, server: "10.0.0.5:3128" } }))[0].kind, "proxy-changed");
  assert.equal(diffPosture(on, snap())[0].kind, "proxy-disabled");
});

test("fonte indisponível não inventa alterações", () => {
  const u = snap({ dns: { state: "unavailable", servers: [] }, proxy: { state: "unavailable", enabled: true } });
  assert.equal(diffPosture(snap(), u).length, 0);
  assert.equal(diffPosture(u, snap()).length, 0);
});

test("cobertura indica as fontes em falta", () => {
  assert.deepEqual(networkCoverage(snap()), { state: "complete", missing: [] });
  const p = networkCoverage(snap({ connections: { state: "ok", perProcess: false, items: [] } }));
  assert.equal(p.state, "partial");
  assert.deepEqual(p.missing, ["connections-per-process"]);
  const all = networkCoverage(snap({ firewall: { state: "unavailable", profiles: [] }, dns: { state: "unavailable", servers: [] }, proxy: { state: "unavailable", enabled: false }, connections: { state: "unavailable", perProcess: false, items: [] } }));
  assert.equal(all.state, "unavailable");
});

const flagged = [{ pid: 42, identity: "42@900", processPath: "C:\\Users\\demo\\AppData\\Local\\Temp\\x.exe", verdict: "likely-stealer", lastSeenAt: 10_000 }];
const conn = (o = {}) => ({ processPid: 42, processName: "x", remoteAddress: "203.0.113.7", remotePort: 443, direction: "outbound", observedAt: "", ...o });

test("ligação de processo sinalizado é atribuída com PID, nome e janela", () => {
  const ev = correlateFlagged([conn(), conn()], flagged, 20_000);
  assert.equal(ev.length, 1);
  assert.equal(ev[0].processIdentity, "42@900");
  assert.equal(ev[0].severity, "warning");
});

test("PID reutilizado por outro programa não herda a suspeita", () => {
  assert.equal(correlateFlagged([conn({ processName: "chrome" })], flagged, 20_000).length, 0);
  assert.equal(correlateFlagged([conn({ processName: undefined })], flagged, 20_000).length, 0);
  assert.equal(correlateFlagged([conn()], flagged, 10_000 + 11 * 60_000).length, 0);
  assert.equal(correlateFlagged([conn({ direction: "inbound" })], flagged, 20_000).length, 0);
});

test("histórico limitado em número e idade, sem repetir o mesmo evento na mesma hora", () => {
  const h = new NetworkEventHistory(3, 1000);
  const e = (at, s) => ({ at, kind: "dns-changed", severity: "watch", summary: s });
  assert.equal(h.add([e(1, "a"), e(2, "a")], 2).length, 1);
  h.add([e(3, "b"), e(4, "c"), e(5, "d")], 5);
  assert.equal(h.list().length, 3);
  h.add([], 2000);
  assert.equal(h.list().length, 0);
  h.load([{ at: 1, kind: "x", summary: "ok" }, { bad: true }, null]);
  assert.equal(h.list().length, 1);
});

import { parseWinHttpSettings, cleanDnsServers, parseResolvConf } from "../dist/network-shield.js";

test("WinHttpSettings: acesso direto, proxy definido e formato inválido", () => {
  assert.deepEqual(parseWinHttpSettings([24,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0,0,0,0,0]), { enabled: false });
  assert.deepEqual(parseWinHttpSettings(null), { enabled: false });
  const host = [..."10.0.0.5:3128"].map((c) => c.charCodeAt(0));
  assert.deepEqual(parseWinHttpSettings([24,0,0,0,0,0,0,0,3,0,0,0,host.length,0,0,0,...host,0,0,0,0]), { enabled: true, server: "10.0.0.5:3128" });
  assert.equal(parseWinHttpSettings([24,0,0,0]), null);
  assert.equal(parseWinHttpSettings([24,0,0,0,0,0,0,0,3,0,0,0,200,0,0,0,65]), null);
});

test("DNS: ignora marcadores do Windows e repetições; resolv.conf", () => {
  assert.deepEqual(cleanDnsServers(["fec0:0:0:ffff::1", "fec0:0:0:ffff::2", "192.168.1.1", "192.168.1.1", 5]), ["192.168.1.1"]);
  assert.deepEqual(parseResolvConf("# x\nnameserver 10.255.255.254\nsearch lan\nnameserver 1.1.1.1\n"), ["1.1.1.1", "10.255.255.254"]);
});

test("firewall Linux: só gestores ativos; nenhum ativo é indisponível", async () => {
  const { linuxFirewallFromSystemctl } = await import("../dist/index.js");
  assert.deepEqual(linuxFirewallFromSystemctl("inactive\nactive\ninactive\ninactive\n"), [{ name: "ufw", enabled: true }]);
  assert.deepEqual(linuxFirewallFromSystemctl("active\ninactive\nactive\ninactive\n"), [{ name: "firewalld", enabled: true }, { name: "nftables", enabled: true }]);
  assert.equal(linuxFirewallFromSystemctl("inactive\ninactive\ninactive\ninactive\n"), null);
  assert.equal(linuxFirewallFromSystemctl("inactive\n"), null, "saída incompleta não é interpretada");
});
