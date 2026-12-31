// The rules every public changelog line must pass (src/lib/changelog-entry.ts): a minimal port of happli-coo's allowlist.
// Run with `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hrefProblem, isIsoDate, parseEntries, parseEntry, parseLink, textProblem } from '../../src/lib/changelog-entry.ts';

const HASH = 'a'.repeat(64);
const good = { id: 'abc123ef', date: '2026-12-30T15:20:00Z', text: 'See exact cents for taxes, tips, balances and refunds.' };

test('plain ASCII sentences pass', () => {
  for (const text of [
    'See exact cents for taxes, tips, balances and refunds.',
    "Book an appointment at a custom time that isn't in the list.",
    'Review gift cards & packages in one place.',
    'Save 20% on set-up with the new $5.00 starter pack!',
    'Clients now get a clear message if the phone number is invalid',
  ]) assert.equal(textProblem(text), null, text);
});

test('URLs, emails, phone numbers and domains are rejected', () => {
  for (const text of [
    'Read more at https://gohappli.com/changelog now.',
    'Visit www.gohappli.com for the new booking page.',
    'Visit gohappli.com for the new booking page.',
    'Visit gohappli .com for the new booking page.',
    'Email hello@gohappli.com about the new booking page.',
    'Call us on 704-555-0142 about the new booking page.',
    'Call us on (704) 555 0142 about the new booking page.',
    'Open //evil.example for the new booking page.',
    'Open javascript:alert(1) for the new booking page.',
    'Server 10.0.0.1 now books faster for everyone.',
  ]) assert.notEqual(textProblem(text), null, text);
});

test('markup, non-ASCII, odd spacing, length and shape are rejected', () => {
  for (const text of [
    'Book <b>faster</b> than ever before today.',
    'Book faster with the new “smart” calendar view.',
    'Café bookings are now faster for everyone.',
    'Book​faster with the new calendar view today.',
    'Book faster\nwith the new calendar view today.',
    ' Leading space is not allowed in a line.',
    'Two  spaces are not allowed in a line.',
    '',
    'Too short.',
    '12345 67890 12345.',
    'First sentence is fine. Second sentence is not.',
    `${'Faster booking '.repeat(11)}.`,
    'Booking &amp; checkout are now together on one screen.',
  ]) assert.notEqual(textProblem(text), null, JSON.stringify(text));
  assert.notEqual(textProblem(42), null);
  assert.notEqual(textProblem(undefined), null);
});

test('an entry needs a valid id, an ISO date and good text; unknown fields are rejected', () => {
  assert.equal(parseEntry(good).ok, true);
  assert.equal(parseEntry({ ...good, date: '2026-12-30' }).ok, true);
  assert.equal(parseEntry({ ...good, date: '2026-12-30T10:00:00-05:00' }).ok, true);
  for (const bad of [
    { ...good, id: 'PR-701' },
    { ...good, id: 'abc' },
    { ...good, date: '12/30/2026' },
    { ...good, date: '2026-02-31' },
    { ...good, date: 'tomorrow' },
    { ...good, text: 'Visit gohappli.com for the new booking page.' },
    { ...good, author: 'someone' },
    { ...good, image: undefined, extra: 1 },
    null,
    'text',
    [],
  ]) assert.equal(parseEntry(bad).ok, false, JSON.stringify(bad));
  assert.equal(isIsoDate('2026-12-30'), true);
  assert.equal(isIsoDate('2026-13-30'), false);
});

test('an image must be our own /changelog/img/<sha256>.webp path with good alt text and sizes', () => {
  const image = { src: `/changelog/img/${HASH}.webp`, alt: 'Sample appointment screen with demo data', width: 1200, height: 750 };
  assert.equal(parseEntry({ ...good, image }).ok, true);
  for (const bad of [
    { ...image, src: `https://evil.example/${HASH}.webp` },
    { ...image, src: `//evil.example/changelog/img/${HASH}.webp` },
    { ...image, src: `/changelog/img/${HASH}.png` },
    { ...image, src: `/changelog/img/${'A'.repeat(64)}.webp` },
    { ...image, src: `/changelog/img/../${HASH}.webp` },
    { ...image, src: `https://github.com/user-attachments/assets/${HASH}` },
    { ...image, alt: 'See https://gohappli.com for the new page' },
    { ...image, alt: '' },
    { ...image, width: 0 },
    { ...image, width: 1601 },
    { ...image, height: 1.5 },
    { ...image, height: '750' },
    { ...image, extra: true },
  ]) assert.equal(parseEntry({ ...good, image: bad }).ok, false, JSON.stringify(bad));
});

test('a list of entries rejects duplicate ids, non-lists and too many', () => {
  assert.equal(parseEntries([good]).ok, true);
  assert.equal(parseEntries([good, good]).ok, false);
  assert.equal(parseEntries({}).ok, false);
  assert.equal(parseEntries([good, { ...good, id: 'abc124ef' }], 1).ok, false);
});

const APP_STORE = 'https://apps.apple.com/us/app/happli/id6839446516';

test('a link is only for the backfill: every other validator call rejects it, and so does a headline mark', () => {
  const withLink = { ...good, link: { label: 'App Store', href: APP_STORE } };
  assert.equal(parseEntry(withLink).ok, false);
  assert.equal(parseEntry({ ...good, headline: true }).ok, false);
  assert.equal(parseEntries([withLink], 50).ok, false);
  const ok = parseEntry({ ...withLink, headline: true }, { backfill: true });
  assert.equal(ok.ok, true);
  assert.equal(parseEntry({ ...good, headline: false }, { backfill: true }).ok, false, 'a headline is true or absent');
  assert.equal(parseEntry({ ...good, headline: 'yes' }, { backfill: true }).ok, false);
  assert.equal(parseEntry({ ...good, extra: 1 }, { backfill: true }).ok, false, 'other unknown fields still fail');
});

test('link allowlist: https on exactly apps.apple.com, nothing else', () => {
  assert.equal(hrefProblem(APP_STORE), null);
  assert.equal(hrefProblem('https://apps.apple.com/app/id6839446516'), null);
  for (const bad of [
    'http://apps.apple.com/us/app/happli/id6839446516', // not https
    'https://apple.com/us/app/happli/id6839446516',
    'https://itunes.apple.com/us/app/happli/id6839446516',
    'https://www.apps.apple.com/us/app/happli/id6839446516',
    'https://apps.apple.com.evil.example/us/app/happli/id6839446516',
    'https://evil.example/apps.apple.com/us/app/happli/id6839446516',
    'https://apps.apple.com@evil.example/us/app/happli/id6839446516',
    'https://user:pass@apps.apple.com/us/app/happli/id6839446516',
    'https://apps.apple.com:8443/us/app/happli/id6839446516',
    'https://apps.apple.com/us/app/happli/id6839446516?x=1',
    'https://apps.apple.com/us/app/happli/id6839446516#top',
    'https://apps.apple.com/us/app/happli/id6839446516?', // a bare trailing ? or # is dropped by URL parsing, so the raw text is checked
    'https://apps.apple.com/us/app/happli/id6839446516#',
    'https://apps.apple.com/us/app/happli/id6839446516/?',
    'https://apps.apple.com/us/app/happli/id6839446516%3Fx',
    'https://apps.apple.com/',
    'https://apps.apple.com',
    'https://APPS.APPLE.COM/us/app/happli/id6839446516',
    ' https://apps.apple.com/us/app/happli/id6839446516',
    'https://apps.apple.com/us/app/happli/id6839446516 ',
    'https://apps.apple.com/us/app/happl\\i',
    'javascript:alert(1)',
    'data:text/html,hi',
    '//apps.apple.com/us/app/happli/id6839446516',
    '/changelog/',
    'apps.apple.com/us/app/happli/id6839446516',
    '',
    42,
    null,
    undefined,
  ]) assert.notEqual(hrefProblem(bad), null, String(bad));
  assert.notEqual(hrefProblem(`https://apps.apple.com/${'a'.repeat(200)}`), null, 'too long');
});

test('a link has exactly a plain label and an href', () => {
  assert.equal(parseLink({ label: 'App Store', href: APP_STORE }).ok, true);
  for (const bad of [
    { label: 'App Store' },
    { href: APP_STORE },
    { label: 'App Store', href: APP_STORE, target: '_blank' },
    { label: '', href: APP_STORE },
    { label: 'A', href: APP_STORE },
    { label: ' App Store', href: APP_STORE },
    { label: 'App  Store', href: APP_STORE },
    { label: '<b>App Store</b>', href: APP_STORE },
    { label: 'App Store!', href: APP_STORE },
    { label: 'x'.repeat(31), href: APP_STORE },
    { label: 'App Store', href: 'https://example.com/' },
    'https://apps.apple.com/',
    null,
    [],
  ]) assert.equal(parseLink(bad).ok, false, JSON.stringify(bad));
});
