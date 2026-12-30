// @ts-check
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { site } from './src/config/site.ts';
import { satteri } from '@astrojs/markdown-satteri';
import { umamiEventsHastPlugin } from './src/lib/rehype-umami-events.mjs';
import { lastmodFor, loadMap, nyDate, sitemapLastmodCheck } from './src/lib/sitemap-lastmod.mjs';
import { getChangelog } from './src/lib/changelog.ts';
import { changelogRoutes } from './src/lib/changelog-integration.ts';

// Sections that are switched off in src/config/site.ts stay out of the sitemap.
const hiddenPaths = Object.entries(site.sections)
  .filter(([, on]) => !on)
  .map(([name]) => `/${name}/`);

// The public changelog ("What's new") is off unless CHANGELOG_ENABLED=true. Off: this block does nothing, and no
// /changelog/ page, RSS feed, sitemap entry or footer link is built. On: its sitemap <lastmod> is the New York day of
// its newest entry, so it is added to the lastmod map here rather than to the checked-in map.
const changelog = await getChangelog();
const lastmodMap = { ...loadMap(), ...(changelog.enabled ? { '/changelog/': nyDate(changelog.entries[0].date) } : {}) };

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
    changelogRoutes({ enabled: changelog.enabled, fixtures: changelog.source === 'fixtures' }),
    sitemap({
      // Drafts are never built, so they never reach the sitemap. The 404 page, the hidden /thanks/
      // video page and switched-off sections are excluded too.
      filter: (page) => !page.includes('/404') && !page.includes('/thanks') && !page.includes('/compare-v2') && !hiddenPaths.some((path) => new URL(page).pathname.startsWith(path)),
      // <lastmod> from the checked-in date map src/config/sitemap-lastmod.json, never the build date or git.
      serialize: (item) => ({ ...item, lastmod: lastmodFor(item.url, lastmodMap) }),
    }),
    // After sitemap(): fails the build if a sitemap URL has no entry in the map (or the map and pages disagree).
    sitemapLastmodCheck(lastmodMap),
  ],
});
