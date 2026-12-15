import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { optimizeDetailText } from "../src/lib/optimizeDetailEn";

// Cada frase literal que o processo principal envia em `detail` tem tradução;
// se alguém acrescentar uma frase nova sem a traduzir, este teste falha.
const src = readFileSync(new URL("../../desktop/src/auto-optimize.ts", import.meta.url), "utf8");
const literais = [...src.matchAll(/detail: ([^\n]*)/g)]
  .flatMap((m) => [...m[1].matchAll(/"([^"]+\.)"/g)].map((x) => x[1]));

test("todas as frases literais de auto-optimize têm versão EN", () => {
  assert.ok(literais.length >= 15, `poucas frases encontradas: ${literais.length}`);
  for (const pt of literais) assert.notEqual(optimizeDetailText(pt, "en"), pt, `sem EN: ${pt}`);
});

test("frases dinâmicas e desconhecidas", () => {
  assert.equal(
    optimizeDetailText("As últimas verificações encontraram pouco; a próxima é daqui a até 4 dias.", "en"),
    "Recent checks found little; the next one is in up to 4 days.",
  );
  assert.equal(optimizeDetailText("EACCES: permission denied", "en"), "EACCES: permission denied");
  assert.equal(optimizeDetailText("Há muito pouco para limpar.", "pt-PT"), "Há muito pouco para limpar.");
});
