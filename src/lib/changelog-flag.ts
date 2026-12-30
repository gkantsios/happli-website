// The one switch for the public changelog ("What's new", /changelog/). Off unless the build is started with
// CHANGELOG_ENABLED=true; off, the build outputs no /changelog/ page, no RSS, no sitemap entry and no footer link.
// (The Worker has its own matching variable, CHANGELOG_ENABLED in wrangler.jsonc; both are turned on at launch.)
export const changelogEnabled = (env: Record<string, string | undefined> = process.env): boolean => env.CHANGELOG_ENABLED === 'true';
