// The curated backfill (src/config/changelog-backfill.json and src/config/changelog-backfill-images/): the public entries
// from before the automation. Every entry must pass the same validator the Worker applies, and every image must be what its
// name says. Run with `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import sharp from 'sharp';
import { IMAGE_SRC_RE, MAX_IMAGE_BYTES, MAX_IMAGE_WIDTH, parseEntries, textProblem } from '../../src/lib/changelog-entry.ts';
import { loadChangelog } from '../../src/lib/changelog.ts';
import backfill from '../../src/config/changelog-backfill.json' with { type: 'json' };
import removals from '../../src/config/changelog-removals.json' with { type: 'json' };
import fixtures from '../../src/config/changelog-fixtures.json' with { type: 'json' };

const imageDir = new URL('../../src/config/changelog-backfill-images/', import.meta.url);
const parsed = parseEntries(backfill.entries);
assert.ok(parsed.ok, parsed.ok ? '' : parsed.error);
const entries = parsed.value;

test('the backfill is not empty and every entry passes the Worker validator', () => {
  assert.ok(entries.length >= 10);
  assert.equal(parseEntries(backfill.entries, 2000).ok, true);
  assert.equal(new Set(entries.map((e) => e.text)).size, entries.length, 'no two entries say the same thing');
});

test('every backfill date is a plain December 2026 day (the New York merge day, never a timestamp)', () => {
  for (const e of entries) assert.match(e.date, /^2026-12-(0[1-9]|[12]\d|3[01])$/, e.id);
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
