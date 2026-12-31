// The "What's new" page is OFF unless the build sets CHANGELOG_ENABLED=true. This test builds the site into temporary
// folders and reads what a visitor (or a crawler) would get: the default build has no changelog anywhere, and a
// build with the flag on and fixtures renders the page, the copy button, the RSS feed and the sitemap entry.
// Run with `npm test`.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import backfill from '../../src/config/changelog-backfill.json' with { type: 'json' };
import { groupByWeek } from '../../src/lib/changelog-weeks.ts';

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

// The real thing, as launch will run it: flag on, source "live", reading the Worker's entries (here a local stand-in that
// has nothing stored yet) and the checked-in backfill, not the fixtures. Async, so the stand-in can answer while Astro builds.
async function buildLiveWithBackfill(stored: unknown[] = [], buildDate = '2026-12-31') {
  const server = createServer((_req, res) => res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ entries: stored })));
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const port = (server.address() as { port: number }).port;
  mkdirSync(join(root, 'node_modules/.cache'), { recursive: true });
  const out = mkdtempSync(join(root, 'node_modules/.cache/happli-changelog-'));
  const env: Record<string, string | undefined> = { ...process.env, CHANGELOG_ENABLED: 'true', CHANGELOG_DATA_URL: `http://127.0.0.1:${port}/api/changelog/entries`, CHANGELOG_BUILD_DATE: buildDate };
  for (const name of ['CHANGELOG_SOURCE', 'WORKERS_CI', 'CF_PAGES']) delete env[name];
  try {
    await new Promise<void>((resolve, reject) => execFile(join(root, 'node_modules/.bin/astro'), ['build', '--outDir', out], { cwd: root, env }, (e) => (e ? reject(e) : resolve())));
  } finally {
    server.close();
  }
  return out;
}

let off = '';
let on = '';
let live = '';
before(async () => {
  off = build().out;
  on = build({ CHANGELOG_ENABLED: 'true', CHANGELOG_SOURCE: 'fixtures' }).out;
  live = await buildLiveWithBackfill();
});
after(() => {
  for (const dir of [off, on, live]) if (dir) rmSync(dir, { recursive: true, force: true });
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
  assert.match(html, /<title>What\u2019s new \| Happli<\/title>/);
  assert.match(html, /<meta property="og:title" content="What\u2019s new \| Happli"/);
  assert.match(html, /<meta name="twitter:title" content="What\u2019s new \| Happli"/);
  assert.match(html, /<h1[^>]*>What\u2019s new<\/h1>/);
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
  assert.match(counts[0], /^3 improvements (this|that) week$/);
  assert.equal(counts[1], '2 improvements that week');
  assert.equal(counts[2], '3 improvements that week');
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
function runPage(html: string, opts: { images?: 'ok' | 'failed-already' | 'fails-later'; search?: string; now?: string; clipboard?: 'ok' | 'reject' | 'throw' | 'none'; exec?: boolean; clock?: { now: number } } = {}) {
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
  const images = [...html.matchAll(/<figure\b[^>]*>\s*(<img\b[^>]*>)/g)].map((m) => {
    const frame = el();
    const mode = opts.images ?? 'ok';
    const img = { ...el(attrsOf(m[1])), parentNode: frame, complete: mode !== 'fails-later', naturalWidth: mode === 'ok' ? 100 : 0 };
    return { img, frame };
  });
  const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).find((c) => c.includes('data-post-body'))!;
  assert.ok(script, 'the page script is there');
  const clipboardWrites: string[] = [];
  const areas: { value: string; selection?: [number, number] }[] = [];
  const timers: { id: number; cleared: boolean }[] = [];
  const docListeners: Record<string, (() => void)[]> = {};
  // The page's clock: a test can move it after the page has loaded (opts.clock.now), as when a page is left open overnight.
  const clock = opts.clock ?? { now: 0 };
  clock.now = Date.parse(opts.now ?? '2026-12-30T17:00:00Z');
  class FakeDate extends Date {
    constructor(...args: ConstructorParameters<typeof Date> | []) {
      if (args.length) super(...(args as [string]));
      else super(clock.now);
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
        : { clipboard: { writeText: (t: string) => {
            if (opts.clipboard === 'throw') throw new Error('SecurityError: blocked');
            return opts.clipboard === 'reject' ? Promise.reject(new Error('denied')) : (clipboardWrites.push(t), Promise.resolve());
          } } },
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
      querySelectorAll: (sel: string) => (sel === '.entry img' ? images.map((i) => i.img) : sel === '.week' ? weeks : sel === '.copy' ? boxes.map((b) => b.box) : []),
      createElement: () => {
        const area = { value: '', style: {} as Record<string, string>, setAttribute() {}, focus() {}, select() {}, setSelectionRange(a: number, b: number) { rec.selection = [a, b]; }, remove() {} };
        const rec: { value: string; selection?: [number, number] } = { value: '' };
        areas.push(rec);
        return Object.defineProperty(area, 'value', { get: () => rec.value, set: (v: string) => (rec.value = v) });
      },
      hidden: false,
      addEventListener: (type: string, fn: () => void) => void (docListeners[type] ??= []).push(fn),
      body: { appendChild() {} },
      execCommand: () => opts.exec !== false,
    },
  };
  vm.runInNewContext(script, sandbox);
  return { images, weeks, boxes, clipboardWrites, areas, timers, docListeners, clock };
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
  assert.equal(weeks[0].kids['.count'].textContent, '3 improvements this week');
  assert.equal(weeks[1].kids['.count'].textContent, '2 improvements that week');
  const later = runPage(html, { now: '2027-01-05T17:00:00Z' });
  assert.equal(later.weeks[0].kids['.count'].textContent, '3 improvements that week');
});

test('a screenshot that cannot load is hidden with its frame (already failed, or failing later), with or without ?share=1', () => {
  const html = read(on, 'changelog/index.html');
  const liveHtml = read(live, 'changelog/index.html');
  const css = [...liveHtml.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n').replace(/\[data-astro-cid-[a-z0-9]+\]/g, '');
  assert.ok(css.includes('figure[hidden]{display:none}'), 'a hidden figure is not shown (it is display:flex otherwise)');
  const figures = (html.match(/<figure\b/g) ?? []).length;
  for (const search of ['', '?share=1']) {
    const fine = runPage(html, { search });
    assert.ok(figures > 0);
    assert.equal(fine.images.length, figures);
    for (const { frame } of fine.images) assert.equal(frame.hidden, false);
    const already = runPage(html, { search, images: 'failed-already' });
    for (const { frame } of already.images) assert.equal(frame.hidden, true, 'an image that had already failed');
    const later = runPage(html, { search, images: 'fails-later' });
    for (const { img, frame } of later.images) {
      assert.equal(frame.hidden, false, 'not yet failed: still shown');
      assert.equal(img.handlers.length, 1);
      img.handlers[0]();
      assert.equal(frame.hidden, true, 'hidden once it fails');
    }
  }
  // the share buttons still work with a failed image
  const page = runPage(html, { search: '?share=1', images: 'failed-already' });
  assert.equal(page.boxes[0].button.handlers.length, 1);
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
    ['Here\u2019s what\u2019s new in Happli this week:', '', '- Book an appointment at a custom time that is not in the time list.', '- See exact cents for taxes, tips, balances and refunds.', '- Manage appointments more easily on phones, tablets and computers.', '', 'See everything we\u2019ve shipped: https://gohappli.com/changelog/'].join('\n'),
  );
  assert.equal(page.clipboardWrites[1].split('\n')[0], 'Here\u2019s what\u2019s new in Happli for the week of Dec 21:');
  assert.ok(page.clipboardWrites[1].includes('- Review gift cards & packages in one place.'));
  assert.equal(page.boxes[0].status.textContent, 'Copied. Paste it into Facebook.');
  // a week later the same page describes the old current week by its date
  const next = runPage(html, { search: '?share=1', now: '2027-01-05T17:00:00Z' });
  next.boxes[0].button.handlers[0]();
  await flush();
  assert.equal(next.clipboardWrites[0].split('\n')[0], 'Here\u2019s what\u2019s new in Happli for the week of Dec 28:');
});

test('if the clipboard API rejects the script tries the textarea fallback before reporting failure', async () => {
  const html = read(on, 'changelog/index.html');
  const ok = runPage(html, { search: '?share=1', clipboard: 'reject', exec: true });
  ok.boxes[0].button.handlers[0]();
  await flush();
  assert.equal(ok.areas.length, 1, 'the fallback ran');
  assert.ok(ok.areas[0].value.startsWith('Here\u2019s what\u2019s new in Happli this week:\n\n'));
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

test('"this week" is decided at the click: a page left open across Monday midnight New York time copies the right wording', async () => {
  const html = read(on, 'changelog/index.html');
  // Opened late Sunday Dec 27 (11:30 PM New York): the week of Dec 21 is the current week, Dec 28 has not started.
  const clock = { now: 0 };
  const page = runPage(html, { search: '?share=1', now: '2026-12-28T04:30:00Z', clock });
  const count = (i: number) => page.weeks[i].kids['.count'].textContent;
  assert.equal(count(1), '2 improvements this week');
  assert.equal(count(0), '3 improvements that week');
  // Click before midnight: Dec 21 is "this week".
  page.boxes[1].button.handlers[0]();
  await flush();
  assert.equal(page.clipboardWrites[0].split('\n')[0], 'Here\u2019s what\u2019s new in Happli this week:');
  // Midnight passes with the page still open (12:30 AM Monday Dec 28, New York). Nothing re-ran by itself.
  clock.now = Date.parse('2026-12-28T05:30:00Z');
  assert.equal(count(1), '2 improvements this week', 'no timer: the label is only refreshed when something happens');
  page.boxes[1].button.handlers[0]();
  await flush();
  assert.equal(page.clipboardWrites[1].split('\n')[0], 'Here\u2019s what\u2019s new in Happli for the week of Dec 21:', 'the old week is now a past week');
  assert.equal(count(1), '2 improvements that week', 'the count label follows the click');
  assert.equal(count(0), '3 improvements this week', 'and the new current week says so');
  page.boxes[0].button.handlers[0]();
  await flush();
  assert.equal(page.clipboardWrites[2].split('\n')[0], 'Here\u2019s what\u2019s new in Happli this week:');
  // Not just at the click: coming back to the tab refreshes the labels too.
  clock.now = Date.parse('2027-01-04T17:00:00Z');
  assert.equal(count(0), '3 improvements this week');
  assert.equal(page.docListeners.visibilitychange?.length, 1);
  page.docListeners.visibilitychange[0]();
  assert.equal(count(0), '3 improvements that week');
});

test('a clipboard call that throws straight away still ends in a message, never a silent failure', async () => {
  const html = read(on, 'changelog/index.html');
  // No fallback either: the failure message.
  const bad = runPage(html, { search: '?share=1', clipboard: 'throw', exec: false });
  assert.doesNotThrow(() => bad.boxes[0].button.handlers[0]());
  await flush();
  assert.equal(bad.boxes[0].status.textContent, 'Could not copy on this device.');
  assert.equal(bad.timers.length, 1, 'the message clears itself like the others');
  // With the textarea fallback available it still gets copied, as after a rejection.
  const ok = runPage(html, { search: '?share=1', clipboard: 'throw', exec: true });
  ok.boxes[0].button.handlers[0]();
  await flush();
  assert.equal(ok.areas.length, 1);
  assert.equal(ok.boxes[0].status.textContent, 'Copied. Paste it into Facebook.');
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
  assert.match(rss, /<title>What\u2019s new in Happli<\/title>/);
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

test('a live build reads the real backfill: every entry renders, newest first, in its New York week, and no fixture leaks in', () => {
  const html = read(live, 'changelog/index.html');
  // Newest week first; inside a week newest first, except that the headline entry is pinned first.
  const expected = groupByWeek(backfill.entries as never).flatMap((w) => w.entries);
  const rendered = [...html.matchAll(/<li class="entry(?: headline)?" id="([a-f0-9]{32})"[^>]*>([\s\S]*?)<\/li>/g)];
  assert.deepEqual(rendered.map((m) => m[1]), expected.map((e) => e.id));
  for (const [i, m] of rendered.entries()) {
    assert.equal(text(m[2].match(/<p class="text"[^>]*>([\s\S]*?)<\/p>/)![1]), expected[i].text.replace(/'/g, '\u2019'));
    assert.match(m[2], new RegExp(`<time class="when" datetime="${expected[i].date}"[^>]*>`));
  }
  const weeks = [...html.matchAll(/<section class="week"[^>]*data-week-start="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(weeks, ['2026-12-28', '2026-12-14', '2026-12-07', '2026-11-30', '2026-11-23', '2026-11-09', '2026-11-02'], 'the weeks of Dec 21 and Nov 16 have no entry, so they are not shown');
  assert.doesNotMatch(html, /FIXTURE|fx-[0-9a-f]{8}|e678c23b|githubusercontent|user-attachments/);
  assert.equal([...html.matchAll(/<li class="entry(?: headline)?"/g)].length, backfill.entries.length);
  assert.equal(backfill.entries.length, 28);
});

test('a live build shows the iPhone app headline first in its week with a "New" tag and one App Store button', () => {
  const html = read(live, 'changelog/index.html');
  const week = html.match(/<section class="week"[^>]*data-week-start="2026-12-14"[\s\S]*?<\/section>/)![0];
  const first = week.match(/<li class="([^"]*)" id="([a-f0-9]{32})"/)!;
  assert.equal(first[1], 'entry headline');
  assert.equal(first[2], backfill.entries.find((e) => 'headline' in e)!.id);
  const item = week.match(/<li class="entry headline"[\s\S]*?<\/li>/)![0];
  assert.match(item, /<span class="new"[^>]*>New<\/span>/);
  const anchors = [...html.matchAll(/<a\b[^>]*href="https:\/\/apps\.apple\.com[^"]*"[^>]*>/g)].map((m) => m[0]);
  assert.equal(anchors.length, 1, 'one App Store link on the page');
  assert.match(anchors[0]!, /href="https:\/\/apps\.apple\.com\/us\/app\/happli\/id6839446516"/);
  assert.match(anchors[0]!, /rel="noopener"/);
  assert.match(anchors[0]!, /aria-label="App Store: The Happli iPhone app is now on the App Store/);
  assert.match(item, />\s*App Store\s*<\/a>/);
  assert.equal([...html.matchAll(/class="new"/g)].length, 1, 'only the headline is tagged');
  assert.doesNotMatch(html.replace(anchors[0]!, ''), /apps\.apple\.com/, 'no other link or mention of the store');
});

test('a live build serves each backfill image at /changelog/img/<sha256>.webp from dist, exactly the checked-in bytes, and no other image', () => {
  const html = read(live, 'changelog/index.html');
  const withImage = backfill.entries.filter((e) => 'image' in e && e.image);
  assert.ok(withImage.length >= 1);
  const built = readdirSync(join(live, 'changelog/img')).sort();
  assert.deepEqual(built, withImage.map((e) => e.image!.src.split('/').pop()!).sort());
  for (const e of withImage) {
    const hash = e.image!.src.slice('/changelog/img/'.length, -'.webp'.length);
    const bytes = readFileSync(join(live, 'changelog/img', `${hash}.webp`));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), hash);
    assert.match(html, new RegExp(`<img[^>]*src="${e.image!.src}"[^>]*alt="${e.image!.alt}"[^>]*width="${e.image!.width}"[^>]*height="${e.image!.height}"[^>]*loading="lazy"`));
  }
  assert.equal([...html.matchAll(/<img\b[^>]*\bsrc="\/changelog\/img\//g)].length, withImage.length);
});

test('a live build lists every backfill entry in the feed and dates the sitemap entry by the newest one', () => {
  const rss = read(live, 'changelog/rss.xml');
  assert.equal([...rss.matchAll(/<item>/g)].length, backfill.entries.length);
  assert.equal([...rss.matchAll(/<item>/g)].length, 28);
  // the App Store link is in the headline item's description text and its HTML content, and nowhere else
  const items = rss.split('<item>').slice(1);
  const withStore = items.filter((i) => i.includes('apps.apple.com'));
  assert.equal(withStore.length, 1);
  assert.match(withStore[0]!, /<description>[^<]*App Store: https:\/\/apps\.apple\.com\/us\/app\/happli\/id6839446516<\/description>/);
  // content:encoded is escaped HTML
  assert.match(withStore[0]!, /&lt;a href=&quot;https:\/\/apps\.apple\.com\/us\/app\/happli\/id6839446516&quot; rel=&quot;noopener&quot;&gt;App Store&lt;\/a&gt;/);
  assert.match(sitemap(live), /<loc>https:\/\/gohappli\.com\/changelog\/<\/loc><lastmod>2026-12-30T00:00:00\.000Z<\/lastmod>/);
});

test('a stored entry is added to the backfill by a live build, and a stored one with a backfill id replaces it', async () => {
  const replaced = backfill.entries[0]!;
  const dir = await buildLiveWithBackfill([
    { id: 'aaaaaa01', date: '2026-12-30', text: 'A brand new change that shipped after launch.' },
    { id: replaced.id, date: replaced.date, text: 'The stored wording of this entry wins here.' },
  ]);
  try {
    const html = read(dir, 'changelog/index.html');
    assert.equal([...html.matchAll(/<li class="entry(?: headline)?"/g)].length, backfill.entries.length + 1);
    assert.match(html, /A brand new change that shipped after launch\./);
    assert.match(html, /The stored wording of this entry wins here\./);
    assert.doesNotMatch(html, new RegExp(replaced.text.slice(0, 30)));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a live build shows curly apostrophes everywhere visitors read text, and the stored data stays plain ASCII', () => {
  const html = read(live, 'changelog/index.html');
  const withApostrophe = backfill.entries.filter((e) => e.text.includes("'"));
  assert.ok(withApostrophe.length >= 2, 'the backfill has apostrophes to show');
  for (const e of withApostrophe) {
    assert.match(html, new RegExp(e.text.replace(/'/g, '\u2019').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), e.id);
    assert.ok(!html.includes(e.text.replace(/&/g, '&#38;')), 'no straight version of the entry on the page');
  }
  assert.match(html, /<h1[^>]*>What\u2019s new<\/h1>/);
  // the copy tool's attributes carry the curly wording too (the copied post is built from them)
  assert.match(html, /data-post-head-now="Here\u2019s what\u2019s new in Happli this week:"/);
  assert.match(html, /data-post-head-past="Here\u2019s what\u2019s new in Happli for the week of Dec 28:"/);
  assert.ok(/data-post-body="[^"]*We\u2019re|you\u2019re|they\u2019re|replies to these texts aren\u2019t|client\u2019s/i.test(html));
  assert.match(html, /See everything we\u2019ve shipped: https:\/\/gohappli\.com\/changelog\//);
  assert.doesNotMatch(html.slice(html.indexOf('<main'), html.indexOf('</main>')).replace(/<script[\s\S]*?<\/script>/g, ''), /\w'\w/, 'no straight apostrophe left in the main text');
  for (const e of backfill.entries) assert.ok(!e.text.includes('\u2019') && !(e.image?.alt ?? '').includes('\u2019'), 'storage stays ASCII');
  const rss = read(live, 'changelog/rss.xml');
  assert.match(rss, /<title>What\u2019s new in Happli<\/title>/);
  for (const e of withApostrophe) assert.ok(rss.includes(e.text.replace(/'/g, '\u2019')), `rss: ${e.id}`);
  assert.doesNotMatch(rss, /\w(&apos;|')\w/, 'no straight apostrophe in the feed text');
});

test('narrow images are centered, never stretched past their own pixels and reserve their space; the wide one fills the card', () => {
  const html = read(live, 'changelog/index.html');
  const css = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n').replace(/\[data-astro-cid-[a-z0-9]+\]/g, '');
  // the minifier reorders declarations, so each rule is read by its selector and its declarations checked one by one
  const rule = (selector: string) => css.match(new RegExp(`(?:^|\\})${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\{([^}]*)\\}`))?.[1]?.split(';') ?? [];
  for (const d of ['display:flex', 'justify-content:center']) assert.ok(rule('figure').includes(d), `figure ${d}`);
  for (const d of ['max-width:100%', 'height:auto']) assert.ok(rule('img').includes(d), `img ${d}`);
  assert.ok(!rule('img').includes('width:auto'), 'the width attribute stays in charge, so the space is reserved before the image loads');
  assert.ok(rule('.portrait img').includes('max-width:min(100%,420px)'));
  for (const e of backfill.entries) {
    if (!('image' in e) || !e.image) continue;
    const fig = html.match(new RegExp(`<figure([^>]*)>\\s*<img[^>]*src="${e.image.src}"`));
    assert.ok(fig, e.id);
    assert.equal(/class="portrait"/.test(fig[1]), e.image.height > e.image.width, `${e.id} portrait class`);
  }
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

test('the "New" tag is decided at build time: present through day 30 after the headline entry, gone after', async () => {
  const tagged = (html: string) => [...html.matchAll(/<span class="new"[^>]*>New<\/span>/g)].length;
  const on30 = await buildLiveWithBackfill([], '2027-01-15');
  const off31 = await buildLiveWithBackfill([], '2027-01-16');
  try {
    assert.equal(tagged(read(on30, 'changelog/index.html')), 1);
    const late = read(off31, 'changelog/index.html');
    assert.equal(tagged(late), 0);
    assert.match(late, /<li class="entry headline"/, 'the headline stays pinned and keeps its App Store button; only the tag is time-limited');
    assert.match(late, /href="https:\/\/apps\.apple\.com\//);
  } finally {
    rmSync(on30, { recursive: true, force: true });
    rmSync(off31, { recursive: true, force: true });
  }
});
