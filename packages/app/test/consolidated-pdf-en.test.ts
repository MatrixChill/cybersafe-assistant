import { test } from "node:test";
import assert from "node:assert/strict";
import { buildConsolidatedScanReport } from "../src/lib/consolidatedScanReport";
import { generateConsolidatedPdfHtml } from "../src/components/consolidatedPdfTemplate";

const entry = { id: "s1", type: "quick", status: "completed", startedAt: "2026-12-01T10:00:00Z", endedAt: "2026-12-01T10:01:00Z", durationMs: 60000, filesConsidered: 10, filesAnalyzed: 9, threatsFound: 0, filesInconclusive: 0 } as any;

test("PDF consolidado em EN: lang, títulos e nota de limites", () => {
  const r = buildConsolidatedScanReport([entry], { language: "en" });
  const html = generateConsolidatedPdfHtml(r, "en");
  assert.match(html, /<html lang="en">/);
  assert.match(html, /Executive Summary/);
  assert.match(html, /<title>CyberSafe Assistant — Consolidated Security Report<\/title>/);
  assert.match(html, /content: "Page " counter\(page\) " of " counter\(pages\);/);
  assert.match(html, /not an absolute guarantee/);
  assert.match(r.summaryText, /^Consolidated report of 1 scan/);
  assert.doesNotMatch(html.replace(/<!--[\s\S]*?-->|\/\*[\s\S]*?\*\//g, ""), /Resumo Executivo|Cronologia|Página/);
});

test("PDF consolidado mantém PT-PT por omissão", () => {
  const html = generateConsolidatedPdfHtml(buildConsolidatedScanReport([entry]));
  assert.match(html, /<html lang="pt-PT">/);
  assert.match(html, /Resumo Executivo/);
  assert.match(html, /content: "Página " counter\(page\) " de " counter\(pages\);/);
});
