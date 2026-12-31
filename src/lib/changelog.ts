// The loader for the public changelog ("What's new"). Runs at build time only.
//
// - Off (the default): returns nothing and touches nothing. See src/lib/changelog-flag.ts.
// - On, CHANGELOG_SOURCE unset or "live": reads the public entries from the site's own Worker
//   (GET /api/changelog/entries, worker/changelog.ts, backed by Cloudflare KV), merges them with the checked-in
//   backfill (src/config/changelog-backfill.json), and drops the ids on the removal list
//   (src/config/changelog-removals.json). The data is already public and sanitized; this build holds no GitHub token
//   and no Cloudflare credential. A failed read, or one entry that fails validation, FAILS THE BUILD, so the previous
//   site stays live rather than a half-empty or unsafe one going out.
// - On, CHANGELOG_SOURCE=fixtures: reads src/config/changelog-fixtures.json instead, for previews and tests only.
//   It refuses to run on Cloudflare's build servers (WORKERS_CI / CF_PAGES), so fixtures can never ship.
import backfillFile from '../config/changelog-backfill.json';
import removalsFile from '../config/changelog-removals.json';
import { byNewest, parseEntries, type ChangelogEntry, type ParseOptions } from './changelog-entry';
import { changelogEnabled } from './changelog-flag';

export const DEFAULT_DATA_URL = 'https://gohappli.com/api/changelog/entries';

type Env = Record<string, string | undefined>;
export type LoadOptions = {
  env?: Env;
  fetchImpl?: typeof fetch;
  backfill?: unknown;
  removals?: unknown;
  retryDelayMs?: number;
};
export type Changelog = { enabled: boolean; source: 'off' | 'fixtures' | 'live'; entries: ChangelogEntry[] };

const fail = (message: string): never => {
  throw new Error(`[changelog] ${message}`);
};

// Only the checked-in backfill may carry a link or a headline mark; entries read from the Worker (KV) never do, and one that
// does fails the build like any other invalid entry.
function validated(raw: unknown, what: string, options: ParseOptions = {}): ChangelogEntry[] {
  const parsed = parseEntries(raw, Number.POSITIVE_INFINITY, options);
  return parsed.ok ? parsed.value : fail(`${what}: ${parsed.error}`);
}

function removalIds(raw: unknown): Set<string> {
  const ids = (raw as { ids?: unknown } | null)?.ids;
  if (!Array.isArray(ids) || ids.some((id) => typeof id !== 'string')) return fail('the removal list needs an "ids" list of strings');
  return new Set(ids as string[]);
}

async function fetchLive(url: string, fetchImpl: typeof fetch, retryDelayMs: number): Promise<ChangelogEntry[]> {
  let last = 'no attempt';
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetchImpl(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(15_000) });
      if (res.ok) {
        const body = (await res.json()) as { entries?: unknown };
        return validated(body.entries, `the entries read from ${url}`);
      }
      last = `HTTP ${res.status}`;
      if (res.status < 500) break; // a 4xx will not get better by asking again
    } catch (e) {
      if (e instanceof Error && e.message.startsWith('[changelog]')) throw e; // invalid data: do not retry
      last = e instanceof Error ? e.message : String(e);
    }
    if (attempt < 3) await new Promise((r) => setTimeout(r, retryDelayMs * attempt));
  }
  return fail(`could not read the entries from ${url} (${last}). The build stops so the current site stays live.`);
}

export async function loadChangelog(options: LoadOptions = {}): Promise<Changelog> {
  const env = options.env ?? process.env;
  if (!changelogEnabled(env)) return { enabled: false, source: 'off', entries: [] };

  const source = env.CHANGELOG_SOURCE ?? 'live';
  if (source === 'fixtures') {
    if (env.WORKERS_CI || env.CF_PAGES) fail('CHANGELOG_SOURCE=fixtures is for previews and tests only and cannot run on Cloudflare builds');
    const fixtures = (await import('../config/changelog-fixtures.json')).default as { entries: unknown };
    return { enabled: true, source: 'fixtures', entries: validated(fixtures.entries, 'changelog-fixtures.json').sort(byNewest) };
  }
  if (source !== 'live') fail(`CHANGELOG_SOURCE must be "live" or "fixtures", not "${source}"`);

  const live = await fetchLive(env.CHANGELOG_DATA_URL ?? DEFAULT_DATA_URL, options.fetchImpl ?? fetch, options.retryDelayMs ?? 1000);
  const backfillSource = (options.backfill ?? backfillFile) as { entries?: unknown };
  const backfill = validated(backfillSource.entries ?? [], 'changelog-backfill.json', { backfill: true });
  const removed = removalIds(options.removals ?? removalsFile);
  const byId = new Map<string, ChangelogEntry>();
  for (const entry of [...backfill, ...live]) byId.set(entry.id, entry); // stored entries replace backfill ones
  const entries = [...byId.values()].filter((e) => !removed.has(e.id)).sort(byNewest);
  return { enabled: true, source: 'live', entries };
}

let cached: Promise<Changelog> | undefined;
/**
 * The changelog for this build, read once. Throws when the changelog is on but has nothing to show: an empty page
 * must never go out as an indexable page (and the sitemap has no date to give it).
 */
export function getChangelog(): Promise<Changelog> {
  cached ??= loadChangelog().then((changelog) => {
    if (changelog.enabled && changelog.entries.length === 0) fail('the changelog is on but has no entries to show');
    return changelog;
  });
  return cached;
}
