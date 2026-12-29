import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HOST, KEY, KEY_LOCATION, locs, normalizeUrl, payload, sitemapUrls } from '../indexnow-ping.mjs';

test('the key file in public/ holds exactly the key', () => {
  assert.match(KEY, /^[0-9a-f]{32}$/);
  assert.equal(readFileSync(new URL(`../../public/${KEY}.txt`, import.meta.url), 'utf8'), KEY);
  assert.equal(KEY_LOCATION, `https://gohappli.com/${KEY}.txt`);
});

test('normalizeUrl keeps gohappli.com URLs and drops other hosts', () => {
  assert.equal(normalizeUrl('/pricing/'), 'https://gohappli.com/pricing/');
  assert.equal(normalizeUrl('http://www.gohappli.com/blog/#x'), 'https://gohappli.com/blog/');
  assert.equal(normalizeUrl('https://example.com/'), undefined);
});

test('sitemapUrls follows the sitemap index', async () => {
  const docs = {
    'https://gohappli.com/sitemap-index.xml':
      '<?xml version="1.0"?><sitemapindex><sitemap><loc>https://gohappli.com/sitemap-0.xml</loc></sitemap></sitemapindex>',
    'https://gohappli.com/sitemap-0.xml':
      '<urlset><url><loc>https://gohappli.com/</loc><lastmod>2026-12-29</lastmod></url><url><loc>https://gohappli.com/pricing/</loc></url></urlset>',
  };
  const urls = await sitemapUrls('https://gohappli.com/sitemap-index.xml', async (u) => docs[u]);
  assert.deepEqual(urls, ['https://gohappli.com/', 'https://gohappli.com/pricing/']);
  assert.deepEqual(locs(docs['https://gohappli.com/sitemap-0.xml']).length, 2);
});

test('payload has host, key, keyLocation and urlList', () => {
  assert.deepEqual(payload(['https://gohappli.com/']), { host: HOST, key: KEY, keyLocation: KEY_LOCATION, urlList: ['https://gohappli.com/'] });
});

test('changedSince keeps URLs with lastmod on or after the date, and URLs without one', async () => {
  const { urlEntries, changedSince } = await import('../indexnow-ping.mjs');
  const entries = urlEntries(
    '<urlset><url><loc>https://gohappli.com/a/</loc><lastmod>2026-12-27</lastmod></url><url><loc>https://gohappli.com/b/</loc><lastmod>2026-12-29T00:00:00.000Z</lastmod></url><url><loc>https://gohappli.com/c/</loc></url></urlset>',
  );
  assert.deepEqual(changedSince(entries, '2026-12-28').map((e) => e.loc), ['https://gohappli.com/b/', 'https://gohappli.com/c/']);
  assert.equal(changedSince(entries, undefined).length, 3);
});
