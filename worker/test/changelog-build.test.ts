// The "What's new" page is OFF unless the build sets CHANGELOG_ENABLED=true. This test builds the site into temporary
// folders and reads what a visitor (or a crawler) would get: the default build has no changelog anywhere, and a
// build with the flag on and fixtures renders the page, the copy button, the RSS feed and the sitemap entry.
// Run with `npm test`.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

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

test('weeks run newest first with their published count; the copy tools are there but hidden by default', () => {
  const html = read(on, 'changelog/index.html');
  const weeks = [...html.matchAll(/<section class="week"[^>]*data-week-start="([^"]+)"[^>]*>([\s\S]*?)<\/section>/g)];
  assert.deepEqual(weeks.map((w) => w[1]), ['2026-12-28', '2026-12-21', '2026-12-14']);
  const counts = weeks.map((w) => text(w[2].match(/<p class="count"[^>]*>([\s\S]*?)<\/p>/)![1]));
  assert.match(counts[0], /^3 improvements shipped (this|that) week$/);
  assert.equal(counts[1], '2 improvements shipped that week');
  assert.equal(counts[2], '3 improvements shipped that week');
  for (const w of weeks) {
    // Default state: the wrapper and the button carry the hidden attribute in the HTML, so no visitor sees them
    // unless the script reveals them (which it does only for ?share=1, tested below).
    assert.equal([...w[2].matchAll(/<div class="copy"[^>]*\shidden[\s>]/g)].length, 1, 'the copy wrapper is hidden');
    assert.match(w[2].match(/<button\b[^>]*>/)![0], /\shidden[\s>]/, 'the button is hidden');
    assert.match(w[2], /<span class="copied" role="status" aria-live="polite"/, 'the live region is always rendered');
  }
  // each button's accessible name includes its week
  const labels = [...html.matchAll(/aria-label="(Copy Facebook post for week of [^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(labels, ['Copy Facebook post for week of Dec 28, 2026', 'Copy Facebook post for week of Dec 21, 2026', 'Copy Facebook post for week of Dec 14, 2026']);
  assert.equal([...html.matchAll(/Copy Facebook post<\/button>/g)].length, 3);
});

test('a hidden copy tool is display: none (the button style must not override hidden)', () => {
  const css = [...read(on, 'changelog/index.html').matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n').replace(/\[data-astro-cid-[a-z0-9]+\]/g, '');
  assert.match(css, /\.copy\[hidden\],\.copy \.btn\[hidden\]\{display:none\}/);
  // long unbroken words wrap instead of widening the page; grid tracks may shrink
  assert.match(css, /\.text[^{]*\{[^}]*overflow-wrap:anywhere/);
  assert.match(css, /\.weeks[^{]*\{[^}]*grid-template-columns:minmax\(0,1fr\)/);
  assert.match(css, /\.entries[^{]*\{[^}]*grid-template-columns:minmax\(0,1fr\)/);
  // the live region is hidden visually when empty, never with display: none
  assert.doesNotMatch(css, /\.copied:empty[^{]*\{[^}]*display:none/);
});

// ---- the page's own script, run against a small fake page (no browser needed) ----
type FakeEl = {
  hidden: boolean;
  textContent: string;
  attrs: Record<string, string>;
  handlers: (() => void)[];
  focused: number;
  getAttribute(n: string): string | null;
  addEventListener(type: string, fn: () => void): void;
  focus(): void;
  querySelector(sel: string): FakeEl | undefined;
  kids: Record<string, FakeEl>;
};
const unescapeAttr = (v: string) => v.replace(/&#39;/g, "'").replace(/&#38;|&amp;/g, '&').replace(/&quot;|&#34;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
function el(attrs: Record<string, string> = {}, hidden = false, textContent = ''): FakeEl {
  const e: FakeEl = {
    hidden,
    textContent,
    attrs,
    handlers: [],
    focused: 0,
    kids: {},
    getAttribute: (n) => (n in attrs ? attrs[n] : null),
    addEventListener: (_t, fn) => void e.handlers.push(fn),
    focus: () => void e.focused++,
    querySelector: (sel) => e.kids[sel],
  };
  return e;
}
function runPage(html: string, opts: { search?: string; now?: string; clipboard?: 'ok' | 'reject' | 'none'; exec?: boolean } = {}) {
  const attrsOf = (tag: string) => Object.fromEntries([...tag.matchAll(/\s([a-z-]+)="([^"]*)"/g)].map((m) => [m[1], unescapeAttr(m[2])]));
  const weeks: FakeEl[] = [];
  const boxes: { box: FakeEl; button: FakeEl; status: FakeEl }[] = [];
  for (const m of html.matchAll(/<section class="week"([^>]*)>([\s\S]*?)<\/section>/g)) {
    const week = el(attrsOf(m[1]));
    const count = el(attrsOf(m[2].match(/<p class="count"[^>]*>/)![0]), false, text(m[2].match(/<p class="count"[^>]*>([\s\S]*?)<\/p>/)![1]));
    week.kids['.count'] = count;
    weeks.push(week);
    const boxTag = m[2].match(/<div class="copy"[^>]*>/)![0];
    const buttonTag = m[2].match(/<button\b[^>]*data-post-body[^>]*>/)![0];
    const box = el({}, /\shidden[\s>]/.test(boxTag));
    const button = el(attrsOf(buttonTag), /\shidden[\s>]/.test(buttonTag));
    const status = el();
    box.kids['[data-post-body]'] = button;
    box.kids['.copied'] = status;
    boxes.push({ box, button, status });
  }
  const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).find((c) => c.includes('data-post-body'))!;
  assert.ok(script, 'the page script is there');
  const clipboardWrites: string[] = [];
  const areas: { value: string; selection?: [number, number] }[] = [];
  const timers: { id: number; cleared: boolean }[] = [];
  const fixed = Date.parse(opts.now ?? '2026-12-30T17:00:00Z');
  class FakeDate extends Date {
    constructor(...args: ConstructorParameters<typeof Date> | []) {
      if (args.length) super(...(args as [string]));
      else super(fixed);
    }
  }
  const sandbox = {
    Intl,
    Date: FakeDate,
    Promise,
    Number,
    URLSearchParams,
    Error,
    location: { search: opts.search ?? '' },
    navigator:
      opts.clipboard === 'none'
        ? {}
        : { clipboard: { writeText: (t: string) => (opts.clipboard === 'reject' ? Promise.reject(new Error('denied')) : (clipboardWrites.push(t), Promise.resolve())) } },
    setTimeout: (_fn: () => void) => {
      const t = { id: timers.length + 1, cleared: false };
      timers.push(t);
      return t.id;
    },
    clearTimeout: (id: number) => {
      const t = timers.find((x) => x.id === id);
      if (t) t.cleared = true;
    },
    document: {
      querySelectorAll: (sel: string) => (sel === '.week' ? weeks : sel === '.copy' ? boxes.map((b) => b.box) : []),
      createElement: () => {
        const area = { value: '', style: {} as Record<string, string>, setAttribute() {}, focus() {}, select() {}, setSelectionRange(a: number, b: number) { rec.selection = [a, b]; }, remove() {} };
        const rec: { value: string; selection?: [number, number] } = { value: '' };
        areas.push(rec);
        return Object.defineProperty(area, 'value', { get: () => rec.value, set: (v: string) => (rec.value = v) });
      },
      body: { appendChild() {} },
      execCommand: () => opts.exec !== false,
    },
  };
  vm.runInNewContext(script, sandbox);
  return { weeks, boxes, clipboardWrites, areas, timers };
}
const flush = () => new Promise((r) => setImmediate(r));

test('by default (no ?share=1) the page script leaves the copy buttons hidden and attaches nothing', () => {
  const html = read(on, 'changelog/index.html');
  for (const search of ['', '?share=0', '?share=true', '?share=1x', '?x=share=1', '?share=']) {
    const { boxes } = runPage(html, { search });
    for (const { box, button } of boxes) {
      assert.equal(box.hidden, true, `wrapper hidden for "${search}"`);
      assert.equal(button.hidden, true, `button hidden for "${search}"`);
      assert.equal(button.handlers.length, 0);
    }
  }
  // the "this week" wording still refreshes without share
  const { weeks } = runPage(html, { now: '2026-12-30T17:00:00Z' });
  assert.equal(weeks[0].kids['.count'].textContent, '3 improvements shipped this week');
  assert.equal(weeks[1].kids['.count'].textContent, '2 improvements shipped that week');
  const later = runPage(html, { now: '2027-01-05T17:00:00Z' });
  assert.equal(later.weeks[0].kids['.count'].textContent, '3 improvements shipped that week');
});

test('with ?share=1 the script reveals every copy button, and only then', () => {
  const html = read(on, 'changelog/index.html');
  for (const search of ['?share=1', '?a=b&share=1']) {
    const { boxes } = runPage(html, { search });
    assert.equal(boxes.length, 3);
    for (const { box, button } of boxes) {
      assert.equal(box.hidden, false);
      assert.equal(button.hidden, false);
      assert.equal(button.handlers.length, 1);
    }
  }
});

test('a copied post says "this week" for the current week and "the week of <Monday>" for a past week', async () => {
  const html = read(on, 'changelog/index.html');
  const page = runPage(html, { search: '?share=1', now: '2026-12-30T17:00:00Z' });
  page.boxes[0].button.handlers[0]();
  page.boxes[1].button.handlers[0]();
  await flush();
  assert.equal(
    page.clipboardWrites[0],
    ["Here's what's new in Happli this week:", '- Book an appointment at a custom time that is not in the time list.', '- See exact cents for taxes, tips, balances and refunds.', '- Manage appointments more easily on phones, tablets and computers.', "See everything we've shipped: https://gohappli.com/changelog/"].join('\n'),
  );
  assert.equal(page.clipboardWrites[1].split('\n')[0], "Here's what's new in Happli the week of Dec 21:");
  assert.ok(page.clipboardWrites[1].includes('- Review gift cards & packages in one place.'));
  assert.equal(page.boxes[0].status.textContent, 'Copied. Paste it into Facebook.');
  // a week later the same page describes the old current week by its date
  const next = runPage(html, { search: '?share=1', now: '2027-01-05T17:00:00Z' });
  next.boxes[0].button.handlers[0]();
  await flush();
  assert.equal(next.clipboardWrites[0].split('\n')[0], "Here's what's new in Happli the week of Dec 28:");
});

test('if the clipboard API rejects the script tries the textarea fallback before reporting failure', async () => {
  const html = read(on, 'changelog/index.html');
  const ok = runPage(html, { search: '?share=1', clipboard: 'reject', exec: true });
  ok.boxes[0].button.handlers[0]();
  await flush();
  assert.equal(ok.areas.length, 1, 'the fallback ran');
  assert.ok(ok.areas[0].value.startsWith("Here's what's new in Happli this week:\n"));
  assert.deepEqual(ok.areas[0].selection, [0, ok.areas[0].value.length], 'setSelectionRange for older iOS');
  assert.equal(ok.boxes[0].button.focused, 1, 'focus returns to the button');
  assert.equal(ok.boxes[0].status.textContent, 'Copied. Paste it into Facebook.');

  const none = runPage(html, { search: '?share=1', clipboard: 'none', exec: true });
  none.boxes[0].button.handlers[0]();
  await flush();
  assert.equal(none.boxes[0].status.textContent, 'Copied. Paste it into Facebook.');

  const bad = runPage(html, { search: '?share=1', clipboard: 'reject', exec: false });
  bad.boxes[0].button.handlers[0]();
  await flush();
  assert.equal(bad.boxes[0].status.textContent, 'Could not copy on this device.');
  assert.doesNotMatch(bad.boxes[0].status.textContent, /select/i, 'it does not tell people to select text that is not on the page');
});

test('pressing a copy button again clears the earlier message timer', async () => {
  const page = runPage(read(on, 'changelog/index.html'), { search: '?share=1' });
  const click = page.boxes[0].button.handlers[0];
  click();
  await flush();
  click();
  await flush();
  assert.equal(page.timers.length, 2);
  assert.equal(page.timers[0].cleared, true);
  assert.equal(page.timers[1].cleared, false);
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
