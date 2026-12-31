// Grouping and wording for the "What's new" page, the RSS feed and the Facebook post. Pure and tested
// (worker/test/changelog-weeks.test.ts). Weeks run Monday to Sunday in America/New_York, newest first.
import { byNewest, type ChangelogEntry } from './changelog-entry';

export const CHANGELOG_URL = 'https://gohappli.com/changelog/';
export const TIME_ZONE = 'America/New_York';

const nyFormat = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Display typography: a straight apostrophe becomes the curly one (U+2019). Entries are stored as plain ASCII (the validator in
 * changelog-entry.ts only allows that, like happli-coo's allowlist), so the curly form is applied only when text is shown:
 * on the page, in the RSS feed and in the copied Facebook post. Applied to text that already passed the validator, never before it.
 */
export const typographic = (s: string) => s.replace(/'/g, '\u2019');

const utc = (day: string) => new Date(`${day}T00:00:00Z`);
const toDay = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (day: string, n: number) => toDay(new Date(utc(day).getTime() + n * 86_400_000));

/** The New York calendar day (YYYY-MM-DD) of an ISO date or timestamp. A bare YYYY-MM-DD is that day. */
export const etDay = (iso: string | Date): string => (typeof iso === 'string' && DAY_RE.test(iso) ? iso : nyFormat.format(new Date(iso)));

/** The Monday on or before a YYYY-MM-DD day. */
export function weekStart(day: string): string {
  const sinceMonday = (utc(day).getUTCDay() + 6) % 7;
  return addDays(day, -sinceMonday);
}

const part = (day: string) => {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return { y, m: MONTHS[m - 1]!, d };
};

/** "Dec 28, 2026" */
export const formatDay = (day: string) => {
  const { y, m, d } = part(day);
  return `${m} ${d}, ${y}`;
};
/** "Dec 28" */
export const formatDayShort = (day: string) => {
  const { m, d } = part(day);
  return `${m} ${d}`;
};

export type Week = {
  /** The Monday, YYYY-MM-DD. */
  start: string;
  /** "Week of Dec 28, 2026" */
  label: string;
  entries: ChangelogEntry[];
};

/** Entries grouped by New York week, newest week first and newest entry first inside a week (a headline entry first of all in its week). */
export function groupByWeek(entries: readonly ChangelogEntry[]): Week[] {
  const weeks = new Map<string, ChangelogEntry[]>();
  for (const entry of [...entries].sort(byNewest)) {
    const start = weekStart(etDay(entry.date));
    weeks.set(start, [...(weeks.get(start) ?? []), entry]);
  }
  return [...weeks.entries()]
    .filter(([, list]) => list.length > 0) // a week with no entry is never shown (and never filled in between)
    .sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0))
    .map(([start, list]) => ({ start, label: `Week of ${formatDay(start)}`, entries: [...list].sort((a, b) => Number(!!b.headline) - Number(!!a.headline)) })); // stable: the rest stays newest first
}

/** "1 improvement this week" / "4 improvements that week". `thisWeek` is true for the current week. */
export const countText = (n: number, thisWeek: boolean) => `${n} ${n === 1 ? 'improvement' : 'improvements'} ${thisWeek ? 'this week' : 'that week'}`;

/** The first line of the Facebook post: "this week" for the current week, otherwise "for the week of Dec 21". */
export const postHead = (start: string, thisWeek: boolean) =>
  typographic(thisWeek ? "Here's what's new in Happli this week:" : `Here's what's new in Happli for the week of ${formatDayShort(start)}:`);

/** Everything after the first line and its blank line: one bullet per entry, a blank line, the link. */
export const postBody = (entries: readonly ChangelogEntry[]) =>
  [...entries.map((e) => `- ${typographic(e.text)}`), '', typographic(`See everything we've shipped: ${CHANGELOG_URL}`)].join('\n');

/** The text the owner pastes into the Facebook group. */
export const facebookPost = (entries: readonly ChangelogEntry[], start: string, thisWeek: boolean) => `${postHead(start, thisWeek)}\n\n${postBody(entries)}`;

/** The "New" tag on a headline entry shows for this many days after the entry's date. */
export const NEW_TAG_DAYS = 30;

/**
 * True for a headline entry while `today` (the build's New York day, YYYY-MM-DD) is 0 to 30 days after the entry's New York day. The site rebuilds on
 * every publish, so the tag is decided at build time and drops off at the first build after the window. Never true for an entry that is not a headline.
 */
export function showNewTag(entry: Pick<ChangelogEntry, 'date' | 'headline'>, today: string): boolean {
  if (!entry.headline) return false;
  const age = (utc(today).getTime() - utc(etDay(entry.date)).getTime()) / 86_400_000;
  return age >= 0 && age <= NEW_TAG_DAYS;
}
