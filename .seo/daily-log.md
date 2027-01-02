# Daily log: gohappli.com

One entry per daily `/seo` run, newest first. Each entry says what shipped, the PR, what was checked on the live site after the merge, and what's left for the next run. The loop and its rules are in `GUARDRAILS.md`.

## 2027-01-02: daily batch 5

Branch: `growth/daily-batch-5`
PR: (filled after opening)

**Shipped**

1. **New page: deposits and no-show fees (feature page).** `/features/deposits-and-no-show-fees/` (`src/pages/features/deposits-and-no-show-fees.astro`), from `.seo/templates/feature-page.md` and the `/spray-tan-studio-software/` layout. Product-specific intent, separate from the general advice in `/blog/how-to-reduce-no-shows-with-deposits/`, whose title and focus are unchanged. H1 "Clients pay a deposit to book. You collect a fee when they don't show." It has three setup-and-use steps (connect Stripe and set percentages; clients pay to finish booking, or the desk clicks Collect deposit; the deposit comes off at checkout, or More › No-show then Collect no-show fee), what you can set, a spray tan Thursday with example numbers, good-to-know notes (turning deposits off, current no-show percentage, full refunds only from the appointment, Stripe payouts), five FAQs with FAQPage schema, visible breadcrumbs plus BreadcrumbList, and a self canonical. Facts come from /features/, /spray-tan-studio-software/, /pricing/ and help articles i1, i3 and i4. Where the sources differ it uses wording both support: "a secure Stripe page" (i3 says Stripe's page, /features/ says a secure payment link) and "percentage of the booked service" (i3 says booked total, /features/ says the service). No price figures; it says deposits and no-show fees are in the one plan and links to /pricing/ (`data-umami-event="Soft CTA"`). Also listed under Product in `public/llms.txt`.
2. **New page: switching from Vagaro to Happli.** `/blog/switch-from-vagaro-to-happli/`, by the Happli team, in `src/content/blog/`, since the guides section is off in `src/config/site.ts`. It covers telling us you're moving, Vagaro's Customer List export (owner only, Reports → Customers, Excel or PDF, filters carry into the export), appointments (Vagaro's article doesn't cover them, so no Vagaro menus are given; we point the studio to the right export), what Happli's team imports and what doesn't transfer, texting permission, reviewing imported data, a seven-step switch-over checklist and common mistakes. Happli's team does the import: the page claims no self-serve CSV import and no direct Vagaro integration, and one FAQ says plainly that Happli doesn't connect to Vagaro. The Vagaro claims link to Vagaro's own support article, checked Jan 2, 2027; Happli claims come from help articles k1, f1 and b2 and /pricing/. Visible FAQ with FAQPage schema.
3. **Internal links (in the main content).**
   - To the feature page: /features/ (the related paragraph), /spray-tan-studio-software/ (its "also" paragraph) and /blog/how-to-reduce-no-shows-with-deposits/ ("How Happli helps"). The feature page links back to the no-show article and the cancellation policy template.
   - To the Vagaro guide: /compare/vagaro/ ("Where Happli is different", the client import bullet), /blog/vagaro-alternatives/ (step 2 of "How to leave Vagaro") and the /compare/ crawl hub ("also" paragraph).
   - The two new pages link to each other.
   - Also fixed a missing space on /compare/ ("template</a>has three" → "template has three"): a line break next to a link tag is dropped by the HTML compressor.
4. **Directory listing brief (internal draft, not submitted).** `.seo/briefs/directory-listings-capterra-getapp-software-advice.md`: tagline, short and long descriptions, suggested categories, a shipped-only feature list, current pricing from the live /pricing/, company and website details, and notes per directory. capterra.com, getapp.com and softwareadvice.com returned 403 to automated fetches today, so vendor-portal URLs, category names, field limits and requirements are marked unconfirmed. It has no reviews, ratings or customers. Submitting stays with Grant (NY-1 in `needs-you.md`).
5. **Sitemap lastmod.** `src/config/sitemap-lastmod.json` and `updatedDate` moved to 2027-01-02 for /features/, /spray-tan-studio-software/, /blog/how-to-reduce-no-shows-with-deposits/, /blog/vagaro-alternatives/ (first `updatedDate`) and /compare/vagaro/, plus the /blog/ and /compare/ hubs and the two new pages.
6. **Test fix.** `scripts/test/sitemap-lastmod.test.mjs` now counts static pages one folder down (like the new `src/pages/features/` page) as sitemap routes. Its fixtures now use `/blog/get-your-studio-recommended-in-chatgpt/`, which this batch doesn't touch, instead of `/blog/vagaro-alternatives/`, whose date moved.

**Verified before the PR**

`npm run build` (30 sitemap URLs, each with its lastmod from the map; Umami check OK), `npm run check` (0 errors), `npm test` (129 + 17 pass, with `TMPDIR` on the repo's filesystem) and the truth check (0 contradictions). Both new pages are built with a self canonical, FAQPage and BreadcrumbList schema, `data-umami-event` on every CTA, and no noindex or nofollow.

**Live check after the merge (to do)**

- `/features/deposits-and-no-show-fees/` and `/blog/switch-from-vagaro-to-happli/` return 200, have no noindex, and are in the live sitemap with `lastmod` 2027-01-02.
- The new links show on /features/, /spray-tan-studio-software/, /compare/, /compare/vagaro/ and the two blog posts.

**Next**

- Grant: NY-1, the directory listings (submit, edit or not now).
- Check index state for both new pages around 2027-01-05.
- The Vagaro guide gives no Vagaro steps for exporting appointments, because Vagaro's support site blocked automated fetches and no official source was on hand. Add them once an official Vagaro article is read and dated.
- /features/#switching still says "CSV import … with a preview" (and its `TODO confirm` notes that the import is run by Happli's team). Decide whether to reword it to match the help center.
- Carried over: recheck the /compare/ hub rows for Square, Mangomint and GlossGenius (Oct 21, 2026), and Square on /compare/vagaro-vs-square/ (Nov 22, 2026).

## 2027-01-01: daily batch 4

Branch: `growth/daily-batch-4`
PR: (filled after opening)

**Shipped**

1. **/compare/vagaro/ recheck (correct).** Checked against vagaro.com/pro/pricing and vagaro.com/pro/tanning-salon-software on Jan 1, 2027. Vagaro now lists three plans: Standard ($23.99/month as an exclusive rate for the first 6 months, regularly $30), Free with Credit Card Processing (as low as $0/month when you process enough transactions, with a platform fee of up to 3% you can add on transactions) and Multi-Location (custom pricing). Fixed:
   - Starting price: adds the $0 processing-based plan and "regularly $30" in place of "$30.00 shown struck through".
   - Scaling: "$10 (US) per bookable calendar license, up to seven per location; each location has its own cost, with no added multi-location fee" → up to 7 calendars at $10 each, then unlimited at no extra cost, plus the custom-priced Multi-Location plan. The multi-location wording is gone from Vagaro's page.
   - Trial: the exclusions (email marketing, text marketing, branded app) are no longer stated. Now: 30 days on Standard and on Free with Credit Card Processing, and the 1,000 free emails a month start after the trial ends (the page's new footnote).
   - Payment processing: rates are still not on the pricing page; adds the free card reader's 12-month processing commitment and $150 early cancellation fee.
   - Pricing section rewritten for the three plans, the platform fee, the trial, no setup/signup/cancellation fees, and the Online Shopping Cart ($10/month) for deposits. Add-on prices (text from $20, forms $10, payroll $34 + $5/employee) unchanged.
   - Every Vagaro claim on the page was rechecked, so both Vagaro footnotes now say Jan 1, 2027. The open `todo:` about card rates now records the Jan 1 check.
2. **/compare/vagaro-vs-square/ recheck (correct).** The same stale Vagaro claims (per-location calendar licenses, "no added multi-location fee", trial exclusions, "one subscription", "$30.00 shown struck through") are fixed in the table, pricing section, "Pick Vagaro if…" list and two FAQ answers, and the cheaper-plan FAQ now mentions Vagaro's $0 processing-based plan. Vagaro pricing-page claims cite a new Jan 1, 2027 footnote (`v-price-jan`). Square claims and Vagaro's help-article claims were not rechecked and keep their Nov 22, 2026 footnotes; the intro says which is which.
3. **/compare/ hub Vagaro row (correct).** Adds the $0 processing-based plan and "regularly $30" to the row, which now has its own "Checked Jan 1, 2027". The other competitor rows keep Oct 21, 2026. The intro line now says "checked on the date in each row", and the meta description no longer gives one date.
4. **No change needed:** the Vagaro numbers on /blog/vagaro-alternatives/ (checked Dec 30) and /blog/best-spray-tan-booking-software/ (checked Dec 29) match Vagaro's pages today, so those claims and dates were left alone.
5. **New page: spray tan cancellation policy template.** `/blog/spray-tan-cancellation-policy-template/`, by the Happli team, from `.seo/briefs/spray-tan-cancellation-policy-template.md` (about 1,390 words of body copy plus five FAQs). It covers what a policy should cover (notice window, late cancellations, no-shows, deposits, exceptions), three copy-paste templates (relaxed, standard, strict), where to post the policy, a script for enforcing it kindly, and a short, factual section on automating it in Happli. Happli claims match the live /features/ and /spray-tan-studio-software/ pages (percentage deposits, confirmation once the deposit is paid, cancellation window in booking rules, no-show fee through a Stripe payment link, reminders once turned on). It has no statistics and no external sources. All percentages are labeled as examples, with a plain not-legal-advice note. Visible FAQ and FAQPage schema.
6. **Internal links** to the new page from /blog/how-to-reduce-no-shows-with-deposits/ (under its copy-paste policy), /blog/best-spray-tan-booking-software/ (switching section), /spray-tan-studio-software/ (priority page) and the /compare/ crawl hub (its "also" paragraph under the price table). The new page links back to /spray-tan-studio-software/ with a soft CTA, "Collect deposits and no-show fees automatically", tagged `data-umami-event="Soft CTA"`. These three articles and pages, the /blog/ and /compare/ hubs, the two Vagaro compare pages and the new page are dated 2027-01-01 in `src/config/sitemap-lastmod.json` (and in `updatedDate` for the articles).

**Verified before the PR**

`npm run build` (28 sitemap URLs, every one with a lastmod from the map; Umami check OK), `npm run check` (0 errors), `npm test` (146 pass) and the truth check (0 contradictions). `npm test` needed `TMPDIR` on the repo's filesystem in this sandbox, because the build-based tests move files out of the repo, and `/tmp` is a separate device here (EXDEV). The test code is unchanged. The new page is built with a self canonical, FAQPage schema, `data-umami-event` on the demo link and the soft CTA, and no noindex/nofollow. `node scripts/indexnow-ping.mjs --dry-run` read the live sitemap (pre-merge), so it had nothing to submit yet.

**Live check after the merge (to do)**

- `/blog/spray-tan-cancellation-policy-template/` returns 200, has no noindex, and is in the live sitemap with `lastmod` 2027-01-01.
- `/compare/vagaro/` and `/compare/vagaro-vs-square/` show the three Vagaro plans and no "multi-location fee" or trial-exclusion wording; `/compare/` shows the Vagaro row checked Jan 1, 2027.

**Next**

- The /compare/ hub rows for Square, Mangomint and GlossGenius still say Oct 21, 2026; recheck them (GlossGenius's Dec 31 prices match its row).
- /compare/vagaro-vs-square/: recheck the Square pricing page and the Vagaro and Square help articles (last checked Nov 22, 2026).
- Compare page titles still say "(2026)"; decide whether to move them to 2027 on the next recheck.
- Check index state for `/blog/spray-tan-cancellation-policy-template/` around 2027-01-04.
- Open `todo:` on /compare/vagaro/: whether Standard's price includes the first bookable calendar.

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
