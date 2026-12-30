// Adds the changelog's routes to the build, only when the changelog is switched on. The page and the RSS feed live in
// src/changelog/ (not src/pages/), so with the flag off Astro does not even see them: no page, no feed, no sitemap entry.
import type { AstroIntegration } from 'astro';

export function changelogRoutes(options: { enabled: boolean; fixtures: boolean }): AstroIntegration {
  return {
    name: 'changelog-routes',
    hooks: {
      'astro:config:setup': ({ injectRoute }) => {
        if (!options.enabled) return;
        injectRoute({ pattern: '/changelog', entrypoint: './src/changelog/index.astro', prerender: true });
        injectRoute({ pattern: '/changelog/rss.xml', entrypoint: './src/changelog/rss.xml.ts', prerender: true });
        // Previews with fixtures: the drawn sample image, at the same /changelog/img/<hash>.webp path the Worker serves.
        if (options.fixtures) injectRoute({ pattern: '/changelog/img/[hash].webp', entrypoint: './src/changelog/fixture-image.ts', prerender: true });
      },
    },
  };
}
