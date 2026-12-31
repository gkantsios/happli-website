// Grouping and wording for the "What's new" page, the RSS feed and the Facebook post. Pure and tested
// (worker/test/changelog-weeks.test.ts). Weeks run Monday to Sunday in America/New_York, newest first.
import { byNewest, type ChangelogEntry } from './changelog-entry';

export const CHANGELOG_URL = 'https://gohappli.com/changelog/';
export const TIME_ZONE = 'America/New_York';

const nyFormat = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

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

/** Entries grouped by New York week, newest week first and newest entry first inside a week. */
export function groupByWeek(entries: readonly ChangelogEntry[]): Week[] {
  const weeks = new Map<string, ChangelogEntry[]>();
  for (const entry of [...entries].sort(byNewest)) {
    const start = weekStart(etDay(entry.date));
    weeks.set(start, [...(weeks.get(start) ?? []), entry]);
  }
  return [...weeks.entries()]
    .sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0))
    .map(([start, list]) => ({ start, label: `Week of ${formatDay(start)}`, entries: list }));
}

/** "1 improvement shipped this week" / "4 improvements shipped that week". `thisWeek` is true for the current week. */
export const countText = (n: number, thisWeek: boolean) => `${n} ${n === 1 ? 'improvement' : 'improvements'} shipped ${thisWeek ? 'this week' : 'that week'}`;

/** The first line of the Facebook post: "this week" for the current week, otherwise "for the week of Dec 21". */
export const postHead = (start: string, thisWeek: boolean) =>
  thisWeek ? "Here's what's new in Happli this week:" : `Here's what's new in Happli for the week of ${formatDayShort(start)}:`;

/** Everything after the first line of the post. */
export const postBody = (entries: readonly ChangelogEntry[]) =>
  [...entries.map((e) => `- ${e.text}`), `See everything we've shipped: ${CHANGELOG_URL}`].join('\n');

/** The text the owner pastes into the Facebook group. */
export const facebookPost = (entries: readonly ChangelogEntry[], start: string, thisWeek: boolean) => `${postHead(start, thisWeek)}\n${postBody(entries)}`;
