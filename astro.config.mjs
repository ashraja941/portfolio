// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// Served from https://ashraja941.github.io/portfolio/ (GitHub Pages project site).
// If you move to a custom domain: set `site` to it, delete `base`, and add public/CNAME.
export default defineConfig({
  site: 'https://ashraja941.github.io',
  base: '/portfolio',
  trailingSlash: 'ignore',
  integrations: [sitemap()],
  prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
});
