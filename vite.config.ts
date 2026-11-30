import { defineConfig } from 'vite';

// base './' — сайт работает и с GitHub Pages (подпапка cv-priorbank/),
// и при открытии dist/index.html с диска.
export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    assetsInlineLimit: 0,
  },
  assetsInclude: ['**/*.wasm'],
});
