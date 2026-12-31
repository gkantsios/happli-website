// The public changelog entry: its shape and the rules every entry must pass, shared by the Worker (which
// re-validates what the happli-coo Action sends) and the site build (which re-validates what it reads back).
// Pure: no network, no clock, no Astro. Imported by worker/changelog.ts and src/lib/changelog.ts.
//
// The text rules are a minimal port of the allowlist in happli-coo (src/lib/changelog/filter.ts, `sanitize`): plain
// ASCII, one sentence of at most 160 characters, no URL, email, phone number or markup. An entry that fails is
// rejected, never edited. This is a second line of defense: the real gate is that filter plus Code Review.

export const MAX_TEXT_LENGTH = 160;
export const MAX_IMAGE_BYTES = 1024 * 1024; // 1 MB
export const MAX_IMAGE_WIDTH = 1600;
export const MAX_IMAGE_HEIGHT = 4000;
export const MAX_ENTRIES_PER_REQUEST = 50;

/** Images are only ever served from this site's own path: /changelog/img/<sha256 of the file>.webp */
export const IMAGE_SRC_RE = /^\/changelog\/img\/([a-f0-9]{64})\.webp$/;
export const imageSrcFor = (hash: string) => `/changelog/img/${hash}.webp`;

export type ChangelogImage = { src: string; alt: string; width: number; height: number };
/** A button after the entry's text. Only the curated backfill may carry one (see ParseOptions); a stored entry never does. */
export type ChangelogLink = { label: string; href: string };
/**
 * date: ISO 8601, the first confirmed production deploy. id: opaque, stable, never a PR number.
 * link and headline exist only on the curated backfill's entries (parseEntry with { backfill: true }); the Worker and the
 * read of its stored entries never accept them, so a published (KV) entry stays link-free.
 */
export type ChangelogEntry = { id: string; date: string; text: string; image?: ChangelogImage; link?: ChangelogLink; headline?: true };
/** backfill: true only for the checked-in backfill file. Allows the `link` and `headline` fields. */
export type ParseOptions = { backfill?: boolean };

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };
const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

// ASCII letters and digits, a space and . , ' - ! ? : ; ( ) & % $ /  (the same set as happli-coo's allowlist).
const ALLOWED_CHARS = /^[A-Za-z0-9 .,'\-!?:;()&%$/]+$/;
const REJECT: readonly RegExp[] = [
  /\b(?:https?|ftp|file|mailto|tel|sms|data|javascript)\s*:/i, // URLs and other schemes
  /\/\//, // protocol-relative links
  /[A-Za-z0-9-]\.[A-Za-z]{2,}/, // a domain or file name
  /&(?:#\d+|#x[0-9a-f]+|[a-z]+);/i, // HTML entities
];

// Digits joined by anything that is not a letter, 7 or more digits in all (a phone number), or dotted digit groups.
function hasPhoneLikeRun(t: string): boolean {
  if (/\d+\.\d+\.\d+/.test(t)) return true;
  for (const run of t.match(/\d(?:[^A-Za-z]*\d)*/g) ?? []) if (run.replace(/\D/g, '').length >= 7) return true;
  return false;
}

// A "." that is neither the last character nor followed by a digit: how a domain hides ("gohappli .com", "x.studio").
function hasStrayDot(t: string): boolean {
  for (let i = 0; i < t.length; i++) if (t[i] === '.' && i !== t.length - 1 && !/\d/.test(t[i + 1] ?? '')) return true;
  return false;
}

/** Null when the text may be published exactly as given; otherwise why not. Never edits the text. */
export function textProblem(text: unknown): string | null {
  if (typeof text !== 'string') return 'not a string';
  if (text.length === 0 || text.length > MAX_TEXT_LENGTH) return `must be 1 to ${MAX_TEXT_LENGTH} characters`;
  if (!ALLOWED_CHARS.test(text)) return 'has a character outside plain ASCII letters, digits and basic punctuation';
  if (text !== text.replace(/\s+/g, ' ').trim()) return 'has extra or leading or trailing spaces';
  if (!/[A-Za-z]/.test(text)) return 'has no letters';
  if (text.split(' ').length < 3) return 'is shorter than three words';
  if (hasPhoneLikeRun(text)) return 'looks like a phone number or id';
  if (hasStrayDot(text)) return 'looks like a domain or file name';
  for (const re of REJECT) if (re.test(text)) return 'looks like a URL, domain or markup';
  if (/[.!?][')]*\s+\S/.test(text)) return 'is more than one sentence';
  return null;
}

const ID_RE = /^[a-z0-9][a-z0-9-]{5,63}$/;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2}))?$/;

/** True for YYYY-MM-DD or a full ISO 8601 timestamp that is a real calendar date. */
export function isIsoDate(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const m = DATE_RE.exec(value);
  if (!m) return false;
  const day = `${m[1]}-${m[2]}-${m[3]}`;
  const parsed = Date.parse(`${day}T00:00:00Z`);
  if (Number.isNaN(parsed) || new Date(parsed).toISOString().slice(0, 10) !== day) return false; // 2026-02-31, 2026-13-01
  return !Number.isNaN(Date.parse(value));
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const hasOnly = (o: Record<string, unknown>, keys: string[]) => Object.keys(o).every((k) => keys.includes(k));
const isDimension = (v: unknown, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= max;

export function parseImage(raw: unknown): Parsed<ChangelogImage> {
  if (!isObject(raw) || !hasOnly(raw, ['src', 'alt', 'width', 'height'])) return fail('image has unknown fields');
  const { src, alt, width, height } = raw;
  if (typeof src !== 'string' || !IMAGE_SRC_RE.test(src)) return fail('image src must be /changelog/img/<sha256>.webp');
  const altProblem = textProblem(alt);
  if (altProblem) return fail(`image alt ${altProblem}`);
  if (!isDimension(width, MAX_IMAGE_WIDTH)) return fail(`image width must be a whole number from 1 to ${MAX_IMAGE_WIDTH}`);
  if (!isDimension(height, MAX_IMAGE_HEIGHT)) return fail(`image height must be a whole number from 1 to ${MAX_IMAGE_HEIGHT}`);
  return { ok: true, value: { src, alt: alt as string, width, height } };
}

/** The only hosts a link may point to, over https. Exactly these names: no subdomain, no other port, no look-alike. */
export const LINK_HOSTS: readonly string[] = ['apps.apple.com'];
const LINK_LABEL_RE = /^[A-Za-z0-9][A-Za-z0-9 ]{0,28}[A-Za-z0-9]$/;
const LINK_PATH_RE = /^\/[A-Za-z0-9._~/-]+$/;

/** The link's href when it is an https URL on an allowed host, exactly as written (no credentials, port, query or fragment); else why not. */
export function hrefProblem(href: unknown): string | null {
  if (typeof href !== 'string' || href.length > 200) return 'must be a string of at most 200 characters';
  if (/[?#]/.test(href)) return 'must have no query or fragment'; // the raw text, so a bare trailing ? or # fails too (URL parsing hides those)
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return 'is not a URL';
  }
  if (url.protocol !== 'https:') return 'must use https';
  if (!LINK_HOSTS.includes(url.hostname)) return `must be on ${LINK_HOSTS.join(' or ')}`;
  if (url.port !== '' || url.username !== '' || url.password !== '') return 'must have no port or credentials';
  if (url.search !== '' || url.hash !== '') return 'must have no query or fragment';
  if (!LINK_PATH_RE.test(url.pathname) || url.href !== href) return 'must be a plain, canonical URL';
  return null;
}

export function parseLink(raw: unknown): Parsed<ChangelogLink> {
  if (!isObject(raw) || !hasOnly(raw, ['label', 'href']) || Object.keys(raw).length !== 2) return fail('link must have only a label and an href');
  const { label, href } = raw;
  if (typeof label !== 'string' || !LINK_LABEL_RE.test(label) || label.includes('  ')) return fail('link label must be 2 to 30 plain letters, digits and single spaces');
  const problem = hrefProblem(href);
  if (problem) return fail(`link href ${problem}`);
  return { ok: true, value: { label, href: href as string } };
}

/** One entry, strictly: unknown fields, a bad id or date, bad text, or a bad image all reject it. `link` and `headline` are unknown fields unless options.backfill. */
export function parseEntry(raw: unknown, options: ParseOptions = {}): Parsed<ChangelogEntry> {
  if (!isObject(raw) || !hasOnly(raw, options.backfill ? ['id', 'date', 'text', 'image', 'link', 'headline'] : ['id', 'date', 'text', 'image'])) return fail('entry has unknown fields');
  if (typeof raw.id !== 'string' || !ID_RE.test(raw.id)) return fail('entry id must be 6 to 64 characters of a-z, 0-9 and -');
  if (!isIsoDate(raw.date)) return fail('entry date must be an ISO 8601 date');
  const problem = textProblem(raw.text);
  if (problem) return fail(`entry text ${problem}`);
  const entry: ChangelogEntry = { id: raw.id, date: raw.date, text: raw.text as string };
  if (raw.image !== undefined) {
    const image = parseImage(raw.image);
    if (!image.ok) return image;
    entry.image = image.value;
  }
  if (raw.link !== undefined) {
    const link = parseLink(raw.link);
    if (!link.ok) return link;
    entry.link = link.value;
  }
  if (raw.headline !== undefined) {
    if (raw.headline !== true) return fail('entry headline must be true when present');
    entry.headline = true;
  }
  return { ok: true, value: entry };
}

/** A list of entries with no duplicate ids. */
export function parseEntries(raw: unknown, max = Number.POSITIVE_INFINITY, options: ParseOptions = {}): Parsed<ChangelogEntry[]> {
  if (!Array.isArray(raw)) return fail('entries must be a list');
  if (raw.length > max) return fail(`at most ${max} entries`);
  const seen = new Set<string>();
  const out: ChangelogEntry[] = [];
  for (const item of raw) {
    const entry = parseEntry(item, options);
    if (!entry.ok) return entry;
    if (seen.has(entry.value.id)) return fail('two entries share an id');
    seen.add(entry.value.id);
    out.push(entry.value);
  }
  return { ok: true, value: out };
}

/** Newest first; ties by id so the order never depends on how the entries arrived. */
export const byNewest = (a: ChangelogEntry, b: ChangelogEntry) =>
  Date.parse(b.date) - Date.parse(a.date) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
