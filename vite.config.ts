import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Laskuvihko on Mathbook-äppi, joka julkaistaan samaan osoitteeseen polkuun /mathbook/app/.
// Kokeiluversiossa (vite preview) polku välitetään paikalliselle Mathbook-palvelimelle.
const mathbook = { '/mathbook/app': { target: 'http://127.0.0.1:8813', rewrite: (p: string) => p.replace(/^\/mathbook\/app/, '') || '/' } };

export default defineConfig({
  base: './',
  plugins: [react()],
  build: { chunkSizeWarningLimit: 600 }, // editori on oma laiska palansa (~520 kB)
  preview: { proxy: mathbook },
});
