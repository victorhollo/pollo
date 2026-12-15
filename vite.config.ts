import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, posix, resolve } from 'node:path';

// Laskuvihko on Mathbook-äppi, joka julkaistaan samaan osoitteeseen polkuun /mathbook/app/.
// Kokeiluversiossa (vite preview) polku välitetään paikalliselle Mathbook-palvelimelle.
const mathbook = { '/mathbook/app': { target: 'http://127.0.0.1:8813', rewrite: (p: string) => p.replace(/^\/mathbook\/app/, '') || '/' } };

/** Tekee julkaisuversioon service workerin (pwa/sw.js), jossa on kaikkien tiedostojen lista ja versio. */
function serviceWorker(): Plugin {
  let out = 'dist';
  let root = '.';
  return {
    name: 'pollo-sw',
    apply: 'build',
    configResolved(c) {
      root = c.root;
      out = resolve(c.root, c.build.outDir);
    },
    closeBundle() {
      const walk = (d: string): string[] => readdirSync(join(out, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(posix.join(d, e.name)) : [posix.join(d, e.name)]));
      // .ttf ja .woff ovat vanhojen selainten varafontteja (KaTeX, Excalidraw); nykyselaimet käyttävät .woff2:ta
      const files = walk('').filter((f) => f !== 'sw.js' && !f.startsWith('.') && !/\.(ttf|woff|map)$/.test(f)).sort();
      const html = readFileSync(join(out, 'index.html'), 'utf8');
      const fromHtml = [...html.matchAll(/(?:src|href)="\.\/([^"]+)"/g)].map((m) => m[1]).filter((f) => files.includes(f));
      const fonts = fromHtml
        .filter((f) => f.endsWith('.css'))
        .flatMap((css) => [...readFileSync(join(out, css), 'utf8').matchAll(/url\(["']?([^)"']+\.woff2)["']?\)/g)].map((m) => posix.normalize(posix.join(posix.dirname(css), m[1]))))
        .filter((f) => files.includes(f));
      const shell = ['./', ...new Set([...fromHtml, ...fonts])];
      const warm = files.filter((f) => f !== 'index.html' && !shell.includes(f));
      const h = createHash('sha256');
      for (const f of files) h.update(f + '\0').update(readFileSync(join(out, f)));
      const version = h.digest('hex').slice(0, 12);
      const sw = readFileSync(resolve(root, 'pwa/sw.js'), 'utf8').replace("'__VERSION__'", () => JSON.stringify(version)).replace('__SHELL__', () => JSON.stringify(shell)).replace('__WARM__', () => JSON.stringify(warm));
      writeFileSync(join(out, 'sw.js'), sw);
      const kb = (l: string[]) => Math.round(l.reduce((a, f) => a + (f === './' ? 0 : readFileSync(join(out, f)).length), 0) / 1024);
      console.log(`sw.js ${version}: heti ${shell.length} tiedostoa (${kb(shell)} kB), taustalla ${warm.length} (${kb(warm)} kB)`);
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), serviceWorker()],
  define: { __BUILD__: JSON.stringify(new Date().toISOString().slice(0, 10)) },
  build: {
    chunkSizeWarningLimit: 600, // editorin kirjasto on oma laiska palansa (~500 kB)
    // React ja apukoodi omaan palaansa, isot kaavakirjastot omiinsa. Muuten jokainen pienikin muutos muuttaisi
    // kaikkien palojen nimet, ja asennettu sovellus lataisi päivityksessä kaikki 13 Mt uudelleen.
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'perus', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]|^\0(rolldown\/runtime|vite\/preload-helper)/, priority: 20 },
            { name: 'mathjax', test: /node_modules[\\/]mathjax-full[\\/]/, priority: 10 },
            { name: 'mathlive', test: /node_modules[\\/]mathlive[\\/]/, priority: 10 },
            { name: 'tiptap', test: /node_modules[\\/](@tiptap|prosemirror-)/, priority: 10, entriesAware: true },
          ],
        },
      },
    },
  },
  preview: { proxy: mathbook },
});
