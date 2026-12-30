# /seo guardrails for gohappli.com

Set by the site owner (Grant). Updated December 29, 2026: `/seo` now ships daily on gohappli.com, and Grant reviews changes after they're live rather than before. These rules override everything in `.claude/skills/seo/` (its SKILL.md opens with the same rules) and every setting in `config.json`. If a step would break one, the run skips it, says so, and files what a person needs to do in `needs-you.md`.

1. **$0 paid keyword-data budget.** Free sources and Google Search Console only. No DataForSEO, no paid rank trackers, SERP, backlink or keyword APIs, nothing metered. `config.json` has `budget.per_run_usd: 0`.
2. **AI-answer tracking runs on Grant's subscriptions, never paid AI APIs.** The weekly check of what ChatGPT and Claude say runs on Grant's ChatGPT subscription (through the Codex CLI) and Grant's Claude subscription (claude.ai). Never call a metered OpenAI, Anthropic, Perplexity or other AI API, and never buy an AI-visibility panel.
3. **Daily ship loop, on our own site only.** Once a day, a run measures, picks the next best fixes, implements them on a branch, opens a pull request, and squash-merges it once CI (Cloudflare Workers Builds) passes. Merging to `main` deploys, so Grant reviews after the change is live, not before. The loop:
   - only works in this repo (gohappli.com). Never other repos, sites, accounts or listings.
   - never merges with red or missing CI, never force-pushes, never pushes straight to `main`, and never bypasses branch protection.
   - opens one PR per daily run. The PR may carry a small batch of related fixes, each listed in the PR and in `daily-log.md`.
   - never changes DNS, routes, Cloudflare settings, secrets or the Worker's `/api/*` code, never writes to a CMS, never posts to social media, never contacts anyone, and never submits to Search Console, Bing or directories. Those stay with a person, as briefs in `needs-you.md`.
   - doesn't submit to IndexNow by hand. `.github/workflows/indexnow.yml` pings IndexNow with the changed URLs after each push to `main`.
   - doesn't touch legal pages (`src/legal/`), prices (`src/config/pricing.ts`) or the hidden `/compare-v2/` pages without Grant's say-so. A legal, pricing or medical claim it can't confirm goes to `needs-you.md`.
   - if a live check after the merge fails, opens a revert PR the same day and records it.
4. **One competitor is banned.** It's the brand matched, case-insensitively, by `my\s*sun\s*less`, and it's identified only by that pattern so `rg -i` for its name stays empty across the repo. It never appears in a comparison or alternatives page, keyword, brief, roadmap row, table cell, alt text, competitor entry or answer-engine prompt. `truth-checks.json` fails any content that matches, and it is kept out of `config.competitors`.
5. **Every competitor claim carries a source link and a check date.** On a published page, each price or feature claim about another company links to that company's own page and says when it was checked.
6. **Never noindex.** Never add `noindex` or `nofollow` to a page, header or link, and never remove a public page from the sitemap to hide it. The pages that already carry noindex (the hidden `/compare-v2/` preview, `/thanks/`, the 404 page, and sections switched off in `src/config/site.ts`) stay as Grant set them.
7. **Every sitemap URL has a real `lastmod` in `src/config/sitemap-lastmod.json`.** Added December 30, 2026. The map (route → the America/New_York day of the page's last real content change) is the only source of sitemap `lastmod`: no git history (Workers Builds clones shallowly) and no fallback date. Whenever a page's visible content changes, or a new page is published, update its entry in the same PR; a new article also moves its hub (`/blog/` or `/compare/`) to that day. Blog and compare articles keep `updatedDate` (or `pubDate`) on the same day as their entry. Changes that don't show on the page (analytics attributes, structured data alone, CSS, site-wide chrome) don't move the date, and the date is never the build date or in the future. The build fails if a sitemap URL is missing from the map, so a new page can't be forgotten.

## Daily loop

Each run, in order:

1. **Measure.** Search Console, the health diff, the truth check, and index checks on recently shipped URLs (URL Inspection where connected, otherwise `site:` checks). Once a week, the AI-answer check on Grant's ChatGPT (Codex CLI) and Claude (claude.ai) subscriptions (see `tracking/README.md`).
2. **Pick the next fixes in priority order.** Reachability and index regressions first, then truth contradictions and accuracy failures, then repairs, refreshes and internal links, then new content that has demand evidence. Anything that needs Grant goes to `needs-you.md` instead of blocking the run.
3. **Branch and PR.** Implement on a `growth/` branch, update `src/config/sitemap-lastmod.json` for every page whose content changed (rule 7), run `npm run build`, `npm run check`, `npm test` and the truth check below, then open a PR that lists every change.
4. **CI green, then squash-merge.** Wait for Workers Builds to pass on the PR, then squash-merge. If CI fails, fix it on the branch or close the PR. Never merge red.
5. **Verify the live pages.** After the deploy, fetch each changed URL: HTTP 200, the change visible, no `noindex`, in the sitemap with a current `lastmod`, canonical correct.
6. **Append to `daily-log.md`.** Date, what shipped, the PR number, what was verified live, and what's left for tomorrow.

Check before a branch goes to review:

```sh
python3 .claude/skills/seo/scripts/truth_check.py --root .
```
