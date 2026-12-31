// The curated backfill (src/config/changelog-backfill.json and src/config/changelog-backfill-images/): the public entries
// from before the automation. Every entry must pass the same validator the Worker applies, and every image must be what its
// name says. Run with `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import sharp from 'sharp';
import { IMAGE_SRC_RE, MAX_IMAGE_BYTES, MAX_IMAGE_WIDTH, parseEntries, parseEntry, textProblem } from '../../src/lib/changelog-entry.ts';
import { facebookPost, groupByWeek } from '../../src/lib/changelog-weeks.ts';
import { loadChangelog } from '../../src/lib/changelog.ts';
import backfill from '../../src/config/changelog-backfill.json' with { type: 'json' };
import removals from '../../src/config/changelog-removals.json' with { type: 'json' };
import fixtures from '../../src/config/changelog-fixtures.json' with { type: 'json' };

const imageDir = new URL('../../src/config/changelog-backfill-images/', import.meta.url);
const parsed = parseEntries(backfill.entries, Number.POSITIVE_INFINITY, { backfill: true });
assert.ok(parsed.ok, parsed.ok ? '' : parsed.error);
const entries = parsed.value;

test('the backfill is not empty and every entry passes the Worker validator', () => {
  assert.equal(entries.length, 28, '12 from December plus 16 from November and December');
  assert.equal(parseEntries(backfill.entries, 2000, { backfill: true }).ok, true);
  assert.equal(new Set(entries.map((e) => e.text)).size, entries.length, 'no two entries say the same thing');
});

test('every backfill date is a plain November or December 2026 day (the New York merge day, never a timestamp)', () => {
  for (const e of entries) assert.match(e.date, /^2026-(?:11-(?:0[2-9]|[12]\d|30)|12-(?:0[1-9]|[12]\d|3[01]))$/, e.id);
});

// The 12 December entries approved in the first backfill: their ids must never change (a stored entry with the same id replaces one).
const DECEMBER_IDS = [
  '68aa76b71d8aec7c989c6d675616eef1', 'd7803026fbb994128866620ae0d8de6c', '6650ded4af66e08da18a46b8176e7334', '130a22ec1c3fc062ce71eb7c640fd7ef',
  'cd6e69a0f18798af3cb076b1ac1468ba', '356ae1956dc47c9c348d0fdfd98eb890', '5a0e45b58372eae3217556bdbb417bac', '0dc61611936128ff0efb487e6395906f',
  '7fec97bd269cd95b2bcb68048351d3f8', 'ab0deeb9262c7d0e8bba1405a89615c4', 'f71d3d5a391d465ca1c7db51b3794f0e', 'b3a50c08286f7abf3510a430ee928242',
];
// The 16 later entries: each id is SHA-256("happli-changelog:backfill:v1:" + its topic key), first 32 hex, so the key reproduces the id.
const NEW_TOPICS: Record<string, string> = {
  'visit-notes-edit-delete': '2026-11-04',
  'retail-products-supplies': '2026-11-05',
  'booking-page-texting-terms-link': '2026-11-10',
  'booking-approval-per-service': '2026-11-13',
  'website-chat-own-site': '2026-11-13',
  'google-review-replies': '2026-11-23',
  'studio-ai-switch': '2026-11-23',
  'leads-in-marketing': '2026-11-23',
  'website-tab-and-settings': '2026-11-24',
  'email-offers-separate-from-texts': '2026-11-25',
  'import-marketing-consent-clients': '2026-12-18',
  'phone-safe-area-edges': '2026-11-25',
  'six-digit-sign-in-code': '2026-11-25',
  'booking-review-deposit-summary': '2026-11-25',
  'settings-links-and-billing-cards': '2026-12-08',
  'iphone-app-on-app-store': '2026-12-16',
};
const idFor = (key: string) => createHash('sha256').update(`happli-changelog:backfill:v1:${key}`).digest('hex').slice(0, 32);

test('ids are unique and stable: the 12 December ids are unchanged and each new id is the hash of its topic key', () => {
  assert.equal(new Set(entries.map((e) => e.id)).size, entries.length, 'no id twice');
  for (const id of DECEMBER_IDS) assert.ok(entries.some((e) => e.id === id), `December entry ${id} is still there`);
  assert.equal(entries.length, DECEMBER_IDS.length + Object.keys(NEW_TOPICS).length);
  for (const [key, date] of Object.entries(NEW_TOPICS)) {
    const entry = entries.find((e) => e.id === idFor(key));
    assert.ok(entry, `topic ${key}`);
    assert.equal(entry.date, date, `${key} date`);
    assert.ok(!DECEMBER_IDS.includes(entry.id));
  }
});

test('the iPhone app entry is the one headline: pinned first in its week, with one App Store button and nothing else linked', () => {
  const withLink = entries.filter((e) => e.link);
  const headlines = entries.filter((e) => e.headline);
  assert.deepEqual(withLink.map((e) => e.id), [idFor('iphone-app-on-app-store')]);
  assert.deepEqual(headlines.map((e) => e.id), [idFor('iphone-app-on-app-store')]);
  assert.deepEqual(withLink[0]!.link, { label: 'App Store', href: 'https://apps.apple.com/us/app/happli/id6839446516' });
  assert.equal(withLink[0]!.date, '2026-12-16');
  const week = groupByWeek(entries).find((w) => w.start === '2026-12-14')!;
  assert.equal(week.entries[0]!.id, withLink[0]!.id, 'first in its week although the week has newer entries');
  assert.ok(week.entries.length > 1);
});

test('the new entries fall in the right New York weeks, including the November ones, and past-week Facebook posts say "the week of"', () => {
  const weeks = groupByWeek(entries);
  assert.deepEqual(weeks.map((w) => w.start), ['2026-12-28', '2026-12-14', '2026-12-07', '2026-11-30', '2026-11-23', '2026-11-09', '2026-11-02']);
  const nov23 = weeks.find((w) => w.start === '2026-11-23')!;
  assert.equal(nov23.entries.length, 8);
  const nov2 = weeks.find((w) => w.start === '2026-11-02')!;
  assert.deepEqual(nov2.entries.map((e) => e.id), [idFor('retail-products-supplies'), idFor('visit-notes-edit-delete')]);
  const post = facebookPost(nov2.entries, nov2.start, false);
  assert.match(post, /^Here\u2019s what\u2019s new in Happli for the week of Nov 2:\n\n- You can now sell retail products at checkout/);
  assert.match(post, /\n- You can now edit or delete a visit note, and notes are easier to read/);
  assert.match(post, /\n\nSee everything we\u2019ve shipped: https:\/\/gohappli\.com\/changelog\/$/);
  assert.doesNotMatch(post, /apps\.apple\.com/, 'the post is the plain sentences; the page and feed carry the button');
});

test('a link or headline is accepted only from the backfill file, never from the Worker or storage', () => {
  const headline = entries.find((e) => e.headline)!;
  assert.equal(parseEntry(headline, { backfill: true }).ok, true);
  assert.equal(parseEntry(headline).ok, false, 'the Worker validator rejects an entry with a link');
  assert.equal(parseEntry({ ...headline, link: undefined }).ok, false, 'and one with only the headline mark');
  assert.equal(parseEntries([headline]).ok, false);
  assert.equal(parseEntry({ id: headline.id, date: headline.date, text: headline.text }).ok, true);
});

test('ids are 32 lowercase hex characters (SHA-256 of "happli-changelog:backfill:v1:" + a topic key), never the live job\'s scheme or a PR number', () => {
  for (const e of entries) assert.match(e.id, /^[0-9a-f]{32}$/, e.id);
  const live = (sha: string) => createHash('sha256').update(`happli-changelog:v1:${sha}`).digest('hex').slice(0, 32);
  // The live job hashes a different preimage, so the two id spaces cannot meet; spot-check the distinct prefixes.
  const backfillId = (key: string) => createHash('sha256').update(`happli-changelog:backfill:v1:${key}`).digest('hex').slice(0, 32);
  assert.notEqual(live('a'.repeat(40)), backfillId('a'.repeat(40)));
  assert.equal(entries.filter((e) => e.id === backfillId('custom-time-booking')).length, 1, 'the scheme in the README reproduces a real id');
});

test('entry text and image alt text read as plain public sentences', () => {
  for (const e of entries) {
    assert.equal(textProblem(e.text), null, e.text);
    if (e.image) assert.equal(textProblem(e.image.alt), null, e.image.alt);
    assert.doesNotMatch(e.text, /\b(?:PR|pull request|commit|merge[d]?|issue)\b|#\d/i, e.text);
  }
});

test('every image is a WebP named by its own SHA-256, at most 1 MB and 1600 wide, with no metadata, and nothing else is in the folder', async () => {
  const files = readdirSync(imageDir).sort();
  const referenced = entries.flatMap((e) => (e.image ? [IMAGE_SRC_RE.exec(e.image.src)![1]!] : []));
  assert.ok(referenced.length >= 1);
  assert.equal(new Set(referenced).size, referenced.length, 'one image per entry, never shared');
  assert.deepEqual(files, referenced.map((h) => `${h}.webp`).sort(), 'no orphan image and no missing image');
  for (const e of entries) {
    if (!e.image) continue;
    const hash = IMAGE_SRC_RE.exec(e.image.src)![1]!;
    const bytes = readFileSync(new URL(`${hash}.webp`, imageDir));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), hash, 'the file name is the hash of its bytes');
    assert.ok(bytes.byteLength < MAX_IMAGE_BYTES);
    assert.equal(bytes.subarray(0, 4).toString('latin1'), 'RIFF');
    assert.equal(bytes.subarray(8, 12).toString('latin1'), 'WEBP');
    const meta = await sharp(bytes).metadata();
    assert.equal(meta.format, 'webp');
    assert.ok(meta.width! <= MAX_IMAGE_WIDTH);
    assert.deepEqual([e.image.width, e.image.height], [meta.width, meta.height], 'the entry states the real size');
    for (const key of ['exif', 'icc', 'xmp', 'iptc', 'tifftagPhotoshop'] as const) assert.equal(meta[key], undefined, `no ${key} metadata`);
    assert.doesNotMatch(bytes.toString('latin1'), /EXIF|XMP|ICCP/);
  }
});

test('the removal list starts empty and the backfill never reuses a fixture id', () => {
  assert.deepEqual(removals.ids, []);
  const fx = new Set(fixtures.entries.map((e) => e.id));
  for (const e of entries) assert.ok(!fx.has(e.id));
});

test('loaded for a build, the real backfill is merged with the live entries, newest first, and a live entry of the same id wins', async () => {
  const stored = { id: entries[0]!.id, date: '2027-01-05', text: 'The stored wording of this entry wins here.' };
  const fetchImpl = (async () => Response.json({ entries: [stored, { id: 'live0001', date: '2027-01-06', text: 'A brand new change that shipped after launch.' }] })) as typeof fetch;
  const out = await loadChangelog({ env: { CHANGELOG_ENABLED: 'true' }, fetchImpl });
  assert.equal(out.source, 'live');
  assert.equal(out.entries.length, entries.length + 1, 'every backfill entry shows, plus the new live one');
  assert.deepEqual(out.entries.slice(0, 2).map((e) => e.id), ['live0001', stored.id]);
  assert.equal(out.entries.find((e) => e.id === stored.id)!.text, stored.text);
  const empty = await loadChangelog({ env: { CHANGELOG_ENABLED: 'true' }, fetchImpl: (async () => Response.json({ entries: [] })) as typeof fetch });
  assert.deepEqual(empty.entries.map((e) => e.id).sort(), entries.map((e) => e.id).sort());
});
