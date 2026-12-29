// Sitemap <lastmod> for every URL, from real content dates (never the build date). Dates are days; @astrojs/sitemap
// writes them as midnight UTC in W3C datetime form (2026-12-29T00:00:00.000Z).
// - blog and compare articles: frontmatter updatedDate ?? pubDate
// - the /blog/ and /compare/ hubs: their newest article, or the hub page's last commit if later
// - every other page: the last git commit that touched its source file(s)
// Cloudflare's Workers Builds image has git, but its clone depth isn't documented. When git is missing, or the
// clone is shallow and a file's last commit is the shallow boundary (so its real date is unknown), the page gets
// FALLBACK_DATE instead. This never throws, so it can't fail the build.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

/** Used when no content or git date can be found. Move it forward when the whole site is reviewed. */
export const FALLBACK_DATE = '2026-12-29';

const root = path.resolve(import.meta.dirname, '../..');

/** W3C date (YYYY-MM-DD, UTC) from a Date or date string, or undefined. */
export function w3cDate(value) {
  if (!value) return undefined;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.valueOf()) ? undefined : d.toISOString().slice(0, 10);
}

const latest = (dates) => dates.filter(Boolean).sort().at(-1);

function git(args) {
  try {
    return execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return undefined;
  }
}

let gitInfo;
/** { available, shallow, boundary: Set of shallow-boundary commit hashes }. Logged once per build. */
function gitState() {
  if (gitInfo) return gitInfo;
  const shallowFlag = git(['rev-parse', '--is-shallow-repository']);
  if (shallowFlag === undefined) {
    gitInfo = { available: false, shallow: false, boundary: new Set() };
  } else {
    const shallow = shallowFlag === 'true';
    const boundary = new Set();
    if (shallow) {
      const file = git(['rev-parse', '--git-path', 'shallow']);
      const full = file && path.resolve(root, file);
      if (full && existsSync(full)) for (const line of readFileSync(full, 'utf8').split('\n')) if (line.trim()) boundary.add(line.trim());
    }
    gitInfo = { available: true, shallow, boundary };
  }
  const how = !gitInfo.available ? 'git unavailable' : gitInfo.shallow ? 'shallow clone' : 'full history';
  console.log(`[sitemap-lastmod] ${how}; pages without a known date use ${FALLBACK_DATE}`);
  return gitInfo;
}

/** Date of the last commit touching any of these files, or undefined if unknown. */
function gitDate(files) {
  const state = gitState();
  if (!state.available || !files.length) return undefined;
  const out = git(['log', '-1', '--format=%H %cI', '--', ...files]);
  if (!out) return undefined;
  const [hash, date] = out.split(' ');
  // In a shallow clone the boundary commit looks like it added every file, so its date says nothing.
  if (state.boundary.has(hash)) return undefined;
  return w3cDate(date);
}

/** Frontmatter updatedDate ?? pubDate of src/content/<collection>/<slug>.md(x); undefined for drafts. */
function contentDate(collection, slug) {
  for (const ext of ['md', 'mdx']) {
    const file = path.join(root, 'src/content', collection, `${slug}.${ext}`);
    if (!existsSync(file)) continue;
    const front = readFileSync(file, 'utf8').match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? '';
    const field = (name) => front.match(new RegExp(`^${name}:\\s*['"]?([^'"\\n]+)`, 'm'))?.[1]?.trim();
    if (field('draft') === 'true') return undefined;
    return w3cDate(field('updatedDate')) ?? w3cDate(field('pubDate'));
  }
  return undefined;
}

function collectionDates(collection) {
  const dir = path.join(root, 'src/content', collection);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => /\.mdx?$/.test(f))
    .map((f) => contentDate(collection, f.replace(/\.mdx?$/, '')));
}

/** Source files behind a static page: the page itself, plus the legal HTML or pricing config it renders. */
function pageSources(pathname) {
  const name = pathname.replace(/^\/|\/$/g, '') || 'index';
  const files = [`src/pages/${name}.astro`, `src/pages/${name}/index.astro`, `src/legal/${name}.html`];
  if (name === 'pricing' || name === 'signup') files.push('src/config/pricing.ts');
  return files.filter((f) => existsSync(path.join(root, f)));
}

const cache = new Map();
/** lastmod (YYYY-MM-DD) for a sitemap URL. Always returns a date. */
export function lastmodFor(url) {
  const { pathname } = new URL(url);
  if (cache.has(pathname)) return cache.get(pathname);
  let date;
  const article = pathname.match(/^\/(blog|compare)\/([^/]+)\/?$/);
  const hub = pathname.match(/^\/(blog|compare)\/?$/);
  if (article) date = contentDate(article[1], article[2]);
  else if (hub) date = latest([...collectionDates(hub[1]), gitDate(pageSources(pathname))]);
  else date = gitDate(pageSources(pathname));
  date ??= FALLBACK_DATE;
  cache.set(pathname, date);
  return date;
}
