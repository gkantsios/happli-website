// The build-time loader (src/lib/changelog.ts): off by default, reads only from the site's own Worker (or fixtures
// for previews), merges the backfill, applies the removal list, and fails the build rather than ship bad data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_DATA_URL, loadChangelog } from '../../src/lib/changelog.ts';
import fixtures from '../../src/config/changelog-fixtures.json' with { type: 'json' };

const entry = (id: string, date: string, text = `Entry number ${id} is now live.`) => ({ id, date, text });
const liveFetch = (entries: unknown, status = 200) => {
  const urls: string[] = [];
  const fn = (async (url: string | URL) => {
    urls.push(String(url));
    return status === 200 ? Response.json({ entries }) : new Response('nope', { status });
  }) as typeof fetch;
  return { fn, urls };
};
const noFetch = (async () => {
  throw new Error('fetch must not be called');
}) as typeof fetch;
const on = { CHANGELOG_ENABLED: 'true' };

test('off by default: nothing is read, nothing is returned', async () => {
  for (const env of [{}, { CHANGELOG_ENABLED: 'false' }, { CHANGELOG_ENABLED: '1' }, { CHANGELOG_ENABLED: 'TRUE' }, { CHANGELOG_ENABLED: 'true ' }]) {
    assert.deepEqual(await loadChangelog({ env, fetchImpl: noFetch }), { enabled: false, source: 'off', entries: [] }, JSON.stringify(env));
  }
});

test('on: reads the public entries from the site Worker, newest first', async () => {
  const { fn, urls } = liveFetch([entry('aaaaaa01', '2026-12-20'), entry('aaaaaa02', '2026-12-29T10:00:00Z')]);
  const out = await loadChangelog({ env: on, fetchImpl: fn, backfill: { entries: [] }, removals: { ids: [] } });
  assert.equal(out.source, 'live');
  assert.deepEqual(out.entries.map((x) => x.id), ['aaaaaa02', 'aaaaaa01']);
  assert.deepEqual(urls, [DEFAULT_DATA_URL]);
  assert.equal(DEFAULT_DATA_URL, 'https://gohappli.com/api/changelog/entries');
});

test('the backfill is merged in, a stored entry replaces a backfill one with the same id, and removals win', async () => {
  const { fn } = liveFetch([entry('aaaaaa01', '2026-12-29', 'Stored wording replaces the backfill wording.'), entry('aaaaaa03', '2026-12-30')]);
  const out = await loadChangelog({
    env: on,
    fetchImpl: fn,
    backfill: { entries: [entry('aaaaaa01', '2026-12-10', 'Backfill wording for the first entry here.'), entry('aaaaaa02', '2026-12-11')] },
    removals: { ids: ['aaaaaa03'] },
  });
  assert.deepEqual(out.entries.map((x) => [x.id, x.text]), [['aaaaaa01', 'Stored wording replaces the backfill wording.'], ['aaaaaa02', 'Entry number aaaaaa02 is now live.']]);
});

test('a failed read, a bad response or one invalid entry fails the build', async () => {
  const opts = { env: on, backfill: { entries: [] }, removals: { ids: [] }, retryDelayMs: 0 };
  await assert.rejects(loadChangelog({ ...opts, fetchImpl: liveFetch([], 500).fn }), /could not read the entries/);
  await assert.rejects(loadChangelog({ ...opts, fetchImpl: liveFetch([], 404).fn }), /could not read the entries/);
  await assert.rejects(loadChangelog({ ...opts, fetchImpl: (async () => { throw new Error('offline'); }) as typeof fetch }), /offline/);
  await assert.rejects(loadChangelog({ ...opts, fetchImpl: (async () => new Response('<html>', { status: 200 })) as typeof fetch }), /could not read/);
  await assert.rejects(loadChangelog({ ...opts, fetchImpl: liveFetch([entry('aaaaaa01', '2026-12-20', 'Visit gohappli.com for the new booking page.')]).fn }), /\[changelog\].*text/);
  await assert.rejects(loadChangelog({ ...opts, fetchImpl: liveFetch({ not: 'a list' }).fn }), /must be a list/);
  await assert.rejects(loadChangelog({ ...opts, fetchImpl: liveFetch([]).fn, backfill: { entries: [{ id: 'x' }] } }), /changelog-backfill/);
  await assert.rejects(loadChangelog({ ...opts, fetchImpl: liveFetch([]).fn, removals: { ids: 'nope' } }), /removal list/);
  await assert.rejects(loadChangelog({ env: { ...on, CHANGELOG_SOURCE: 'github' }, fetchImpl: noFetch }), /CHANGELOG_SOURCE/);
});

test('a 5xx is retried; a 4xx is not', async () => {
  let calls = 0;
  const flaky = (async () => (++calls < 3 ? new Response('busy', { status: 503 }) : Response.json({ entries: [entry('aaaaaa01', '2026-12-20')] }))) as typeof fetch;
  const out = await loadChangelog({ env: on, fetchImpl: flaky, backfill: { entries: [] }, removals: { ids: [] }, retryDelayMs: 0 });
  assert.equal(out.entries.length, 1);
  assert.equal(calls, 3);
  calls = 0;
  const gone = (async () => (calls++, new Response('no', { status: 404 }))) as typeof fetch;
  await assert.rejects(loadChangelog({ env: on, fetchImpl: gone, retryDelayMs: 0 }));
  assert.equal(calls, 1);
});

test('fixtures (previews and tests only) load without any network, and never on Cloudflare builds', async () => {
  const out = await loadChangelog({ env: { ...on, CHANGELOG_SOURCE: 'fixtures' }, fetchImpl: noFetch });
  assert.equal(out.source, 'fixtures');
  assert.equal(out.entries.length, fixtures.entries.length);
  await assert.rejects(loadChangelog({ env: { ...on, CHANGELOG_SOURCE: 'fixtures', WORKERS_CI: '1' }, fetchImpl: noFetch }), /previews and tests only/);
  await assert.rejects(loadChangelog({ env: { ...on, CHANGELOG_SOURCE: 'fixtures', CF_PAGES: '1' }, fetchImpl: noFetch }), /previews and tests only/);
  // fixtures are ignored entirely while the flag is off
  assert.equal((await loadChangelog({ env: { CHANGELOG_SOURCE: 'fixtures' }, fetchImpl: noFetch })).enabled, false);
});

test('a link or headline in the checked-in backfill is allowed; the same in an entry read from the Worker fails the build', async () => {
  const link = { label: 'App Store', href: 'https://apps.apple.com/us/app/happli/id6839446516' };
  const fromBackfill = await loadChangelog({ env: on, fetchImpl: liveFetch([]).fn, backfill: { entries: [{ ...entry('bf000001', '2026-12-16'), link, headline: true }] } });
  assert.deepEqual(fromBackfill.entries.map((x) => [x.id, x.link, x.headline]), [['bf000001', link, true]]);
  const bad = { ...entry('live0001', '2026-12-30'), link };
  await assert.rejects(loadChangelog({ env: on, fetchImpl: liveFetch([bad]).fn, backfill: { entries: [entry('bf000001', '2026-12-16')] } }), /\[changelog\].*unknown fields/);
  await assert.rejects(loadChangelog({ env: on, fetchImpl: liveFetch([{ ...entry('live0001', '2026-12-30'), headline: true }]).fn, backfill: { entries: [entry('bf000001', '2026-12-16')] } }), /unknown fields/);
  // a hostile link in the backfill file stops the build too
  for (const href of ['http://apps.apple.com/us/app/happli/id6839446516', 'https://evil.example/us/app/happli/id6839446516']) {
    await assert.rejects(loadChangelog({ env: on, fetchImpl: liveFetch([]).fn, backfill: { entries: [{ ...entry('bf000001', '2026-12-16'), link: { label: 'App Store', href } }] } }), /\[changelog\].*link href/);
  }
});
