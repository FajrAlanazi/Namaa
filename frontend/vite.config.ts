// Namaa (نماء) — build configuration
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';

// Repository name check (Namaa vs Namaa-AI) — resolved at build time, overridable from CI.
const REPO_NAME = process.env.NAMAA_REPO_NAME || 'Namaa';
const BASE = `/${REPO_NAME}/`;

/** Strict Content-Security-Policy, injected only into the production build (dev server needs inline HMR). */
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self' ws: wss: blob: data:",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ');

function namaaOffline(): Plugin {
  return {
    name: 'namaa-offline',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace(
        '<!--CSP-->',
        `<meta http-equiv="Content-Security-Policy" content="${CSP}" />\n    <meta name="referrer" content="no-referrer" />`,
      );
    },
    generateBundle(_opts, bundle) {
      // Precache manifest for the service worker: every emitted asset + every public file.
      const files = new Set<string>(['', 'index.html']);
      for (const f of Object.keys(bundle)) files.add(f);
      const walk = (dir: string, rel = '') => {
        for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
          const r = rel ? `${rel}/${e.name}` : e.name;
          if (e.isDirectory()) walk(path.join(dir, e.name), r);
          else if (e.name !== 'sw.js') files.add(r);
        }
      };
      walk(path.resolve(import.meta.dirname, 'public'));
      const version = Date.now().toString(36);
      this.emitFile({
        type: 'asset',
        fileName: 'precache-manifest.json',
        source: JSON.stringify({ version, base: BASE, files: [...files].sort() }),
      });
    },
    closeBundle() {
      // GitHub Pages: serve the app shell for unknown paths too
      const out = path.resolve(import.meta.dirname, 'dist');
      if (fs.existsSync(path.join(out, 'index.html'))) fs.copyFileSync(path.join(out, 'index.html'), path.join(out, '404.html'));
    },
  };
}

export default defineConfig({
  base: BASE,
  plugins: [react(), namaaOffline()],
  define: { __NAMAA_BASE__: JSON.stringify(BASE), __NAMAA_REPO__: JSON.stringify(REPO_NAME) },
  build: {
    target: 'es2020',
    sourcemap: false, // no source maps shipped
    chunkSizeWarningLimit: 1500,
    assetsInlineLimit: 0,
  },
  server: { port: 5173 },
});
