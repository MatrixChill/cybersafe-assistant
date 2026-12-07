#!/usr/bin/env node
// Digest determinístico de diretórios de build (ficheiros ordenados por caminho
// relativo POSIX, SHA-256 de cada um, depois SHA-256 da lista). Só lê.
// Uso: node scripts/build-output-digest.mjs <dir> [<dir>...]
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, lstatSync } from "node:fs";
import path from "node:path";

export function digestDirectory(root) {
  const entries = [];
  (function walk(dir) {
    for (const name of readdirSync(dir)) {
      const full = path.join(dir, name);
      const stat = lstatSync(full);
      if (stat.isSymbolicLink()) throw new Error(`link recusado: ${full}`);
      if (stat.isDirectory()) walk(full);
      else entries.push([path.relative(root, full).split(path.sep).join("/"), full]);
    }
  })(root);
  entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const lines = entries.map(([rel, full]) => `${createHash("sha256").update(readFileSync(full)).digest("hex")}  ${rel}`);
  return { files: lines.length, sha256: createHash("sha256").update(lines.join("\n")).digest("hex"), lines };
}

const dirs = process.argv.slice(2);
if (dirs.length === 0) {
  console.error("Uso: node scripts/build-output-digest.mjs <dir> [<dir>...]");
  process.exit(2);
}
console.log("| Diretório | Ficheiros | SHA-256 |\n|---|---|---|");
for (const dir of dirs) {
  const { files, sha256 } = digestDirectory(path.resolve(dir));
  console.log(`| ${dir} | ${files} | \`${sha256}\` |`);
}
