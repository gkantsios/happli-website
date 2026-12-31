// /changelog/rss.xml: one item per public entry, newest first. Only built when the changelog is on
// (src/lib/changelog-integration.ts). Modeled on src/pages/blog/rss.xml.ts. Every value is plain text that passed
// src/lib/changelog-entry.ts; the image markup is built here from validated values and escaped.
import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { getChangelog } from '../lib/changelog';
import { site } from '../config/site';
import { typographic } from '../lib/changelog-weeks';

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export async function GET(context: APIContext) {
  const { entries } = await getChangelog();
  const base = context.site ?? site.url;
  return rss({
    title: typographic(`What's new in ${site.name}`),
    description: 'The latest improvements to Happli, newest first.',
    site: base,
    items: entries.map((entry) => ({
      title: typographic(entry.text),
      // A backfill entry's button, in words as well: "... App Store: https://apps.apple.com/...". The item's own link stays the page.
      description: typographic(entry.link ? `${entry.text} ${entry.link.label}: ${entry.link.href}` : entry.text),
      pubDate: new Date(entry.date),
      link: `/changelog/#${entry.id}`,
      // The screenshot and the button, when there are any: our own image copy with its alt text and fixed size.
      content:
        entry.image || entry.link
          ? `<p>${escape(typographic(entry.text))}</p>` +
            (entry.link ? `<p><a href="${escape(entry.link.href)}" rel="noopener">${escape(entry.link.label)}</a></p>` : '') +
            (entry.image
              ? `<p><img src="${escape(new URL(entry.image.src, base).href)}" alt="${escape(typographic(entry.image.alt))}" width="${entry.image.width}" height="${entry.image.height}" loading="lazy"></p>`
              : '')
          : undefined,
    })),
    // Links are /changelog/#<id>: no extra slash after the #.
    trailingSlash: false,
    customData: '<language>en-us</language>',
  });
}
