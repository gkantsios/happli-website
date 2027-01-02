# .seo/

The SEO workspace: working notes for search and AI-answer visibility, plus the state of the `/seo` skill (`.claude/skills/seo/`). Nothing here is served by the site. Read `GUARDRAILS.md` first.

Since December 29, 2026, `/seo` runs a daily ship loop on gohappli.com: measure, pick the next best fixes, implement them on a branch, open a PR, and squash-merge it once Cloudflare Workers Builds passes. Grant reviews after the changes are live. Each run appends to `daily-log.md`; the steps are in `GUARDRAILS.md` under "Daily loop".

| File | What it is |
|---|---|
| `GUARDRAILS.md` | The rules every `/seo` run follows: $0 paid data, AI-answer tracking on Grant's subscriptions only, the daily ship loop (branch, PR, squash-merge once CI passes, Grant reviews after it's live), the banned competitor, sourced and dated competitor claims, never noindex, and the sitemap `lastmod` map (`src/config/sitemap-lastmod.json`) that every content change updates |
| `daily-log.md` | One entry per daily run: what shipped, the PR, what was checked live, what's next |
| `config.json` | The skill's settings for gohappli.com (stack, competitors, priority pages, guardrails) |
| `truth-checks.json` | Claims checked by `scripts/truth_check.py`, including the banned-competitor rule |
| `truth.md`, `attributes.md`, `content-ledger.md`, `link-inventory.md`, `radar.md`, `needs-you.md` | Skill state, filled in by the first `/seo` run's foundation step |
| `runs/` | One record per run |
| `keyword-map.csv` | Target keywords, intent, target URL, priority and status. Volume and difficulty are `TODO` until filled from free sources and Search Console |
| `briefs/` | Article briefs: best spray tan booking software, Mangomint vs GlossGenius vs Happli, spray tan cancellation policy template; plus a draft, unsubmitted directory listing brief for Capterra, GetApp and Software Advice (submitting stays with Grant) |
| `templates/` | Starting points for compare pages, feature pages, how-to articles and free tool pages |
| `tracking/README.md` | Search Console and Bing Webmaster Tools setup (done by Grant), IndexNow (automatic after each merge), plus the weekly ranking and AI-answer check |
| `aeo.md` | Tactics for being cited by AI answers |
| `robots.md` | Which crawlers are allowed or blocked in `public/robots.txt`, and why |

Content itself lives in `src/content/` (blog, compare, guides, for, alternatives). See the root `README.md` for how to add a post.
