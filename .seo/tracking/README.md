# Tracking: Search Console, Bing and weekly checks

Do steps 1, 2 and 4 once after the site is live on gohappli.com. Steps marked **Grant** need access to Cloudflare or the Google and Microsoft accounts. Step 3 is automatic, and the daily `/seo` loop runs the weekly check in step 5 (see `../GUARDRAILS.md`).

## 1. Google Search Console (Grant)

1. Open [search.google.com/search-console](https://search.google.com/search-console) and click **Add property**.
2. Choose **Domain** (not URL prefix) and enter `gohappli.com`. A domain property covers http, https and subdomains such as `app.` and `support.`.
3. Google shows a TXT record like `google-site-verification=...`. Copy it.
4. In Cloudflare, open the `gohappli.com` zone, then **DNS → Records → Add record**: Type `TXT`, Name `@`, Content = the value, TTL Auto. Save. (Don't touch the other records.)
5. Back in Search Console, click **Verify**. DNS can take a few minutes.
6. Open **Sitemaps** and submit `sitemap-index.xml`. Status should read "Success."
7. Use **URL inspection** on `https://gohappli.com/`, then **Request indexing**. Repeat for `/pricing/`, `/spray-tan-studio-software/` and the four `/compare/` pages.
8. Check **Pages** after a few days for "Crawled, not indexed" or "Duplicate" problems.

## 2. Bing Webmaster Tools (Grant)

1. Open [bing.com/webmasters](https://www.bing.com/webmasters) and sign in.
2. Choose **Import from Google Search Console**. Authorize it, and select `gohappli.com`. Sitemaps carry over.
3. Check **Sitemaps** lists `sitemap-index.xml`.
4. Bing powers some AI assistants' web search, so this matters for AI answers too.

## 3. IndexNow (automatic)

IndexNow tells Bing and some other engines the moment a page changes. Google doesn't use it. It's set up in the repo, so nobody submits by hand:

- The key file is `public/975a3ed7c3c69fc7ce07e95f6d1870a3.txt`, served at `https://gohappli.com/975a3ed7c3c69fc7ce07e95f6d1870a3.txt`. The key is public by design.
- After each push to `main`, `.github/workflows/indexnow.yml` waits for the deploy, checks the key file is live, and submits the sitemap URLs whose `lastmod` changed since the previous commit (`scripts/indexnow-ping.mjs`). The workflow log shows the HTTP status: 200 or 202 means received, not indexed.
- To send the whole sitemap once (for example after the first deploy), run the IndexNow workflow by hand from the GitHub Actions tab with the URLs box left blank. To preview what would be sent: `node scripts/indexnow-ping.mjs --dry-run`.

## 4. Baseline (week 0)

In Search Console, export Performance for the last 28 days (queries, pages, countries, devices). Save as `.seo/tracking/baseline-YYYY-MM-DD.csv`. The site is new, so expect near zero. This is the starting line.

## 5. Weekly check (15 minutes)

Pick a fixed day. For Google and Bing, use a private window, US location, signed out.

**Rankings for 20 core terms.** Take the 20 highest-priority terms from `.seo/keyword-map.csv`. Suggested list:

1. spray tan booking software
2. best spray tan booking software
3. spray tan scheduling software
4. spray tan studio software
5. software for spray tan business
6. mobile spray tan booking software
7. mangomint alternative
8. glossgenius alternative
9. vagaro alternative
10. mangomint vs glossgenius
11. spray tan cancellation policy template
12. how to reduce spray tan no-shows
13. spray tan appointment reminder text
14. booking software with deposits and no-show fees
15. beauty studio booking software
16. online booking for beauty studio
17. spray tan software pricing
18. booking software for estheticians
19. square appointments alternative
20. spray tan prep instructions

For each, record in `.seo/tracking/rankings.csv` (`date,keyword,google_position,bing_position,url`): the position of gohappli.com (or "none"), and which URL ranks. Use Search Console's Performance tab for average position (it lags 2 to 3 days) rather than relying only on manual checks.

**AI answer checks.** For the same 20 terms, ask ChatGPT (search on) and Claude (web search on), on Grant's subscriptions: ChatGPT through the Codex CLI, Claude at claude.ai. Never use a paid AI API for this. Google's AI Overview or AI Mode can be read from a normal signed-out search; Perplexity's free tier is optional, and an engine that can't be checked is recorded as unchecked. Record in `.seo/tracking/ai-answers.csv` (`date,engine,query,mentioned,cited_url,competitors_named,notes`):

- Is Happli mentioned? Is gohappli.com cited as a source?
- Which competitors are named, and which sources are cited?
- Is anything about Happli wrong? If so, note the fix (usually a page that needs a clearer fact).

**Also look at:** Search Console → Pages (new indexing errors), Performance (queries gaining impressions), and Links.

## 6. Monthly

- Review the top 10 queries by impressions; give any query with impressions but low clicks a better title or a section.
- Re-check competitor pricing (compare pages carry "Last checked" dates); update `updatedDate`.
- Re-read `robots.md` vendor lists.
- Check Core Web Vitals in Search Console.
