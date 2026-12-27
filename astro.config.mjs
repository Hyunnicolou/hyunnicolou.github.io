import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://hyunnicolou.github.io',
  output: 'static',
  outDir: './docs',
  trailingSlash: 'always',
  build: { inlineStylesheets: 'always' },
  markdown: { shikiConfig: { theme: 'github-light' } },
  devToolbar: { enabled: false }
});
