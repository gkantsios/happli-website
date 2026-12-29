# Daily log: gohappli.com

One entry per daily `/seo` run, newest first. Each entry says what shipped, the PR, what was checked on the live site after the merge, and what's left for the next run. The loop and its rules are in `GUARDRAILS.md`.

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
