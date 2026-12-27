import { defineConfig } from 'astro/config';

// Use deterministic highlighting for these small, local code samples. A wall
// clock cutoff can otherwise change the generated markup on a busy machine.
const stableExamples = {
  name: 'journal-code-examples',
  preprocess(code, options) {
    options.tokenizeTimeLimit = 0;
    options.tokenizeMaxLineLength = 2048;
  },
  tokens(lines) {
    if (this.options.lang !== 'sh') return;
    // Keep a continued command in its original single color. The command,
    // spaces and trailing backslash all remain available for copy and paste.
    return lines.map(line => {
      const content = line.map(t => t.content).join('');
      return line.length && content.endsWith(' \\') ? [{ ...line[0], content }] : line;
    });
  }
};

export default defineConfig({
  site: 'https://hyunnicolou.github.io',
  output: 'static',
  outDir: './docs',
  trailingSlash: 'always',
  build: { inlineStylesheets: 'always' },
  markdown: { shikiConfig: { theme: 'github-light', transformers: [stableExamples] } },
  // Keep the small interactive figures in their pages for a self-contained article.
  vite: { build: { assetsInlineLimit: 12288 } },
  devToolbar: { enabled: false }
});
