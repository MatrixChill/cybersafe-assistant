// Gera as páginas estáticas do site a partir de pages.mjs (português) e pages.en.mjs (inglês).
// Sem dependências. Uso: node website/build.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as PT from './pages.mjs';
import * as EN from './pages.en.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

// Textos da moldura (cabeçalho, rodapé) em cada língua.
const LOCALES = {
  pt: {
    mod: PT, dir: '', up: '', html: 'pt-PT', og: 'pt_PT', other: 'en', otherDir: 'en/', otherHtml: 'en', otherLabel: 'English',
    home: 'CyberSafe Assistant: segurança local e de código aberto', skip: 'Saltar para o conteúdo', crumbs: 'Localização', start: 'Início',
    main: 'Principal', menu: 'Menu', download: 'Transferir', langLabel: 'Ler em inglês',
    about: 'Projeto independente e de código aberto, com licença MIT. Não substitui um antivírus certificado.',
    cookies: 'Este site não usa cookies nem ferramentas de análise.',
    fx: ['Efeitos visuais', 'Completos', 'Equilibrados', 'Leves', 'Parar animações'],
  },
  en: {
    mod: EN, dir: 'en/', up: '../', html: 'en', og: 'en_GB', other: 'pt', otherDir: '', otherHtml: 'pt-PT', otherLabel: 'Português',
    home: 'CyberSafe Assistant: local, open-source security', skip: 'Skip to content', crumbs: 'Breadcrumb', start: 'Home',
    main: 'Main', menu: 'Menu', download: 'Download', langLabel: 'Ler em português',
    about: 'Independent, open-source project under the MIT licence. It does not replace a certified antivirus.',
    cookies: 'This site uses no cookies and no analytics.',
    fx: ['Visual effects', 'Full', 'Balanced', 'Light', 'Stop animations'],
  },
};

// Dados estruturados só com factos verificáveis: sem classificações, preços ou URL de produção.
const jsonLd = JSON.stringify({
  '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: 'CyberSafe Assistant',
  applicationCategory: 'SecurityApplication', operatingSystem: 'Windows, Arch Linux',
  license: 'https://opensource.org/licenses/MIT', codeRepository: PT.REPO, isAccessibleForFree: true,
});

// As páginas inglesas vivem em en/: os recursos partilhados sobem um nível.
const rebase = (html, up) => (up ? html.replace(/(src|href|srcset)="(assets\/|style\.css|site\.js)/g, `$1="${up}$2`) : html);

function layout(L, page) {
  const { NAV, FOOTER } = L.mod;
  const nav = NAV.map(([file, label]) => `<a href="${file}"${file === page.file ? ' aria-current="page"' : ''}>${label}</a>`).join('');
  const cols = FOOTER.map(([title, links]) => `<div><h2>${title}</h2><ul>${links.map(([href, label]) => `<li><a href="${href}">${label}</a></li>`).join('')}</ul></div>`).join('');
  const crumbs = page.file === 'index.html' || page.file === '404.html' ? '' :
    `<nav aria-label="${L.crumbs}"><ol class="crumbs"><li><a href="index.html">${L.start}</a></li><li aria-current="page">${esc(page.title)}</li></ol></nav>\n`;
  const self = `${L.dir}${page.file}`, twin = `${L.otherDir}${page.file}`;
  const alt = page.file === '404.html' ? '' :
    `<link rel="alternate" hreflang="${L.html}" href="${L.up}${self}">\n<link rel="alternate" hreflang="${L.otherHtml}" href="${L.up}${twin}">\n<link rel="alternate" hreflang="x-default" href="${L.up}${page.file}">\n`;
  const head = page.file === 'index.html'
    ? `<link rel="preload" as="image" href="assets/symbol-256.webp" type="image/webp">\n<script type="application/ld+json">${jsonLd}</script>\n`
    : page.file === '404.html' ? '<meta name="robots" content="noindex">\n' : '';
  const langLink = `<a class="lang" href="${L.up}${twin}" hreflang="${L.otherHtml}" lang="${L.otherHtml}" title="${L.langLabel}">${L.otherLabel}</a>`;
  return rebase(`<!doctype html>
<html lang="${L.html}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${page.file === 'index.html' ? L.home : `${esc(page.title)} · CyberSafe Assistant`}</title>
<meta name="description" content="${esc(page.description)}">
<meta name="theme-color" content="#04080b">
<meta property="og:type" content="website">
<meta property="og:site_name" content="CyberSafe Assistant">
<meta property="og:locale" content="${L.og}">
<meta property="og:locale:alternate" content="${LOCALES[L.other].og}">
<meta property="og:title" content="${esc(page.title)}">
<meta property="og:description" content="${esc(page.description)}">
<meta property="og:image" content="assets/og-cybersafe.png">
<meta name="twitter:card" content="summary_large_image">
${alt}<link rel="icon" href="assets/favicon-tile-32.png" sizes="32x32">
<link rel="apple-touch-icon" href="assets/icon-256.png">
<link rel="stylesheet" href="style.css">
${head}<script>document.documentElement.classList.add('js')</script>
</head>
<body>
<a class="skip" href="#conteudo">${L.skip}</a>
<header class="top">
  <a class="brand" href="index.html"><img src="assets/symbol-128.webp" alt="" width="30" height="30"> CyberSafe</a>
  <button class="menu" type="button" aria-expanded="false" aria-controls="menu-principal">${L.menu}</button>
  <nav id="menu-principal" aria-label="${L.main}">${nav}${langLink}<a class="nav-cta" href="downloads.html"${page.file === 'downloads.html' ? ' aria-current="page"' : ''}>${L.download}</a></nav>
</header>
<main id="conteudo" tabindex="-1">
${crumbs}${page.body.trim()}
</main>
<footer>
  <div class="foot">
    <div class="about"><a class="brand" href="index.html"><img src="assets/symbol-128.webp" alt="" width="30" height="30" loading="lazy"> CyberSafe Assistant</a>
      <p>${L.about}</p></div>
    ${cols}
    <div class="fine">
      <p>${L.cookies} ${langLink}</p>
      <div class="fx-picker" hidden><span id="fx-label">${L.fx[0]}</span>
        <div class="seg" role="group" aria-labelledby="fx-label">
          <button type="button" data-fx="cinematic" aria-pressed="false">${L.fx[1]}</button>
          <button type="button" data-fx="balanced" aria-pressed="false">${L.fx[2]}</button>
          <button type="button" data-fx="lite" aria-pressed="false">${L.fx[3]}</button>
        </div>
        <button type="button" class="btn btn-ghost btn-small" data-motion-toggle aria-pressed="false">${L.fx[4]}</button>
      </div>
    </div>
  </div>
</footer>
<script src="site.js" defer></script>
</body>
</html>
`, L.up);
}

let count = 0;
for (const L of Object.values(LOCALES)) {
  mkdirSync(join(here, L.dir), { recursive: true });
  for (const page of L.mod.PAGES) { writeFileSync(join(here, L.dir, page.file), layout(L, page)); count++; }
}
writeFileSync(join(here, 'robots.txt'), 'User-agent: *\nAllow: /\nDisallow: /404.html\nDisallow: /en/404.html\n');
console.log(`${count} páginas geradas (pt e en).`);
