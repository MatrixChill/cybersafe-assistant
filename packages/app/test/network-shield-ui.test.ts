import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { NetworkShieldState } from "@cybersafe/shared-types";
import { networkShieldMatrixContext, coverageText, firewallSummary, proxySummary, eventAdvice } from "../src/lib/networkShieldPresentation";
import NetworkShieldPage from "../src/pages/NetworkShieldPage";

const base: NetworkShieldState = {
  coverage: { state: "complete", missing: [] },
  lastCollectedAt: 1_800_000_000_000,
  firewall: { state: "ok", profiles: [{ name: "Domain", enabled: true }, { name: "Public", enabled: true }] },
  dns: { state: "ok", servers: ["192.168.1.1"] },
  proxy: { state: "ok", enabled: false },
  connections: { state: "ok", perProcess: true, count: 12 },
  events: [],
  cost: { collections: 3, lastCollectMs: 40, maxCollectMs: 90 },
};

test("cobertura: sem serviço, sem leitura, completa, parcial e indisponível", () => {
  assert.equal(coverageText(null, false).title, "Sem ligação ao serviço");
  assert.equal(coverageText({ ...base, lastCollectedAt: null }, true).title, "Ainda sem leitura");
  assert.equal(coverageText(base, true).tone, "ok");
  const p = coverageText({ ...base, coverage: { state: "partial", missing: ["firewall", "connections-per-process"] } }, true);
  assert.equal(p.title, "Cobertura parcial");
  assert.match(p.detail, /estado do firewall, a que programa pertence cada ligação/);
  assert.equal(coverageText({ ...base, coverage: { state: "unavailable", missing: ["firewall", "dns", "proxy", "connections"] } }, true).title, "Sem dados de rede");
});

test("firewall e proxy em linguagem simples", () => {
  assert.deepEqual(firewallSummary(base), { text: "Ligado em todos os perfis", tone: "ok" });
  assert.equal(firewallSummary({ ...base, firewall: { state: "ok", profiles: [{ name: "Public", enabled: false }] } }).text, "Desligado em: Public");
  assert.deepEqual(firewallSummary({ ...base, firewall: { state: "ok", basis: "service", profiles: [{ name: "ufw", enabled: true }] } }), { text: "Serviço ativo (ufw); regras não verificadas sem privilégios", tone: "info" });
  assert.equal(firewallSummary({ ...base, firewall: { state: "unavailable", profiles: [] } }).text, "Indisponível");
  assert.equal(proxySummary(base).text, "Ligação direta, sem proxy");
  assert.equal(proxySummary({ ...base, proxy: { state: "ok", enabled: true, server: "10.0.0.5:3128" } }).text, "Proxy em 10.0.0.5:3128");
  assert.match(eventAdvice({ at: 1, kind: "flagged-process-connection", severity: "warning", summary: "" }), /Análise de Segurança/);
});

test("página renderiza sem serviço, sem inventar estado", () => {
  const html = renderToStaticMarkup(createElement(NetworkShieldPage, { serviceConnected: false }));
  assert.match(html, /Network Shield/);
  assert.match(html, /Sem ligação ao serviço/);
  assert.match(html, /Nada a registar/);
  assert.match(html, /Não vê o conteúdo do que envia ou recebe/);
  assert.doesNotMatch(html, /Cobertura completa/);
  assert.match(html, /Explicar com o MATRIX/);
});

test("MATRIX explica a cobertura sem repetir os destinos nem atribuir ataques", () => {
  const state: NetworkShieldState = {
    ...base,
    coverage: { state: "partial", missing: ["firewall"] },
    events: [{ at: 1, kind: "dns-changed", severity: "watch", summary: "PRIVATE_FIXTURE" }],
  };
  const explanation = networkShieldMatrixContext(state, true);
  assert.match(explanation.title, /Cobertura parcial/);
  assert.match(explanation.detail, /firewall.*1 registo apresentado.*confirmar um ataque/);
  assert.doesNotMatch(JSON.stringify(explanation), /PRIVATE_FIXTURE|192\.168/);
  assert.doesNotMatch(JSON.stringify(networkShieldMatrixContext(state, false)), /1 registo apresentado/);
});

test("proxy da conta: só aparece quando se aplica", async () => {
  const { userProxySummary } = await import("../src/lib/networkShieldPresentation");
  assert.equal(userProxySummary(base), null);
  assert.equal(userProxySummary({ ...base, userProxy: { state: "not-applicable", enabled: false } }), null);
  assert.deepEqual(userProxySummary({ ...base, userProxy: { state: "ok", enabled: false } }), { text: "Sem proxy", tone: "ok" });
  assert.equal(userProxySummary({ ...base, userProxy: { state: "ok", enabled: true, server: "127.0.0.1:8888" } })?.text, "Proxy em 127.0.0.1:8888");
  assert.match(userProxySummary({ ...base, userProxy: { state: "ok", enabled: true, autoConfigUrl: "http://wpad/proxy.pac" } })?.text ?? "", /Configuração automática/);
  assert.equal(userProxySummary({ ...base, userProxy: { state: "unavailable", enabled: false } })?.text, "Indisponível");
});

test("notificações: só novas, a partir da gravidade escolhida, nunca duas vezes", async () => {
  const { eventsToNotify } = await import("../src/lib/networkShieldPresentation");
  const ev = (at: number, severity: "info" | "watch" | "warning") => ({ at, kind: "dns-changed" as const, severity, summary: `e${at}` });
  const seen = new Set<string>();
  assert.deepEqual(eventsToNotify([ev(1, "info"), ev(2, "watch"), ev(3, "warning")], seen, "warning").map((e) => e.at), [3]);
  assert.deepEqual(eventsToNotify([ev(3, "warning"), ev(4, "watch")], seen, "watch").map((e) => e.at), [4], "o 3 já foi visto");
  assert.deepEqual(eventsToNotify([ev(5, "warning")], seen, "off"), []);
  assert.deepEqual(eventsToNotify([ev(5, "warning")], seen, "warning"), [], "visto mesmo com notificações desligadas");
});
