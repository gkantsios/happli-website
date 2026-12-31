// Weeks (Monday to Sunday, New York time) and the Facebook post, from src/lib/changelog-weeks.ts. Run with `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countText, etDay, facebookPost, groupByWeek, postHead, showNewTag, typographic, weekStart } from '../../src/lib/changelog-weeks.ts';
import type { ChangelogEntry } from '../../src/lib/changelog-entry.ts';

const e = (id: string, date: string, text = `Entry number ${id} is now live.`): ChangelogEntry => ({ id, date, text });

test('a week starts on Monday, in New York time', () => {
  assert.equal(weekStart('2026-12-28'), '2026-12-28'); // Monday
  assert.equal(weekStart('2027-01-03'), '2026-12-28'); // Sunday
  assert.equal(weekStart('2026-12-30'), '2026-12-28'); // Wednesday
  assert.equal(weekStart('2027-01-04'), '2027-01-04');
});

test('the New York day decides the week, not the UTC day', () => {
  // Sunday 11:30 pm ET is Monday 04:30 UTC: still the old week.
  assert.equal(etDay('2026-12-28T04:30:00Z'), '2026-12-27');
  assert.equal(weekStart(etDay('2026-12-28T04:30:00Z')), '2026-12-21');
  // Monday 12:30 am ET (05:30 UTC) is the new week.
  assert.equal(weekStart(etDay('2026-12-28T05:30:00Z')), '2026-12-28');
  // A bare date is that day; a timestamp with an offset is converted.
  assert.equal(etDay('2026-12-30'), '2026-12-30');
  assert.equal(etDay('2026-12-30T23:30:00-05:00'), '2026-12-30');
  // Daylight saving: July is UTC-4.
  assert.equal(etDay('2026-07-06T03:30:00Z'), '2026-07-05');
});

test('entries group into weeks, newest week first and newest entry first', () => {
  const weeks = groupByWeek([
    e('b0000001', '2026-12-16T10:00:00Z'),
    e('a0000001', '2026-12-29T10:00:00Z'),
    e('c0000001', '2026-12-28T04:30:00Z'), // Sunday night in New York: the week before
    e('a0000002', '2026-12-30T10:00:00Z'),
    e('d0000001', '2026-12-16T12:00:00Z'),
  ]);
  assert.deepEqual(weeks.map((w) => [w.start, w.label, w.entries.map((x) => x.id)]), [
    ['2026-12-28', 'Week of Dec 28, 2026', ['a0000002', 'a0000001']],
    ['2026-12-21', 'Week of Dec 21, 2026', ['c0000001']],
    ['2026-12-14', 'Week of Dec 14, 2026', ['d0000001', 'b0000001']],
  ]);
  assert.deepEqual(groupByWeek([]), []);
});

test('the count says "this week" for the current week and counts every entry', () => {
  assert.equal(countText(1, true), '1 improvement this week');
  assert.equal(countText(4, true), '4 improvements this week');
  assert.equal(countText(4, false), '4 improvements that week');
});

test('the Facebook post has exactly the agreed format: opening line, blank line, bullets, blank line, link', () => {
  const entries = [e('a0000001', '2026-12-30', 'Book at a custom time.'), e('a0000002', '2026-12-29', 'See exact cents for taxes and tips.')];
  assert.equal(
    facebookPost(entries, '2026-12-28', true),
    [
      'Here\u2019s what\u2019s new in Happli this week:',
      '',
      '- Book at a custom time.',
      '- See exact cents for taxes and tips.',
      '',
      'See everything we\u2019ve shipped: https://gohappli.com/changelog/',
    ].join('\n'),
  );
});

test('a past week names its Monday instead of saying "this week"', () => {
  assert.equal(postHead('2026-12-21', false), 'Here\u2019s what\u2019s new in Happli for the week of Dec 21:');
  assert.equal(postHead('2027-01-04', false), 'Here\u2019s what\u2019s new in Happli for the week of Jan 4:');
  assert.equal(postHead('2026-12-28', true), 'Here\u2019s what\u2019s new in Happli this week:');
  assert.equal(facebookPost([e('a0000001', '2026-12-22', 'Book at a custom time.')], '2026-12-21', false).split('\n')[0], 'Here\u2019s what\u2019s new in Happli for the week of Dec 21:');
});

test('typography: a straight apostrophe is shown curly, in the post too, and nothing else changes', () => {
  assert.equal(typographic("Here's what's new, don't"), 'Here\u2019s what\u2019s new, don\u2019t');
  assert.equal(typographic('No apostrophes - 100% plain: (a) & b?'), 'No apostrophes - 100% plain: (a) & b?');
  const post = facebookPost([e('a0000001', '2026-12-22', "They're easier to manage.")], '2026-12-21', false);
  assert.ok(post.includes('- They\u2019re easier to manage.'));
  assert.doesNotMatch(post, /'/);
});

test('a week with no entry is never shown and never filled in between two weeks that have some', () => {
  const weeks = groupByWeek([e('a0000001', '2026-12-28', 'Book at a custom time.'), e('a0000002', '2026-12-20', 'See exact cents for taxes.')]);
  assert.deepEqual(weeks.map((w) => w.start), ['2026-12-28', '2026-12-14']);
  assert.ok(!weeks.some((w) => w.start === '2026-12-21'));
  assert.ok(weeks.every((w) => w.entries.length > 0));
});

test('a headline entry comes first in its week, the others stay newest first, and other weeks are unaffected', () => {
  const headline: ChangelogEntry = { ...e('h0000001', '2026-12-16T10:00:00Z'), headline: true };
  const weeks = groupByWeek([e('a0000001', '2026-12-20T10:00:00Z'), headline, e('b0000001', '2026-12-17T10:00:00Z'), e('c0000001', '2026-12-08T10:00:00Z')]);
  assert.deepEqual(weeks.map((w) => [w.start, w.entries.map((x) => x.id)]), [
    ['2026-12-14', ['h0000001', 'a0000001', 'b0000001']],
    ['2026-12-07', ['c0000001']],
  ]);
});

test('the "New" tag shows for a headline only while the build day is 0 to 30 New York days after the entry day', () => {
  const h = { date: '2026-12-16', headline: true as const };
  assert.equal(showNewTag(h, '2026-12-16'), true, 'the same day');
  assert.equal(showNewTag(h, '2026-12-31'), true);
  assert.equal(showNewTag(h, '2027-01-15'), true, 'day 30 still shows');
  assert.equal(showNewTag(h, '2027-01-16'), false, 'day 31 does not');
  assert.equal(showNewTag(h, '2026-12-15'), false, 'an entry dated after the build is not new yet');
  assert.equal(showNewTag({ date: '2026-12-16' }, '2026-12-17'), false, 'not a headline: never tagged');
  assert.equal(showNewTag({ date: '2026-12-16T03:00:00Z', headline: true }, '2027-01-14'), true, 'a timestamp counts by its New York day (Dec 15)');
  assert.equal(showNewTag({ date: '2026-12-16T03:00:00Z', headline: true }, '2027-01-15'), false);
});
