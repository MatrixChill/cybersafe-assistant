#!/usr/bin/env node
// Inventário de origem dos recursos visuais versionados. Só lê.
// Classifica por evidência verificável: manifesto C2PA embutido, igualdade de
// SHA-256 com masters, script de derivação no repositório e capturas da própria
// aplicação. O que não tem evidência fica "por determinar"; nada é presumido.
// Uso: node scripts/visual-asset-inventory.mjs [--json]
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const EXT = /\.(png|jpe?g|svg|ico|icns|webp|gif|bmp|woff2?|ttf|otf)$/i;
const files = execFileSync("git", ["ls-files"], { encoding: "utf8" })
  .split("\n").filter((f) => EXT.test(f) && !/node_modules|\/test\/|fixtures/.test(f));

const sha = (buf) => createHash("sha256").update(buf).digest("hex");
const authorsOf = (file) => [...new Set(execFileSync("git", ["log", "--follow", "--format=%an", "--", file], { encoding: "utf8" }).split("\n").filter(Boolean))];
const firstCommit = (file) => execFileSync("git", ["log", "--follow", "--diff-filter=A", "--format=%h %ad", "--date=short", "--", file], { encoding: "utf8" }).trim().split("\n").pop();

function c2pa(buf) {
  const s = buf.toString("latin1");
  if (!s.includes("c2pa")) return null;
  const agent = /softwareAgent.{0,6}dname.([A-Za-z0-9 .-]{3,20})/.exec(s)?.[1]?.replace(/^[a-z](?=[A-Z])/, "") ?? null;
  const model = /gpt-image/.test(s) ? "gpt-image" : null;
  return { agent, model, trainedAlgorithmicMedia: s.includes("trainedAlgorithmicMedia") };
}

const rows = files.map((file) => {
  const buf = readFileSync(file);
  return { file, bytes: buf.length, sha256: sha(buf), c2pa: c2pa(buf), authors: authorsOf(file), added: firstCommit(file) };
});

// Hashes com proveniência C2PA: cópias idênticas herdam a mesma origem.
const generatedHashes = new Set(rows.filter((r) => r.c2pa?.trainedAlgorithmicMedia).map((r) => r.sha256));

for (const r of rows) {
  const f = r.file;
  if (r.c2pa?.trainedAlgorithmicMedia) {
    r.category = "original-ia";
    r.evidence = `C2PA embutido: gerado por ${r.c2pa.agent ?? "agente não legível"}${r.c2pa.model ? ` (${r.c2pa.model})` : ""}, trainedAlgorithmicMedia`;
  } else if (generatedHashes.has(r.sha256)) {
    r.category = "original-ia";
    r.evidence = "SHA-256 igual a um master com C2PA gpt-image";
  } else if (/^docs\/(setup-ui-|images\/|media\/)|^docs\/.*\.(png|jpe?g)$/i.test(f)) {
    r.category = "original-captura";
    r.evidence = "Captura ou arte de documentação do próprio CyberSafe";
  } else if (/^assets\/branding\/(generated|optimized)\/|^packages\/desktop\/build\/|^packages\/app\/public\/|^packages\/desktop\/src\//.test(f)) {
    r.category = "derivado-por-confirmar";
    r.evidence = "Derivado provável dos masters (scripts/generate-branding-derivatives.py, generate-assets.py); sem C2PA próprio nem igualdade de hash";
  } else {
    r.category = "por-determinar";
    r.evidence = "Sem metadados de origem, licença ou derivação comprovada";
  }
  r.thirdPartyContributors = r.authors.filter((a) => a !== "Caio Amorim");
}

if (process.argv.includes("--json")) {
  console.log(JSON.stringify({ schema: 1, generatedFrom: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(), total: rows.length, rows }, null, 1));
} else {
  const count = {};
  for (const r of rows) count[r.category] = (count[r.category] ?? 0) + 1;
  console.log(count);
  console.log("contribuidores além do mantenedor:", [...new Set(rows.flatMap((r) => r.thirdPartyContributors))]);
}
