// The "What's new" page is OFF unless the build sets CHANGELOG_ENABLED=true. This test builds the site into temporary
// folders and reads what a visitor (or a crawler) would get: the default build has no changelog anywhere, and a
// build with the flag on and fixtures renders the page, the copy button, the RSS feed and the sitemap entry.
// Run with `npm test`.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../../', import.meta.url).pathname;
const FIXTURE_HASH = 'e678c23b67a1f19b5426352047b023503d12609604cae61e4ba7d3d107162d7b';

function build(extraEnv: Record<string, string> = {}, expectFailure = false) {
  // Inside the repo (git-ignored node_modules/.cache), not /tmp: Astro moves files from .astro/ into the output folder,
  // which fails across devices.
  mkdirSync(join(root, 'node_modules/.cache'), { recursive: true });
  const out = mkdtempSync(join(root, 'node_modules/.cache/happli-changelog-'));
  const env: Record<string, string | undefined> = { ...process.env, ...extraEnv };
  for (const name of ['CHANGELOG_ENABLED', 'CHANGELOG_SOURCE', 'CHANGELOG_DATA_URL', 'WORKERS_CI', 'CF_PAGES']) if (!(name in extraEnv)) delete env[name];
  try {
    execFileSync(join(root, 'node_modules/.bin/astro'), ['build', '--outDir', out], { cwd: root, stdio: 'pipe', env });
    if (expectFailure) assert.fail('the build should have failed');
  } catch (e) {
    if (!expectFailure) throw e;
    rmSync(out, { recursive: true, force: true });
    return { out: '', failed: String((e as { stderr?: Buffer }).stderr ?? e) };
  }
  return { out, failed: '' };
}

const files = (dir: string): string[] => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? files(join(dir, n)) : [join(dir, n)]));
const read = (out: string, path: string) => readFileSync(join(out, path), 'utf8');
const sitemap = (out: string) => files(out).filter((f) => /sitemap-\d+\.xml$/.test(f)).map((f) => readFileSync(f, 'utf8')).join('\n');
const text = (s: string) => s.replace(/<[^>]*>/g, '').replace(/&#39;|&apos;/g, "'").replace(/&#38;|&amp;/g, '&').trim();

let off = '';
let on = '';
before(() => {
  off = build().out;
  on = build({ CHANGELOG_ENABLED: 'true', CHANGELOG_SOURCE: 'fixtures' }).out;
});
after(() => {
  for (const dir of [off, on]) if (dir) rmSync(dir, { recursive: true, force: true });
});

test('the default build outputs no changelog page, RSS, images, sitemap entry or link', () => {
  assert.ok(!existsSync(join(off, 'changelog')), 'dist/changelog exists');
  assert.ok(!existsSync(join(off, 'changelog.html')));
  const all = files(off);
  assert.deepEqual(all.filter((f) => /changelog/i.test(f.slice(off.length))), []);
  assert.doesNotMatch(sitemap(off), /changelog/);
  assert.match(sitemap(off), /<loc>https:\/\/gohappli\.com\/roadmap\/<\/loc>/, 'the sitemap is there, just without the changelog');
  for (const f of all.filter((p) => /\.(html|xml|txt|json|js)$/.test(p))) {
    const body = readFileSync(f, 'utf8');
    assert.doesNotMatch(body, /\/changelog\/|FIXTURE|fx-7c1e9a40/, `${f.slice(off.length)} mentions the changelog`);
  }
  assert.doesNotMatch(read(off, 'index.html'), /What(&#39;|')s new/, 'no footer link');
  assert.doesNotMatch(read(off, 'roadmap/index.html'), /what we(&#39;|')ve shipped/i, 'no roadmap link');
});

test('with the flag on and fixtures, /changelog/ is built, indexable and titled "What\'s new"', () => {
  const html = read(on, 'changelog/index.html');
  assert.match(html, /<title>What(&#39;|')s new \| Happli<\/title>/);
  assert.match(html, /<h1[^>]*>What(&#39;|')s new<\/h1>/);
  assert.doesNotMatch(html, /noindex/);
  assert.match(html, /<link rel="canonical" href="https:\/\/gohappli\.com\/changelog\/">/);
  const ld = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
  const crumbs = ld.find((d) => d['@type'] === 'BreadcrumbList');
  assert.deepEqual(crumbs.itemListElement.map((i: { name: string; item: string }) => [i.name, i.item]), [['Home', 'https://gohappli.com/'], ["What's new", 'https://gohappli.com/changelog/']]);
});

test('weeks run newest first with their published count and one copy button each', () => {
  const html = read(on, 'changelog/index.html');
  const weeks = [...html.matchAll(/<section class="week"[^>]*data-week-start="([^"]+)"[^>]*>([\s\S]*?)<\/section>/g)];
  assert.deepEqual(weeks.map((w) => w[1]), ['2026-12-28', '2026-12-21', '2026-12-14']);
  const counts = weeks.map((w) => text(w[2].match(/<p class="count"[^>]*>([\s\S]*?)<\/p>/)![1]));
  assert.match(counts[0], /^3 improvements shipped (this|that) week$/);
  assert.equal(counts[1], '2 improvements shipped that week');
  assert.equal(counts[2], '3 improvements shipped that week');
  for (const w of weeks) assert.equal([...w[2].matchAll(/<button[^>]*data-copy-post=/g)].length, 1);
  assert.equal([...html.matchAll(/Copy Facebook post<\/button>/g)].length, 3);
});

test('the copy button holds the exact Facebook post for its week, newest entry first', () => {
  const html = read(on, 'changelog/index.html');
  const posts = [...html.matchAll(/data-copy-post="([^"]*)"/g)].map((m) => m[1].replace(/&#39;/g, "'").replace(/&#38;|&amp;/g, '&'));
  assert.equal(
    posts[0],
    [
      "Here's what's new in Happli this week:",
      '- Book an appointment at a custom time that is not in the time list.',
      '- See exact cents for taxes, tips, balances and refunds.',
      '- Manage appointments more easily on phones, tablets and computers.',
      "See everything we've shipped: https://gohappli.com/changelog/",
    ].join('\n'),
  );
  assert.ok(posts[1].includes('- Review gift cards & packages in one place.'));
  assert.ok(posts.every((p) => p.startsWith("Here's what's new in Happli this week:\n") && p.endsWith("\nSee everything we've shipped: https://gohappli.com/changelog/")));
  assert.match(html, /navigator\.clipboard\.writeText/);
  assert.doesNotMatch(html, /\sdata-copy-post="[^"]*"\s[^>]*onclick/);
});

test('text is escaped and the one image is lazy, sized, has alt text and comes from our own path', () => {
  const html = read(on, 'changelog/index.html');
  assert.match(html, /Review gift cards (&#38;|&amp;) packages in one place\./);
  assert.doesNotMatch(html, /Review gift cards & packages/);
  const imgs = [...html.matchAll(/<img\b[^>]*\bsrc="\/changelog\/img\/[^>]*>/g)].map((m) => m[0]);
  assert.equal(imgs.length, 1);
  assert.match(imgs[0], new RegExp(`src="/changelog/img/${FIXTURE_HASH}\\.webp"`));
  assert.match(imgs[0], /alt="Sample appointment screen with demo data"/);
  assert.match(imgs[0], /width="1200"/);
  assert.match(imgs[0], /height="750"/);
  assert.match(imgs[0], /loading="lazy"/);
  // every <img> in the main content is ours; nothing is hotlinked
  const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
  for (const m of main.matchAll(/<img\b[^>]*\bsrc="([^"]*)"/g)) assert.match(m[1], /^\/changelog\/img\/[a-f0-9]{64}\.webp$/);
  assert.doesNotMatch(html, /githubusercontent|user-attachments/);
  assert.ok(existsSync(join(on, 'changelog/img', `${FIXTURE_HASH}.webp`)), 'the fixture image is built');
});

test('the RSS feed lists every entry, newest first, with the image and alt text', () => {
  const rss = read(on, 'changelog/rss.xml');
  assert.match(rss, /<title>What&apos;s new in Happli<\/title>/);
  assert.equal([...rss.matchAll(/<item>/g)].length, 8);
  const links = [...rss.matchAll(/<item><title>[^<]*<\/title><link>([^<]*)<\/link>/g)].map((m) => m[1]);
  assert.equal(links[0], 'https://gohappli.com/changelog/#fx-7c1e9a40');
  assert.match(rss, /gift cards &amp;(amp;)? packages/);
  assert.match(rss, new RegExp(`&lt;img src=&quot;https://gohappli\\.com/changelog/img/${FIXTURE_HASH}\\.webp&quot; alt=&quot;Sample appointment screen with demo data&quot; width=&quot;1200&quot; height=&quot;750&quot; loading=&quot;lazy&quot;&gt;`));
});

test('the sitemap lists /changelog/ with the day of its newest entry, and it is linked from the footer and the roadmap', () => {
  assert.match(sitemap(on), /<loc>https:\/\/gohappli\.com\/changelog\/<\/loc><lastmod>2026-12-30T00:00:00\.000Z<\/lastmod>/);
  assert.doesNotMatch(sitemap(on), /rss\.xml/);
  assert.match(read(on, 'index.html'), /<a href="\/changelog\/"[^>]*>What(&#39;|')s new<\/a>/);
  assert.match(read(on, 'roadmap/index.html'), /<a class="shipped"[^>]*href="\/changelog\/"[^>]*>See what we(&#39;|')ve shipped<\/a>/);
});

test('no secret or credential reaches the output', () => {
  for (const f of files(on).filter((p) => /\.(html|xml|js|json|txt)$/.test(p) || /_headers$/.test(p))) {
    const body = readFileSync(f, 'utf8');
    assert.doesNotMatch(body, /ghp_|github_pat_|gh[sou]_[A-Za-z0-9]{20}|ACTIONS_ID_TOKEN|Bearer [A-Za-z0-9]/, f.slice(on.length));
  }
});

test('the build stops, rather than ship a half-empty page, when the live entries cannot be read', () => {
  const { failed } = build({ CHANGELOG_ENABLED: 'true', CHANGELOG_DATA_URL: 'http://127.0.0.1:9/api/changelog/entries' }, true);
  assert.match(failed, /\[changelog\] could not read the entries/);
});

test('fixtures are refused on a Cloudflare build', () => {
  const { failed } = build({ CHANGELOG_ENABLED: 'true', CHANGELOG_SOURCE: 'fixtures', WORKERS_CI: '1' }, true);
  assert.match(failed, /previews and tests only/);
});
