import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'url'
import path from 'path'
import fs from 'fs'
import { execFileSync, execSync } from 'child_process'
import { resolveEdition } from '../../scripts/edition.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const { publicReputationAdapter } = resolveEdition()

// Edições sem adaptador público: a secção de reputação é trocada por um
// componente vazio, para o texto e a lógica do adaptador não entrarem no bundle.
function editionReputation(): Plugin {
  return {
    name: 'cybersafe-edition-reputation',
    enforce: 'pre',
    resolveId(source) {
      if (publicReputationAdapter) return null
      if (source === '../components/ReputationSection') return path.resolve(__dirname, 'src/components/ReputationSection.excluded.tsx')
      return null
    },
  }
}

// ── CSP: o HTML é o único veículo que chega a file:// ─────────────────────
// O renderer empacotado abre por loadFile(file://), onde um header de resposta
// não é aplicado. A política de PRODUÇÃO vive no meta do index.html; aqui só se
// deriva a variante de DEV a partir dessa mesma string — nunca uma segunda
// política escrita à mão que possa divergir. O que se relaxa é exatamente o que
// o Vite HMR exige: o preâmbulo inline do react-refresh e o websocket.
const productionHtml = fs.readFileSync(path.resolve(__dirname, 'index.html'), 'utf8')
const productionCsp = /<meta http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(productionHtml)?.[1]
if (!productionCsp) throw new Error('CSP meta ausente em index.html: a entrega em file:// ficaria sem política')
const devCsp = productionCsp
  .replace("script-src 'self'", "script-src 'self' 'unsafe-inline'")
  .replace("connect-src", "connect-src ws://localhost:5173 ws://127.0.0.1:5173")

/** Só em `serve`: troca o meta de produção pela variante derivada para o HMR. */
function cspDevPolicy(): Plugin {
  return {
    name: 'cybersafe-csp-dev',
    apply: 'serve',
    transformIndexHtml(html) {
      return html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, `<meta http-equiv="Content-Security-Policy" content="${devCsp}" />`)
    },
  }
}

// Identidade REAL do build (P0-7): versao do renderer + carimbo de compilacao + commit.
// Fonte canónica: product-version.json (raiz). FALHA FECHADO se inválida/ilegível.
// package.json do workspace é apenas fallback de desenvolvimento.
const pvPath = path.resolve(__dirname, '../../product-version.json')
const pv = JSON.parse(fs.readFileSync(pvPath, 'utf8'))
if (!pv || typeof pv.version !== 'string' || !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?$/.test(pv.version)) throw new Error('product-version.json inválido')
const appVersion = pv.version
const candidateVersion = process.env.CYBERSAFE_BUILD_VERSION?.trim()
if (candidateVersion && candidateVersion !== appVersion) throw new Error('Override diverge de product-version.json')
let gitCommit = 'desconhecido'
try { gitCommit = execSync('git rev-parse --short HEAD', { cwd: __dirname, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() || gitCommit } catch { /* fora de git */ }
let gitSourceState: 'modified' | 'clean' | 'unknown' = 'unknown'
try { gitSourceState = execSync('git status --porcelain --untracked-files=normal', { cwd: __dirname, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() ? 'modified' : 'clean' } catch { /* estado nao verificado */ }
function rendererDate(): Date {
  const sourceEpoch = process.env.SOURCE_DATE_EPOCH;
  if (sourceEpoch !== undefined) {
    const date = new Date(Number(sourceEpoch) * 1000);
    if (!/^\d+$/.test(sourceEpoch) || !Number.isFinite(date.getTime()) || date.getUTCFullYear() > 9999) {
      throw new Error('SOURCE_DATE_EPOCH inválido');
    }
    return date;
  }
  if (gitCommit !== 'desconhecido') {
    const commitEpoch = execFileSync('git', ['show', '-s', '--format=%ct', gitCommit], { cwd: __dirname, encoding: 'utf8' }).trim();
    return new Date(Number(commitEpoch) * 1000);
  }
  return new Date(0);
}
const buildId = rendererDate().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15)

// https://vite.dev/config/
export default defineConfig({
  define: {
    __BUILD__: JSON.stringify({ version: appVersion, buildId, commit: gitCommit, sourceState: gitSourceState }),
  },
  plugins: [
    editionReputation(),
    react(),
    tailwindcss(),
    cspDevPolicy(),
  ],
  base: './',
  // Distribuições Windows e Linux conservam os avisos do código realmente incorporado.
  build: { license: { fileName: 'THIRD-PARTY-RENDERER.md' } },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    strictPort: true,
  }
})
