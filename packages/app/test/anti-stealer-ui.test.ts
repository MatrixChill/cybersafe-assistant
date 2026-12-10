import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { AntiStealerFindingView, AntiStealerState } from "@cybersafe/shared-types";
import { antiStealerMatrixContext, findingLevel, recommendations, coverageSummary, LEVEL_META } from "../src/lib/antiStealerPresentation";
import AntiStealerPage from "../src/pages/AntiStealerPage";

// Fixtures sintéticas: nenhum caminho real, nenhum conteúdo de credenciais.
const f = (over: Partial<AntiStealerFindingView>): AntiStealerFindingView => ({
  at: 0, processPath: "C:\\Users\\demo\\Downloads\\x.exe", verdict: "watch", stage: "observed", score: 15,
  categories: ["browser-passwords"], coverage: "complete", reasons: [], ...over,
});

test("os quatro níveis de achado não se confundem", () => {
  assert.equal(findingLevel(f({})), "observed");
  assert.equal(findingLevel(f({ verdict: "suspicious", stage: "inferred" })), "inferred");
  assert.equal(findingLevel(f({ verdict: "likely-stealer", stage: "inferred" })), "suspicious");
  assert.equal(findingLevel(f({ verdict: "likely-stealer", stage: "confirmed" })), "confirmed");
});

test("só a deteção confirmada usa o tom de perigo", () => {
  const danger = Object.entries(LEVEL_META).filter(([, m]) => m.tone === "danger").map(([k]) => k);
  assert.deepEqual(danger, ["confirmed"]);
});

test("observação isolada não pede ações de resposta a incidentes", () => {
  const r = recommendations(f({}));
  assert.equal(r.length, 1);
  assert.match(r[0], /Não é preciso fazer nada/);
  const s = recommendations(f({ verdict: "likely-stealer", stage: "inferred", categories: ["developer-secrets"], coverage: "partial" }));
  assert.ok(s.some((x) => x.includes("SSH")));
  assert.ok(s.some((x) => x.includes("parcial")));
});

test("cobertura: monitor indisponível nunca aparece como cobertura completa", () => {
  const base: AntiStealerState = { platform: "win32", eventsObserved: 0, findings: [], monitor: { state: "unavailable", detail: "Sem permissões.", lostEvents: 0, queueDropped: 0, duplicates: 0, restarts: 0, lastEventAt: null, unidentified: 0 } };
  assert.equal(coverageSummary(base).level, "unavailable");
  assert.equal(coverageSummary({ ...base, monitor: { ...base.monitor, state: "partial", detail: "x" } }).level, "partial");
  assert.equal(coverageSummary({ ...base, monitor: { ...base.monitor, state: "active" } }).level, "ok");
  assert.equal(coverageSummary(null).level, "unavailable");
});

test("a página renderiza sem serviço e diz que nada está a ser observado", () => {
  const html = renderToStaticMarkup(createElement(AntiStealerPage, { serviceConnected: false }));
  assert.match(html, /Anti-Stealer/);
  assert.match(html, /Serviço desligado/);
  assert.match(html, /ausência de achados não significa que nada aconteceu/);
  assert.match(html, /Explicar com o MATRIX/);
});

test("MATRIX limita a explicação a contagens e distingue perdas de deteções", () => {
  const state: AntiStealerState = {
    platform: "win32", eventsObserved: 7,
    findings: [f({}), f({ stage: "confirmed" })],
    monitor: { state: "partial", detail: "PRIVATE_FIXTURE", lostEvents: 2, queueDropped: 3, duplicates: 0, restarts: 0, lastEventAt: null, unidentified: 0 },
  };
  const explanation = antiStealerMatrixContext(state, true);
  assert.match(explanation.title, /cobertura parcial/i);
  assert.match(explanation.detail, /7 acessos.*1 deteção confirmada.*2 eventos perdidos.*3 descartados/);
  assert.doesNotMatch(JSON.stringify(explanation), /PRIVATE_FIXTURE|Downloads/);
  assert.doesNotMatch(JSON.stringify(antiStealerMatrixContext(state, false)), /7 acessos|deteção confirmada/);
});

test("filtros são botões de alternância, não separadores sem painel", () => {
  const html = renderToStaticMarkup(createElement(AntiStealerPage, { serviceConnected: false }));
  assert.match(html, /role="group" aria-label="Filtrar achados"/);
  assert.match(html, /aria-pressed="true"[^>]*>Todos</);
  assert.doesNotMatch(html, /role="tab"/);
});
