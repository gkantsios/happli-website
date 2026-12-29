// @ts-check
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { site } from './src/config/site.ts';
import { satteri } from '@astrojs/markdown-satteri';
import { umamiEventsHastPlugin } from './src/lib/rehype-umami-events.mjs';
import { lastmodFor } from './src/lib/sitemap-lastmod.mjs';

// Sections that are switched off in src/config/site.ts stay out of the sitemap.
const hiddenPaths = Object.entries(site.sections)
  .filter(([, on]) => !on)
  .map(([name]) => `/${name}/`);

export default defineConfig({
  site: 'https://gohappli.com',
  output: 'static',
  trailingSlash: 'ignore',
  markdown: {
    processor: satteri({
      hastPlugins: [umamiEventsHastPlugin],
    }),
  },
  build: {
    format: 'directory',
    // Small site CSS: inline it so nothing blocks the first render.
    inlineStylesheets: 'always',
  },
  integrations: [
    mdx(),
    sitemap({
      // Drafts are never built, so they never reach the sitemap. The 404 page, the hidden /thanks/
      // video page and switched-off sections are excluded too.
      filter: (page) => !page.includes('/404') && !page.includes('/thanks') && !page.includes('/compare-v2') && !hiddenPaths.some((path) => new URL(page).pathname.startsWith(path)),
      // <lastmod> from content dates and git history, never the build date. See src/lib/sitemap-lastmod.mjs.
      serialize: (item) => ({ ...item, lastmod: lastmodFor(item.url) }),
    }),
  ],
});
