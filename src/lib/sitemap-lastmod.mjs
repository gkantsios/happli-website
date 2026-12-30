// Sitemap <lastmod> for every URL, from one checked-in map: src/config/sitemap-lastmod.json (route -> the
// America/New_York calendar date of the page's last real content change). @astrojs/sitemap writes each date as
// midnight UTC in W3C datetime form (2026-12-30T00:00:00.000Z); the date part is the New York day.
// - No git calls and no fallback date. Cloudflare Workers Builds clones shallowly, so git history can't date pages.
// - A sitemap URL missing from the map, a map entry with no sitemap URL, a date in the future, a blog or compare
//   article whose date doesn't match its frontmatter updatedDate ?? pubDate, or a hub older than its newest article
//   fails the build (sitemapLastmodCheck, below). @astrojs/sitemap swallows errors thrown in serialize and skips
//   writing the sitemap, so the check runs after it, on the files it wrote.
// When a page's content changes or a new page ships, update its entry (and the hub's, for a new article) in the same
// change. Rules: .seo/GUARDRAILS.md.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const MAP_FILE = 'src/config/sitemap-lastmod.json';
export const TIME_ZONE = 'America/New_York';

const root = path.resolve(import.meta.dirname, '../..');
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const ARTICLE = /^\/(blog|compare)\/([^/]+)\/$/;
const HUB = /^\/(blog|compare)\/$/;

const nyFormat = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });

/** YYYY-MM-DD in America/New_York for a Date or date string; a bare YYYY-MM-DD is kept as written. Undefined if invalid. */
export function nyDate(value) {
  if (!value) return undefined;
  if (typeof value === 'string' && DAY.test(value.trim())) return value.trim();
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.valueOf()) ? undefined : nyFormat.format(d);
}

const isRealDay = (day) => DAY.test(day) && new Date(`${day}T00:00:00Z`).toISOString().slice(0, 10) === day;

/** The route -> date map. Throws if a route or date is malformed. */
export function loadMap(file = path.join(root, MAP_FILE)) {
  const { pages } = JSON.parse(readFileSync(file, 'utf8'));
  if (!pages || typeof pages !== 'object') throw new Error(`[sitemap-lastmod] ${MAP_FILE} has no "pages" object`);
  for (const [route, day] of Object.entries(pages)) {
    if (!/^\/(.*\/)?$/.test(route)) throw new Error(`[sitemap-lastmod] ${MAP_FILE}: route "${route}" must start and end with "/"`);
    if (typeof day !== 'string' || !isRealDay(day)) throw new Error(`[sitemap-lastmod] ${MAP_FILE}: "${route}" has "${day}", not a YYYY-MM-DD date`);
  }
  return pages;
}

const pages = loadMap();

/** lastmod (YYYY-MM-DD) for a sitemap URL. Throws if the map has no entry for it. */
export function lastmodFor(url, map = pages) {
  const { pathname } = new URL(url);
  const day = map[pathname];
  if (!day) throw new Error(`[sitemap-lastmod] ${pathname} has no entry in ${MAP_FILE}`);
  return day;
}

/** { date: updatedDate ?? pubDate, pubDate } from src/content/<collection>/<slug>.md(x) frontmatter, as New York days. */
export function articleDates(collection, slug) {
  for (const ext of ['md', 'mdx']) {
    const file = path.join(root, 'src/content', collection, `${slug}.${ext}`);
    if (!existsSync(file)) continue;
    const front = readFileSync(file, 'utf8').match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? '';
    const field = (name) => front.match(new RegExp(`^${name}:\\s*['"]?([^'"\\n]+)`, 'm'))?.[1]?.trim();
    const pubDate = nyDate(field('pubDate'));
    return { date: nyDate(field('updatedDate')) ?? pubDate, pubDate };
  }
  return undefined;
}

/**
 * Everything wrong between the sitemap's routes and the map, as messages (empty when all is well).
 * @param {string[]} routes pathnames in the sitemap
 */
export function mapProblems(routes, map = pages, today = nyDate(new Date())) {
  const problems = [];
  const inSitemap = new Set(routes);
  for (const route of routes) {
    const day = map[route];
    if (!day) {
      problems.push(`${route} is in the sitemap but has no entry in ${MAP_FILE}. Add it with the date of its last content change.`);
      continue;
    }
    if (day > today) problems.push(`${route} has ${day}, which is in the future (today is ${today} in ${TIME_ZONE}).`);
    const article = route.match(ARTICLE);
    if (article) {
      const front = articleDates(article[1], article[2]);
      if (!front?.date) problems.push(`${route} has no src/content/${article[1]}/${article[2]}.md(x) with a pubDate.`);
      else if (front.date !== day) problems.push(`${route} has ${day} in ${MAP_FILE} but ${front.date} in its frontmatter (updatedDate ?? pubDate). Make them match.`);
    }
    const hub = route.match(HUB);
    if (hub) {
      const newest = routes
        .map((r) => r.match(ARTICLE))
        .filter((m) => m?.[1] === hub[1])
        .map((m) => articleDates(m[1], m[2])?.pubDate)
        .filter(Boolean)
        .sort()
        .at(-1);
      if (newest && day < newest) problems.push(`${route} has ${day}, older than its newest article (${newest}). A hub changes when an article is added.`);
    }
  }
  for (const route of Object.keys(map)) {
    if (!inSitemap.has(route)) problems.push(`${route} is in ${MAP_FILE} but not in the sitemap. Remove the entry or fix the page.`);
  }
  return problems;
}

/** [{ route, lastmod }] from the sitemap-N.xml files @astrojs/sitemap wrote to dir. */
export function readBuiltSitemap(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => /^sitemap-\d+\.xml$/.test(f))
    .flatMap((f) => [...readFileSync(path.join(dir, f), 'utf8').matchAll(/<url>([\s\S]*?)<\/url>/g)])
    .map((m) => ({
      route: new URL(m[1].match(/<loc>\s*([^<\s]+)\s*<\/loc>/)[1]).pathname,
      lastmod: m[1].match(/<lastmod>\s*([^<\s]+)\s*<\/lastmod>/)?.[1],
    }));
}

/** Problems with the built sitemap in dir: missing file, a URL without the map's date, or any mapProblems. */
export function builtSitemapProblems(dir, map = pages, today) {
  const entries = readBuiltSitemap(dir);
  if (!entries.length) return [`No sitemap-N.xml with URLs in ${dir}. If @astrojs/sitemap logged "Error serializing pages", a URL is missing from ${MAP_FILE}.`];
  const problems = mapProblems(entries.map((e) => e.route), map, today);
  for (const { route, lastmod } of entries) {
    if (map[route] && lastmod?.slice(0, 10) !== map[route]) problems.push(`${route} was written with lastmod ${lastmod ?? '(none)'}, expected ${map[route]}.`);
  }
  return problems;
}

/**
 * Astro integration: list it after sitemap(). Fails the build when the sitemap and the map disagree.
 * map: the checked-in map plus any dates derived at build time (the changelog's, from its newest entry).
 */
export function sitemapLastmodCheck(map = pages) {
  return {
    name: 'sitemap-lastmod-check',
    hooks: {
      'astro:build:done': ({ dir, logger }) => {
        const out = fileURLToPath(dir);
        const problems = builtSitemapProblems(out, map);
        if (problems.length) throw new Error(`[sitemap-lastmod] ${problems.length} problem(s):\n- ${problems.join('\n- ')}`);
        logger.info(`every sitemap URL (${readBuiltSitemap(out).length}) has its lastmod from ${MAP_FILE}`);
      },
    },
  };
}
