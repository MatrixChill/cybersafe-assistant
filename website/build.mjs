// Gera as páginas estáticas do site a partir de pages.mjs. Sem dependências.
// Uso: node website/build.mjs
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NAV, PAGES } from './pages.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

function layout(page) {
  const nav = NAV.map(([file, label]) => `<a href="${file}"${file === page.file ? ' aria-current="page"' : ''}>${label}</a>`).join('');
  return `<!doctype html>
<html lang="pt-PT">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(page.title)} · CyberSafe Assistant</title>
<meta name="description" content="${esc(page.description)}">
<link rel="icon" href="assets/favicon-tile-32.png">
<link rel="stylesheet" href="style.css">
</head>
<body>
<a class="skip" href="#conteudo">Saltar para o conteúdo</a>
<header class="top">
  <a class="brand" href="index.html"><img src="assets/icon-256.png" alt="" width="32" height="32"> CyberSafe</a>
  <button class="menu" type="button" aria-expanded="false" aria-controls="menu-principal">Menu</button>
  <nav id="menu-principal" aria-label="Principal">${nav}</nav>
</header>
<main id="conteudo">
${page.body.trim()}
</main>
<footer>
  <p>CyberSafe Assistant · Licença MIT · Projeto independente · <a href="changelog.html">Changelog</a> · <a href="educacao.html">Educação</a> · <a href="empresas.html">Empresas</a> · <a href="privacidade.html">Privacidade</a> · <a href="https://github.com/MatrixChill/cybersafe-assistant">GitHub</a></p>
</footer>
<script src="site.js" defer></script>
</body>
</html>
`;
}

for (const page of PAGES) writeFileSync(join(here, page.file), layout(page));
console.log(`${PAGES.length} páginas geradas.`);
