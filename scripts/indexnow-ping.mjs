#!/usr/bin/env node
// Tells IndexNow (Bing, Yandex, Seznam, Naver and others; Google doesn't use it) which gohappli.com URLs to
// recrawl. Run by .github/workflows/indexnow.yml after every push to main.
//
//   node scripts/indexnow-ping.mjs                      every URL in the live sitemap
//   node scripts/indexnow-ping.mjs /pricing/ /blog/x/   only these URLs (paths or full gohappli.com URLs)
//   node scripts/indexnow-ping.mjs --dry-run            print what would be sent, POST nothing
//   node scripts/indexnow-ping.mjs --wait 240           wait 240 seconds first (the deploy lags the merge)
//   node scripts/indexnow-ping.mjs --changed-since 2026-12-28   only sitemap URLs with <lastmod> on or after that date
//
// Submitting the whole sitemap on every deploy is noise to IndexNow (.claude/skills/seo/references/lanes/technical.md,
// repair class 4), so the workflow passes --changed-since on pushes; a manual run with no options sends everything.
// Before submitting it checks that the key file is live at KEY_LOCATION and matches, retrying while the
// deploy catches up. The key is public by design (IndexNow reads it from the site), so it isn't a secret.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const HOST = 'gohappli.com';
export const ORIGIN = `https://${HOST}`;
export const KEY = '975a3ed7c3c69fc7ce07e95f6d1870a3';
export const KEY_LOCATION = `${ORIGIN}/${KEY}.txt`;
export const SITEMAP_URL = `${ORIGIN}/sitemap-index.xml`;
export const ENDPOINT = 'https://api.indexnow.org/indexnow';

const RETRIES = Number(process.env.INDEXNOW_RETRIES ?? 10);
const RETRY_WAIT_MS = Number(process.env.INDEXNOW_RETRY_WAIT_MS ?? 30_000);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** The <loc> values in a sitemap or sitemap index. */
export function locs(xml) {
  return [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, '&'));
}

/** { loc, lastmod } for each <url> in a urlset (lastmod is undefined when missing). */
export function urlEntries(xml) {
  return [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].map((m) => ({
    loc: locs(m[1])[0],
    lastmod: m[1].match(/<lastmod>\s*([^<\s]+)\s*<\/lastmod>/)?.[1],
  }));
}

/** Entries changed on or after `since` (YYYY-MM-DD). Entries without a lastmod are kept, to be safe. */
export function changedSince(entries, since) {
  if (!since) return entries;
  return entries.filter((e) => !e.lastmod || e.lastmod.slice(0, 10) >= since);
}

/** Full https://gohappli.com URL for a path or URL; undefined for other hosts. */
export function normalizeUrl(input) {
  let url;
  try {
    url = new URL(input, ORIGIN);
  } catch {
    return undefined;
  }
  if (url.hostname.replace(/^www\./, '') !== HOST) return undefined;
  url.protocol = 'https:';
  url.hostname = HOST;
  url.hash = '';
  return url.href;
}

/** The IndexNow JSON body. */
export function payload(urls) {
  return { host: HOST, key: KEY, keyLocation: KEY_LOCATION, urlList: urls };
}

async function get(url) {
  const res = await fetch(url, { headers: { 'user-agent': 'happli-indexnow-ping' }, redirect: 'follow' });
  if (!res.ok) throw new Error(`GET ${url}: HTTP ${res.status}`);
  return res.text();
}

/** Every page in the sitemap as { loc, lastmod }, following sitemap index entries. */
async function sitemapEntries(start, fetchText = get, seen = new Set()) {
  if (seen.has(start)) return [];
  seen.add(start);
  const xml = await fetchText(start);
  if (/<sitemapindex[\s>]/.test(xml)) {
    const nested = [];
    for (const child of locs(xml)) nested.push(...(await sitemapEntries(child, fetchText, seen)));
    return nested;
  }
  return urlEntries(xml);
}

/** Every page URL in the sitemap. */
export async function sitemapUrls(start, fetchText = get) {
  return (await sitemapEntries(start, fetchText)).map((e) => e.loc);
}

/** Local dist/ sitemaps, for a dry run when the live site can't be reached. */
function localSitemapEntries() {
  const root = path.resolve(import.meta.dirname, '..');
  const dist = existsSync(path.join(root, 'dist/client')) ? path.join(root, 'dist/client') : path.join(root, 'dist');
  if (!existsSync(dist)) return [];
  return readdirSync(dist)
    .filter((f) => /^sitemap-\d+\.xml$/.test(f))
    .flatMap((f) => urlEntries(readFileSync(path.join(dist, f), 'utf8')));
}

/** True once the live key file holds exactly the key. Retries while the deploy catches up. */
async function keyIsLive(retries) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const body = (await get(`${KEY_LOCATION}?check=${Date.now()}`)).trim();
      if (body === KEY) {
        console.log(`Key file is live: ${KEY_LOCATION}`);
        return true;
      }
      console.log(`Attempt ${attempt}/${retries}: ${KEY_LOCATION} doesn't match the key yet.`);
    } catch (err) {
      console.log(`Attempt ${attempt}/${retries}: ${err.message}`);
    }
    if (attempt < retries) await sleep(RETRY_WAIT_MS);
  }
  return false;
}

async function submit(urls) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json; charset=utf-8' },
      body: JSON.stringify(payload(urls)),
    });
    const text = (await res.text()).trim();
    console.log(`IndexNow responded HTTP ${res.status} ${res.statusText}${text ? `: ${text.slice(0, 300)}` : ''}`);
    // 200 OK and 202 Accepted (key check pending) are both success.
    if (res.status === 200 || res.status === 202) return true;
    // 429 and 5xx are worth another try; 400, 403 and 422 mean the request itself is wrong.
    if (res.status !== 429 && res.status < 500) return false;
    if (attempt < 3) await sleep(RETRY_WAIT_MS);
  }
  return false;
}

async function main(argv) {
  const dryRun = argv.includes('--dry-run');
  const option = (name) => {
    const at = argv.indexOf(name);
    return at >= 0 ? argv[at + 1] : undefined;
  };
  const waitSeconds = Number(option('--wait') ?? 0);
  const since = option('--changed-since') || undefined;
  if (since && !/^\d{4}-\d{2}-\d{2}$/.test(since)) {
    console.error(`--changed-since needs a YYYY-MM-DD date, got "${since}".`);
    return 1;
  }
  const valueAt = new Set(['--wait', '--changed-since'].map((n) => argv.indexOf(n)).filter((i) => i >= 0).map((i) => i + 1));
  const args = argv.filter((a, i) => !a.startsWith('--') && !valueAt.has(i));

  if (waitSeconds > 0 && !dryRun) {
    console.log(`Waiting ${waitSeconds}s for the deploy to finish...`);
    await sleep(waitSeconds * 1000);
  }

  // Wait for the key before reading the sitemap, so a fresh deploy's sitemap is the one read.
  if (dryRun) {
    const live = await keyIsLive(1);
    if (!live) console.log('(dry run) The key file isn\'t live yet; a real run would retry, then stop without submitting.');
  } else if (!(await keyIsLive(RETRIES))) {
    console.error(`The key file at ${KEY_LOCATION} never matched. Nothing submitted.`);
    return 1;
  }

  let urls;
  if (args.length) {
    urls = args.map(normalizeUrl);
    const bad = args.filter((_, i) => !urls[i]);
    if (bad.length) console.warn(`Skipping URLs not on ${HOST}: ${bad.join(', ')}`);
  } else {
    let entries;
    try {
      entries = await sitemapEntries(SITEMAP_URL);
    } catch (err) {
      if (!dryRun) throw err;
      console.log(`(dry run) Couldn't read the live sitemap (${err.message}); using dist/ instead.`);
      entries = localSitemapEntries();
    }
    if (!entries.length) {
      console.error('The sitemap has no URLs.');
      return 1;
    }
    const changed = changedSince(entries, since);
    if (since) console.log(`${changed.length} of ${entries.length} sitemap URLs changed on or after ${since}.`);
    urls = changed.map((e) => normalizeUrl(e.loc));
  }
  urls = [...new Set(urls.filter(Boolean))];
  if (!urls.length) {
    console.log('Nothing to submit.');
    return 0;
  }

  console.log(`${urls.length} URL${urls.length === 1 ? '' : 's'} for ${HOST}:`);
  for (const u of urls) console.log(`  ${u}`);

  if (dryRun) {
    console.log(`(dry run) Would POST to ${ENDPOINT}:`);
    console.log(JSON.stringify(payload(urls), null, 2));
    return 0;
  }
  return (await submit(urls)) ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (err) => {
      console.error(err);
      process.exit(1);
    },
  );
}

