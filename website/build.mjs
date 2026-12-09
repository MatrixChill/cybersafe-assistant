// Gera as páginas estáticas do site a partir de pages.mjs. Sem dependências.
// Uso: node website/build.mjs
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NAV, PAGES, FOOTER, REPO } from './pages.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

// Dados estruturados só com factos verificáveis: sem classificações, preços ou URL de produção.
const jsonLd = JSON.stringify({
  '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: 'CyberSafe Assistant',
  applicationCategory: 'SecurityApplication', operatingSystem: 'Windows, Arch Linux',
  license: 'https://opensource.org/licenses/MIT', codeRepository: REPO, isAccessibleForFree: true,
});

function layout(page) {
  const nav = NAV.map(([file, label]) => `<a href="${file}"${file === page.file ? ' aria-current="page"' : ''}>${label}</a>`).join('');
  const cols = FOOTER.map(([title, links]) => `<div><h2>${title}</h2><ul>${links.map(([href, label]) => `<li><a href="${href}">${label}</a></li>`).join('')}</ul></div>`).join('');
  const crumbs = page.file === 'index.html' || page.file === '404.html' ? '' :
    `<nav aria-label="Localização"><ol class="crumbs"><li><a href="index.html">Início</a></li><li aria-current="page">${esc(page.title)}</li></ol></nav>\n`;
  const head = page.file === 'index.html'
    ? `<link rel="preload" as="image" href="assets/symbol-256.webp" type="image/webp">\n<script type="application/ld+json">${jsonLd}</script>\n`
    : page.file === '404.html' ? '<meta name="robots" content="noindex">\n' : '';
  return `<!doctype html>
<html lang="pt-PT">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${page.file === 'index.html' ? 'CyberSafe Assistant: segurança local e de código aberto' : `${esc(page.title)} · CyberSafe Assistant`}</title>
<meta name="description" content="${esc(page.description)}">
<meta name="theme-color" content="#04080b">
<meta property="og:type" content="website">
<meta property="og:site_name" content="CyberSafe Assistant">
<meta property="og:locale" content="pt_PT">
<meta property="og:title" content="${esc(page.title)}">
<meta property="og:description" content="${esc(page.description)}">
<meta property="og:image" content="assets/og-cybersafe.png">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="assets/favicon-tile-32.png" sizes="32x32">
<link rel="apple-touch-icon" href="assets/icon-256.png">
<link rel="stylesheet" href="style.css">
${head}<script>document.documentElement.classList.add('js')</script>
</head>
<body>
<a class="skip" href="#conteudo">Saltar para o conteúdo</a>
<header class="top">
  <a class="brand" href="index.html"><img src="assets/symbol-128.webp" alt="" width="30" height="30"> CyberSafe</a>
  <button class="menu" type="button" aria-expanded="false" aria-controls="menu-principal">Menu</button>
  <nav id="menu-principal" aria-label="Principal">${nav}<a class="nav-cta" href="downloads.html"${page.file === 'downloads.html' ? ' aria-current="page"' : ''}>Transferir</a></nav>
</header>
<main id="conteudo" tabindex="-1">
${crumbs}${page.body.trim()}
</main>
<footer>
  <div class="foot">
    <div class="about"><a class="brand" href="index.html"><img src="assets/symbol-128.webp" alt="" width="30" height="30" loading="lazy"> CyberSafe Assistant</a>
      <p>Projeto independente e de código aberto, com licença MIT. Não substitui um antivírus certificado.</p></div>
    ${cols}
    <div class="fine">
      <p>Este site não usa cookies nem ferramentas de análise.</p>
      <div class="fx-picker" hidden><span id="fx-label">Efeitos visuais</span>
        <div class="seg" role="group" aria-labelledby="fx-label">
          <button type="button" data-fx="cinematic" aria-pressed="false">Completos</button>
          <button type="button" data-fx="balanced" aria-pressed="false">Equilibrados</button>
          <button type="button" data-fx="lite" aria-pressed="false">Leves</button>
        </div>
        <button type="button" class="btn btn-ghost btn-small" data-motion-toggle aria-pressed="false">Parar animações</button>
      </div>
    </div>
  </div>
</footer>
<script src="site.js" defer></script>
</body>
</html>
`;
}

for (const page of PAGES) writeFileSync(join(here, page.file), layout(page));
writeFileSync(join(here, 'robots.txt'), 'User-agent: *\nAllow: /\nDisallow: /404.html\n');
console.log(`${PAGES.length} páginas geradas.`);
