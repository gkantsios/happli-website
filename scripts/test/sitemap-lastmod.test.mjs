import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { MAP_FILE, builtSitemapProblems, lastmodFor, loadMap, mapProblems, nyDate } from '../../src/lib/sitemap-lastmod.mjs';

const root = path.resolve(import.meta.dirname, '../..');
const map = loadMap();
const TODAY = '2026-12-30';

/** Routes that should be in the sitemap, from the source files (mirrors the filter in astro.config.mjs). */
function expectedRoutes() {
  const siteTs = readFileSync(path.join(root, 'src/config/site.ts'), 'utf8');
  const sections = Object.fromEntries(
    [...siteTs.match(/const sections = \{([^}]*)\}/)[1].matchAll(/(\w+):\s*(true|false)/g)].map((m) => [m[1], m[2] === 'true']),
  );
  const hidden = new Set(['404', 'thanks']);
  const routes = readdirSync(path.join(root, 'src/pages'))
    .filter((f) => f.endsWith('.astro') && !hidden.has(f.replace('.astro', '')))
    .map((f) => (f === 'index.astro' ? '/' : `/${f.replace('.astro', '')}/`));
  for (const section of ['blog', 'compare']) {
    if (!sections[section]) continue;
    routes.push(`/${section}/`);
    for (const f of readdirSync(path.join(root, 'src/content', section))) {
      if (!/\.mdx?$/.test(f)) continue;
      if (/^draft:\s*true\s*$/m.test(readFileSync(path.join(root, 'src/content', section, f), 'utf8'))) continue;
      routes.push(`/${section}/${f.replace(/\.mdx?$/, '')}/`);
    }
  }
  return routes.sort();
}

test('nyDate gives the New York calendar day and keeps bare dates as written', () => {
  assert.equal(nyDate('2026-12-29T12:00:00-05:00'), '2026-12-29');
  assert.equal(nyDate('2026-11-25T00:41:00Z'), '2026-11-24'); // 7:41 p.m. in New York
  assert.equal(nyDate('2026-10-15'), '2026-10-15');
  assert.equal(nyDate('not a date'), undefined);
});

test('every page that should be in the sitemap has an entry in the map, and nothing else does', () => {
  assert.deepEqual(Object.keys(map).sort(), expectedRoutes());
});

test('the checked-in map passes every rule the build enforces', () => {
  assert.deepEqual(mapProblems(expectedRoutes(), map), []);
});

test('lastmodFor reads the map and throws for a page that is not in it', () => {
  assert.equal(lastmodFor('https://gohappli.com/blog/vagaro-alternatives/'), '2026-12-30');
  assert.equal(lastmodFor('https://gohappli.com/privacy/'), '2026-12-31');
  assert.throws(() => lastmodFor('https://gohappli.com/no-such-page/'), new RegExp(MAP_FILE.replace(/[./]/g, '\\$&')));
});

test('mapProblems catches missing, stale, future, mismatched and stale-hub entries', () => {
  const routes = ['/', '/blog/', '/blog/vagaro-alternatives/'];
  const ok = { '/': '2026-12-29', '/blog/': '2026-12-30', '/blog/vagaro-alternatives/': '2026-12-30' };
  assert.deepEqual(mapProblems(routes, ok, TODAY), []);
  const problems = (m) => mapProblems(routes, m, TODAY).join('\n');
  assert.match(problems({ ...ok, '/': undefined }), /\/ is in the sitemap but has no entry/);
  assert.match(problems({ ...ok, '/gone/': '2026-01-01' }), /\/gone\/ is in .* but not in the sitemap/);
  assert.match(problems({ ...ok, '/': '2026-12-31' }), /in the future/);
  assert.match(problems({ ...ok, '/blog/vagaro-alternatives/': '2026-12-29' }), /frontmatter/);
  assert.match(problems({ ...ok, '/blog/': '2026-12-29' }), /older than its newest article/);
});

test('builtSitemapProblems fails when the sitemap is missing or was written with other dates', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'sitemap-'));
  const one = { '/': '2026-12-29' };
  assert.match(builtSitemapProblems(dir, one, TODAY).join('\n'), /No sitemap/);
  const xml = (lastmod) => `<urlset><url><loc>https://gohappli.com/</loc><lastmod>${lastmod}</lastmod></url></urlset>`;
  writeFileSync(path.join(dir, 'sitemap-0.xml'), xml('2026-12-29T00:00:00.000Z'));
  assert.deepEqual(builtSitemapProblems(dir, one, TODAY), []);
  writeFileSync(path.join(dir, 'sitemap-0.xml'), xml('2026-12-28T00:00:00.000Z'));
  assert.match(builtSitemapProblems(dir, one, TODAY).join('\n'), /expected 2026-12-29/);
});
