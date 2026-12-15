import { defineConfig } from 'vite';
import electron from 'vite-plugin-electron';
import renderer from 'vite-plugin-electron-renderer';
import path from 'path';
import { cpSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolveEdition } from '../../scripts/edition.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const { edition, publicReputationAdapter } = resolveEdition();
const editionDefine = { __CYBERSAFE_EDITION__: JSON.stringify(edition), __CYBERSAFE_PUBLIC_REPUTATION__: JSON.stringify(publicReputationAdapter), 'globalThis.__CYBERSAFE_PUBLIC_REPUTATION__': JSON.stringify(publicReputationAdapter) };

// Nas edições sem adaptador público, ./reputation.js é resolvido para um
// módulo vazio: o código do adaptador nunca chega ao bundle.
function editionReputation() {
  return {
    name: 'cybersafe-edition-reputation',
    enforce: 'pre' as const,
    resolveId(source: string, importer?: string) {
      if (publicReputationAdapter || !importer) return null;
      if (source === './reputation.js' || source === './reputation') return path.resolve(__dirname, 'src', 'reputation-excluded.ts');
      return null;
    },
  };
}

// Electron loads tray/splash assets from dist/assets at runtime, but Vite only
// emits bundled JS — so copy static assets from src/assets into dist/assets
// on every build (fixes the invisible tray icon in dev).
function copyAssets() {
  return {
    name: 'cybersafe-copy-assets',
    writeBundle() {
      const src = path.resolve(__dirname, 'src', 'assets');
      const dst = path.resolve(__dirname, 'dist', 'assets');
      // The renderer stages the canonical portraits under branding/matrix.
      const rendererPortraits = path.join(src, 'matrix');
      if (existsSync(src)) cpSync(src, dst, {
        recursive: true,
        filter: file => file !== rendererPortraits,
      });
    },
  };
}

export default defineConfig({
  plugins: [
    electron([
      {
        entry: { main: 'src/main.ts', 'nigor-client': 'src/nigor-client.ts' },
        vite: {
          build: {
            ssr: true,
            minify: false,
            outDir: 'dist',
            rollupOptions: {
              external: ['electron', 'node:net', 'node:path', 'node:url', 'node:child_process', '@cybersafe/core', '@cybersafe/shared-types'],
              output: {
                format: 'esm'
              }
            }
          },
          define: editionDefine,
          plugins: [editionReputation(), copyAssets()]
        }
      },
      {
        entry: 'src/preload.ts',
        vite: {
          define: editionDefine,
          build: {
            outDir: 'dist',
            minify: false,
            rollupOptions: {
              external: ['electron'],
              output: {
                format: 'cjs',
                entryFileNames: '[name].cjs'
              }
            }
          }
        }
      }
    ]),
    renderer()
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src')
    }
  },
  server: {
    port: 5174,
    // Desktop is a passive wrapper in dev; don't fail if 5174 is taken.
    strictPort: false
  },
  build: {
    rollupOptions: {
      output: {
        entryFileNames: '[name].js'
      }
    }
  }
});
