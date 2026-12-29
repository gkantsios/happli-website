import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FALLBACK_DATE, lastmodFor, w3cDate } from '../../src/lib/sitemap-lastmod.mjs';

const W3C_DATE = /^\d{4}-\d{2}-\d{2}$/;

test('w3cDate formats dates and date strings as YYYY-MM-DD in UTC', () => {
  assert.equal(w3cDate('2026-11-22T12:00:00-05:00'), '2026-11-22');
  assert.equal(w3cDate(new Date('2026-10-15')), '2026-10-15');
  assert.equal(w3cDate('not a date'), undefined);
});

test('articles use updatedDate, falling back to pubDate', () => {
  assert.equal(lastmodFor('https://gohappli.com/compare/vagaro/'), '2026-11-23');
  assert.equal(lastmodFor('https://gohappli.com/compare/vagaro-vs-square/'), '2026-11-22');
  assert.equal(lastmodFor('https://gohappli.com/blog/best-spray-tan-booking-software/'), '2026-12-29');
});

test('every page gets a W3C date, with a fallback for unknown sources', () => {
  for (const p of ['/', '/pricing/', '/privacy/', '/blog/', '/compare/']) assert.match(lastmodFor(`https://gohappli.com${p}`), W3C_DATE);
  assert.equal(lastmodFor('https://gohappli.com/no-such-page/'), FALLBACK_DATE);
});
