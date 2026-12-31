# Daily log: gohappli.com

One entry per daily `/seo` run, newest first. Each entry says what shipped, the PR, what was checked on the live site after the merge, and what's left for the next run. The loop and its rules are in `GUARDRAILS.md`.

## 2026-12-31: daily batch 3

Branch: `growth/daily-batch-3`
PR: (filled after opening)

**Shipped**

1. **New page: GlossGenius alternatives.** `/blog/glossgenius-alternatives/`, by the Happli team, modeled on `/blog/vagaro-alternatives/`, for beauty and spray tan studios already on GlossGenius. It covers what you pay GlossGenius for, five good reasons to stay, five alternatives (Square Appointments, Fresha, Vagaro, Mangomint, Happli) compared with GlossGenius, where Happli isn't the best fit, and how to switch. Vendor prices checked Dec 31, 2026 on each vendor's pricing page (plus GlossGenius's Instant Payouts page); Happli prices from the live /pricing/. Visible FAQ and FAQPage schema.
2. **/compare/glossgenius/ recheck (correct).** Checked against glossgenius.com/pricing and glossgenius.com/instant-payouts on Dec 31, 2026. Plan prices (Standard $28/$24, Gold $56/$48, Platinum $168/$148), the 14-day trial and the card rates (2.4% + 15¢ in person, 3.4% + $0.15 online, 2.9% + 30¢ invoices) are unchanged. Fixed:
   - Extra locations: "the plan price at a 15% discount" → the explicit amounts the page now lists, $24/$48/$143 monthly ($20/$41/$126 annually), plus its note that locations share one time zone, tax rate, payout account and inventory.
   - Payouts: "free same-day payouts Monday through Thursday, with instant payouts for an extra 1.8%" isn't on either page today. Now: free same-business-day payout transfers by default, and instant payouts in under a minute, up to $9,999 per payout. Neither page lists an instant payout fee, so the table no longer gives one.
   - Platinum: "teams of 10 or more" → "established businesses of any size, with unlimited team members", the page's wording today.
   - Rechecked claims cite a new Dec 31 footnote; claims not rechecked (online booking, reminders, marketing toolkit) keep the Oct 21, 2026 footnote, and the intro says which is which.
3. **Internal links** to the new page from /compare/, /compare/glossgenius/ and /blog/best-spray-tan-booking-software/. Each of these, the /blog/ hub and the new page are dated 2026-12-31 in `src/config/sitemap-lastmod.json` (and in `updatedDate` for the two articles).

**Verified before the PR**

`npm run build`, `npm run check`, `npm test`, the truth check, and `node scripts/indexnow-ping.mjs --dry-run`.

**Live check after the merge (to do)**

- `/blog/glossgenius-alternatives/` returns 200, has no noindex, and is in the live sitemap with `lastmod` 2026-12-31.
- `/compare/glossgenius/` shows the explicit extra-location prices and no 1.8% instant payout fee.

**Next**

- Decide whether `glossgenius alternative` in `keyword-map.csv` should move from /compare/glossgenius/ to the new page (same open question as Vagaro).
- The /compare/ hub price table still carries Oct 21, 2026 checks for every competitor; today's GlossGenius plan prices match its row, but the date wasn't moved.
- Check index state for `/blog/glossgenius-alternatives/` around 2027-01-03.

## 2026-12-30: daily batch 2

Branch: `growth/daily-batch-2`
PR: (filled after opening)

**Shipped**

1. **Sitemap lastmod from a checked-in date map (repair).** Cloudflare Workers Builds clones shallowly, so yesterday's git-based `lastmod` would have dated every unchanged static page Dec 29. `<lastmod>` now comes only from `src/config/sitemap-lastmod.json` (route → America/New_York day of the last real content change). No git calls and no fallback date. The build fails if a sitemap URL has no entry, an entry has no sitemap URL, a date is in the future, an article's date differs from its frontmatter, or a hub is older than its newest article (`src/lib/sitemap-lastmod.mjs`, `sitemapLastmodCheck` in `astro.config.mjs`). Seeded from the full git history:
   - Metadata-only commits don't count: 02ff27f (Umami attributes), 5f646ef (G2 structured data), 7f789e8 (compare-v2 layout plumbing) and 3457b7e (Umami host).
   - Legal pages use their `src/legal/*.html` history: /privacy/ and /cookies/ 2026-12-11, /terms/ and /security/ 2026-11-23, the other four 2026-11-05.
   - Yesterday's internal links (edb1d82) added visible paragraphs, so they count as content changes. That puts /, /features/, /pricing/, /spray-tan-studio-software/, /compare/glossgenius/, /compare/mangomint/ and both older blog posts at 2026-12-29. Their frontmatter `updatedDate` now says the same.
   - /roadmap/ 2026-11-13; /help/, /phone/ and /signup/ 2026-11-05.
   - `.github/workflows/indexnow.yml` now computes `--changed-since` in America/New_York to match.
   - Rule 7 in `GUARDRAILS.md` and the SKILL.md guardrails: update the map with every content change or new page.
2. **New page: Vagaro alternatives.** `/blog/vagaro-alternatives/`, by the Happli team, for beauty and spray tan studios already on Vagaro. It covers what you pay Vagaro for, five good reasons to stay, five alternatives (Square Appointments, Fresha, GlossGenius, Mangomint, Happli) compared with Vagaro, where Happli isn't the best fit, and how to switch. Vendor prices checked Dec 30, 2026 on each vendor's pricing page; Happli prices from the live /pricing/. Visible FAQ and FAQPage schema.
3. **Internal links** to the new page from /compare/, /compare/vagaro/, /compare/vagaro-vs-square/ and /blog/best-spray-tan-booking-software/. Each of these, the /blog/ hub and the new page are dated 2026-12-30.

**Verified before the PR**

`npm run build`, `npm run check`, `npm test`, the truth check, and `node scripts/indexnow-ping.mjs --dry-run`. Also checked: all 26 URLs in `dist/sitemap-0.xml` carry the map's date, removing the new page's map entry fails the build, and the new page is built with a self canonical, FAQPage schema, `data-umami-event` on the demo link and no noindex.

**Live check after the merge (to do)**

- `/blog/vagaro-alternatives/` returns 200, has no noindex, and is in the live sitemap with `lastmod` 2026-12-30.
- The live sitemap shows the seeded dates, e.g. /privacy/ 2026-12-11 and /help/ 2026-11-05, not Dec 29 everywhere.
- The Workers Builds log has the `[sitemap-lastmod-check]` line with 26 URLs.
- The IndexNow workflow run returned 200 or 202 (received, not indexed).

**Next**

- GlossGenius alternatives page.
- Decide whether `vagaro alternatives for beauty studios` in `keyword-map.csv` should move from /compare/vagaro/ to the new page, so the two don't compete.
- Check index state for `/blog/vagaro-alternatives/` around 2027-01-02.
- The /compare/ hub price table and the three Happli-vs pages still carry Oct 21, 2026 competitor checks; refresh them on a later run.

## 2026-12-29: daily batch 1

Branch: `growth/daily-batch-1`
PR: (filled after opening)

**Shipped**

1. **SEO policy update.** Grant's Dec 29, 2026 policy is now in the repo: a daily ship loop on gohappli.com (measure, pick fixes, branch, PR, squash-merge once Workers Builds passes, Grant reviews after it's live), and weekly AI-answer tracking on Grant's ChatGPT (Codex CLI) and Claude (claude.ai) subscriptions, never paid AI APIs. These rules stay: $0 paid keyword data, the banned competitor, a source link and check date on every competitor claim, and never noindex. Files: `.seo/GUARDRAILS.md`, `.seo/README.md`, `.seo/config.json` (`git.mode: pr-merge`), `.seo/tracking/README.md`, `.claude/skills/seo/SKILL.md` and its `select.md`, `register.md` and `lanes/distribute.md` references.
2. **Sitemap lastmod.** Every sitemap URL now has a `<lastmod>`: an article's `updatedDate` or `pubDate`, a hub's newest article, or the last git commit that touched a static page's source. If git history is missing or shallow, the page gets a fixed fallback date (`src/lib/sitemap-lastmod.mjs`).
3. **IndexNow.** Key file `public/975a3ed7c3c69fc7ce07e95f6d1870a3.txt`, `scripts/indexnow-ping.mjs` (checks the key file is live, retries, has `--dry-run`), and `.github/workflows/indexnow.yml`. On each push to `main` the workflow sends the URLs whose `lastmod` changed.
4. **New page: best spray tan booking software.** `/blog/best-spray-tan-booking-software/`, by Grant: six tools (Square Appointments, Fresha, Vagaro, GlossGenius, Happli, Mangomint), sorted by starting price, with vendor prices checked Dec 29, 2026, a visible FAQ and FAQPage schema.
5. **Internal links.** Contextual links to `/spray-tan-studio-software/`, `/compare/`, the compare pages and the blog posts from the homepage, `/features/`, `/pricing/`, `/compare/`, the spray tan page, all four compare articles and both existing blog posts.

**Verified before the PR**

`npm run build`, `npm run check`, `npm test`, the truth check, and `node scripts/indexnow-ping.mjs --dry-run`. Also checked: every URL in `dist/sitemap-0.xml` has a `lastmod`, the key file is in `dist/`, and the new page is built with no noindex.

**Live check after the merge (to do)**

- The new page returns 200, has no noindex, and is in the live sitemap with `lastmod` 2026-12-29.
- `https://gohappli.com/975a3ed7c3c69fc7ce07e95f6d1870a3.txt` returns exactly the key.
- The IndexNow workflow run returned 200 or 202. That means received, not indexed.
- The Workers Builds log line `[sitemap-lastmod]` shows whether Cloudflare's clone has full git history. If it says "shallow clone", static pages fall back to the fixed date.

**Next**

- After the first deploy, run the IndexNow workflow once by hand to send the whole sitemap.
- Check index state for `/blog/best-spray-tan-booking-software/` around 2027-01-01.
- Write the spray tan cancellation policy template (`.seo/briefs/spray-tan-cancellation-policy-template.md`), then link it from the new post and the no-show article.
- First weekly AI-answer check on Grant's subscriptions.
