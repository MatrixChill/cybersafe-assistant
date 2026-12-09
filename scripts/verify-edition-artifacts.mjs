#!/usr/bin/env node
// Verifica, sobre os bundles já compilados, que a edição tem (ou não tem) o
// adaptador público de reputação. Uso:
//   CYBERSAFE_EDITION=professional node scripts/verify-edition-artifacts.mjs [dir...]
// Sem diretórios, verifica packages/app/dist, packages/desktop/dist,
// packages/core/dist e packages/service/dist.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';
import { resolveEdition } from './edition.mjs';

const { edition, publicReputationAdapter } = resolveEdition();
const dirs = process.argv.slice(2).length ? process.argv.slice(2) : ['packages/app/dist', 'packages/desktop/dist', 'packages/core/dist', 'packages/service/dist'];
// Marcadores do adaptador: endpoint, cabeçalho da chave, canais IPC de
// configuração e o cliente antigo. "VirusTotal/yara" (projeto YARA) não conta.
const MARKERS = [/virustotal\.com/i, /x-apikey/i, /reputation:(save|enable|verify|lookup|status|clear|open)/, /VirusTotalClient/];
const TEXT = new Set(['.js', '.cjs', '.mjs', '.html', '.json', '.css', '.map', '.d.ts', '.ts', '.txt']);

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* walk(p); else if (TEXT.has(extname(p))) yield p;
  }
}

const hits = [];
for (const d of dirs) {
  for (const file of walk(d)) {
    const text = readFileSync(file, 'utf8');
    for (const m of MARKERS) if (m.test(text)) hits.push(`${file}: ${m}`);
  }
}
if (!publicReputationAdapter && hits.length) {
  console.error(`Edição ${edition}: o adaptador público de reputação apareceu nos artefactos:\n${hits.join('\n')}`);
  process.exit(1);
}
if (publicReputationAdapter && !(hits.some((h) => h.includes('reputation:')) && hits.some((h) => h.includes('virustotal')))) {
  console.error(`Edição ${edition}: o adaptador de reputação devia estar presente e não foi encontrado.`);
  process.exit(1);
}
console.log(`Edição ${edition}: ${publicReputationAdapter ? 'adaptador presente' : 'sem adaptador público'} (${hits.length} marcadores em ${dirs.length} diretórios).`);
