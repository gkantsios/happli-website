# happli-website

The marketing site for Happli, at [gohappli.com](https://gohappli.com). It's built with [Astro](https://astro.build) as a static site and deployed to Cloudflare Workers as static assets, with one small Worker endpoint for the Marketing add-on waitlist.

## Run it locally

You need Node.js 22.12 or newer (`.node-version` pins 22, which Cloudflare's build also uses).

```sh
npm install
npm run dev       # http://localhost:4321, reloads as you edit
npm run build     # production build into dist/
npm run preview   # serve the production build locally
npm run check     # type-check .astro and .ts files

# Serve dist/ the way Cloudflare will (routing, redirects, 404 page):
npm run build && npx wrangler dev
# Check the deploy without uploading anything:
npm run build && npx wrangler deploy --dry-run
```

## Where things live

| Path | What it is |
|---|---|
| `src/config/site.ts` | Site name, URLs, the **"Book a demo" link**, sign-in URL, contact email, header and footer links, which homepage hero to use, whether /blog and /compare are switched on, and the **"Try the demo" flag** (`demo.enabled`, off by default) |
| `src/config/pricing.ts` | The Solo and Studio plans (monthly, yearly and Founding Studio prices), the Marketing add-on, the trial and the "Included on every plan" list (feeds /pricing, /signup, the home, niche and compare pages, and the SoftwareApplication JSON-LD) |
| `src/config/hero.ts` | The zoom hero's studio photo and where its monitor screen is (the one place to swap the photo) |
| `src/styles/tokens.css` | Colors, fonts, spacing and radii |
| `src/styles/global.css` | Base styles, buttons, section rhythm, long-form (`.prose`) styles |
| `src/layouts/` | `BaseLayout` (head, SEO, header, footer), `ProseLayout` (legal pages), `PostLayout` (blog and compare posts) |
| `src/components/sections/` | One component per page section (HeroZoom, HeroStatic, Walkthrough, FeatureCards, FeatureRows, Faq, CtaBand, PricingPlans, …) |
| `src/components/mocks/` | Product illustrations shared by the walkthrough, the home feature cards and the /features rows (NeedsList, CheckoutSheet, PhoneBooking, ReminderPreview) |
| `src/components/StickyCta.astro` | The phone-only "Book a demo" bar (below 700px): it shows whenever none of the page's own "Book a demo" buttons is visible: a button counts as gone once its bottom edge passes under the sticky header, or once the zoom hero's copy fades below 40% opacity. On pages without one it shows from the first screen, footer included. The header's button is hidden on phones (it's in the menu), so exactly one shows at every scroll position. The hero's phone demo keeps its buttons and sheet above the bar |
| `src/pages/` | One file per route: home, /features/, /pricing/, /phone/, /spray-tan-studio-software/, /signup/, /help/, /compare/ (index plus `src/content/compare/*.md`), and the legal pages |
| `.seo/` | SEO workspace: keyword map, article briefs, page templates, Search Console tracking steps, AEO notes, the robots.txt rationale and the `/seo` skill's state (see `.seo/README.md` and `.seo/GUARDRAILS.md`) |
| `docs/screenshots/` | Full-page screenshots of key pages at 375, 768 and 1280px |
| `src/legal/` | Privacy, terms and security page bodies (HTML, ported word-for-word from the old site) |
| `src/content/blog/`, `src/content/compare/` | Markdown posts |
| `public/` | Files served as-is: logos, favicons (`favicon.ico` is made by `node scripts/generate-favicon.mjs`), `robots.txt`, the default social image, `_redirects` (Cloudflare edge redirects) |
| `wrangler.jsonc` | Cloudflare Worker config: the Worker `happli-website` serves `dist/` as static assets and runs `worker/` only for `/api/*` |
| `worker/` | The Worker script: `POST /api/waitlist` (the Marketing add-on waitlist on /pricing/; see below) and the changelog's storage routes (on in the Worker; see "What's new changelog") |
| `src/changelog/` | The "What's new" page and its RSS feed. Not in `src/pages/` on purpose: they are added to the build only when the changelog is on |
| `TODO.md` | Launch blockers, claims to confirm and placeholders to fill |

## Homepage hero

The homepage has two heroes. Pick one with `heroVariant` in `src/config/site.ts`:

- `'zoom'` (default): `HeroZoom.astro`, the scroll-zoom hero from the design mockup. As you scroll, the studio photo zooms into the monitor on the front desk, the app screen lands full size, and three panels slide in. Visitors who prefer reduced motion get the final frame laid out statically, and visitors without JavaScript get a one-screen hero.
- `'static'`: `HeroStatic.astro`, a simpler hero with the calendar illustration below the copy.

### The app screen in the zoom hero

The screen that lands in the monitor is `AppScreen.astro`: the owner app's Calendar day view for a sample studio (Golden Glow, Thursday, Aug 27), laid out at 1280×784 and scaled to fit. Its sample data lives in the component's frontmatter, and the header stats, utilization and summary are computed from it; the build fails if they drift from the agreed numbers.

Once the zoom has landed (and before the panels slide in), the screen can be used: open an appointment and check out, open the gap to start a new booking, review and approve the gap offer draft, and switch days in the week strip. Nothing is sent or booked. Until then the screen is `inert`, so Tab and clicks pass it by, and scrolling on closes anything that's open. Nothing inside it scrolls or listens to wheel or touch events, so the page always scrolls normally.

On phones the app is laid out 640px wide with its rail hidden, and the landed screen grows taller so it fills the screen down to two buttons ("Open an appointment", "See what needs you"). Those buttons and the "Needs you" pill open the panels as a bottom sheet at normal page size. With reduced motion, the screen is usable right away.

### Swapping the hero photo

The photo and the monitor's position in it are set in one place, `src/config/hero.ts`:

1. Put the new photo in `src/assets/` and point the import in `src/config/hero.ts` at it.
2. Set `monitor` to the monitor screen's box in the new photo, in the photo's own pixels: `x0` left edge, `y0` top edge, `x1` right edge, `y1` bottom edge.

Astro serves the photo as WebP at several widths (up to the photo's own width) with a JPEG fallback.

What the photo needs:

- **Shape and size:** landscape **16:9**, at least **1920×1080**, ideally **2560×1440**. On phones the photo is drawn about 1550 CSS px wide and then zoomed 3–4×, so extra pixels keep it sharp. A high-quality JPEG is fine.
- **Monitor:** shot **straight on** (not at an angle), because the app is drawn over the screen as a flat rectangle. Screen shape about **16:10** (1.6–1.65), about **15–25% of the photo's width**.
- **Position:** the monitor **near the horizontal center** (phones in portrait only see roughly the middle quarter of the photo's width) and about **40–60% of the way down**.
- **Top third:** calm, with **no signage or text**. The headline sits over it behind a light gradient.
- The screen itself can be blank; it gets covered.

## Motion below the hero

Every section below the zoom hero has one small moment as it scrolls into view. `public/motion/reveal.js` drives them, with the styles and the mock timelines in `public/motion/motion.css`. `BaseLayout` loads the script on the first scroll (or 3s after the page has loaded), and the script loads the CSS. Neither is bundled into the page, which keeps them off the hero's first paint (measured: as a module, inline or deferred script, it pushed the first paint back by about 150ms in Lighthouse).

| Attribute | What it does |
|---|---|
| `data-reveal` | The element fades in and rises 12px once 18% of it is on screen |
| `data-reveal-stagger` | The same for each child as it comes into view; children arriving together follow one another 80ms apart (the last by 400ms) |
| `data-play` | Plays a mock's one-shot sequence; its timeline (each step's delay, keyframes and duration) is in `motion.css`. `data-type` types text out and `data-count` counts a figure up. A mock inside a card starts 150ms after its card begins to appear. `data-play="manual"` is started by its own component (the walkthrough's day view) |
| `data-draw` | Sets `--p` from the scroll, which draws the How it works connector; it's complete just before the section is centered |

Rules: everything runs once and never loops; only `opacity` and `transform` animate, and the animations fill backwards only, so a finished one leaves nothing behind (which would block scroll anchoring); single effects are 900ms or less and sequences 2.5s or less (the scroll-drawn line is the exception). The hidden start states only apply under `html.motion`, which the script adds when the visitor hasn't asked for reduced motion. So with reduced motion or without JavaScript the page is static and shows every end state, the How it works connector included (it's plain CSS, drawn in full unless the script draws it). Anything already on screen when the script starts (a reload partway down the page) stays in its end state. The walkthrough autoplays one pass through its four steps and stops on the last; its panel keeps one size whichever scene shows.

The feature cards on the home page crop their mocks to a 320px frame (the booking page and checkout show the bottom of the mock, where their moment ends); every end state sits fully inside the clear part of the frame.

## Add a blog post or a comparison page

1. Create a Markdown file (`.md` or `.mdx`):
   - blog post: `src/content/blog/my-post.md` → published at `/blog/my-post/`
   - comparison ("Happli vs X" / alternatives): `src/content/compare/happli-vs-x.md` → published at `/compare/happli-vs-x/`
2. Start it with frontmatter:

```yaml
---
title: 'How deposits cut spray tan no-shows'   # required, up to 70 characters
description: 'One or two sentences for search results and social cards.'  # required, up to 170 characters
pubDate: 2026-10-15            # required
updatedDate: 2026-11-01        # optional
author: 'Grant Kantsios'       # required
tags: ['deposits', 'no-shows'] # optional, defaults to []
draft: true                    # optional, defaults to false
heroImage: './images/deposits.jpg'  # optional, path relative to the post file
heroImageAlt: 'A client paying a deposit on her phone'  # recommended when heroImage is set
competitor: 'Other Booking App'     # required for compare pages only
todo: ['A claim to verify']         # optional, compare pages: never rendered
---
```

3. Write the post in Markdown below the frontmatter.
4. When you publish it (`draft: false`), add its URL to `src/config/sitemap-lastmod.json` with the same day as its `pubDate`, and move the hub (`/blog/` or `/compare/`) to that day too. When you change a published post's content later, set `updatedDate` and its map entry to the same day. The build fails if they're missing or disagree.

**Drafts:** `draft: true` posts show in `npm run dev` (with a "Draft preview" badge) so you can review them. They are left out of the production build, the sitemap and the RSS feed. Set `draft: false` to publish.

Each post gets Open Graph and Twitter tags and `BreadcrumbList` structured data, plus `Article` (blog posts) or `BlogPosting` (compare posts). Blog posts can set an optional `ogImage` (a path under `public/`, falling back to `/og-default.png`), keep `description` to 155 characters, and default `author` to "Happli team". Once its section is switched on (below), a post also gets a canonical URL and an entry in the sitemap. Published blog posts go into `/blog/rss.xml` (`/rss.xml` redirects there).

**Writing a blog post.** Blog posts use `src/layouts/BlogPostLayout.astro`: byline, key takeaways, a contents list built from the H2s (a sticky sidebar from 1100px wide, a collapsed "On this page" below that), About the author, related posts and the CTA band. Frontmatter on top of the shared fields:

- `author`: an id from `src/content/authors.json` (defaults to `happli-team`). Each author has a name, title, one-line bio, an optional longer `bio`, a photo under `src/assets/authors/` and optional `sameAs` profile links. A `Person` author gets Person schema linked to the About the author box.
- `reviewer` (optional): another author id, shown as "Reviewed by".
- `tldr` (optional): 1 to 6 short strings for the Key takeaways box.
- `faq` (optional): a list of `{ q, a }`, rendered after the body with FAQPage schema. Without it, a post has no FAQPage schema.
- `related` (optional): up to 3 blog slugs to pin under More from the blog. Otherwise posts sharing a tag, then the newest, fill it. It's hidden while there are no other posts.
- In an `.mdx` post, `<ProsCons pros={[...]} cons={[...]} />` (`src/components/blog/ProsCons.astro`) shows pros and cons side by side. Markdown tables get the comparison-table style.

Links to other sites inside a blog post open in a new tab (`scripts/external-links.mjs`).

**Switching a section on.** /blog and /compare are on in `src/config/site.ts` (`sections`). While a section is off, its pages still build and work by URL, but they're marked noindex, left out of the sitemap and the footer, and (for the blog) the RSS link is left out of the page head. Blog is in the header `nav`.

## Analytics

Every page loads Umami (`analytics.teamhappy.io`) and Google Tag Manager (`GTM-T3TTM9JP`) from `src/layouts/BaseLayout.astro`, on production and preview builds alike. GA4 is configured inside GTM, not in code. Their hosts are allowed in the CSP in `public/_headers`; a GTM "Custom HTML" tag needs inline script and is blocked by that CSP.

Clicks are tracked too, by default, when an element has `data-umami-event` (plus optional `data-umami-event-*` properties). Use `src/lib/umami-events.mjs` rather than inventing new event names. Markdown and MDX links (blog, compare, guides) get the same attributes through the Sätteri HAST plugin in `src/lib/rehype-umami-events.mjs`. Standard names: `Book now` on every TidyCal "Book a demo" link (`data-umami-event-location` is `header`, `hero`, `footer`, `sticky`, or a section id); `Signup` on Get started / `/signup/` links; `Email` on `mailto:` links. `scripts/check-umami-events.mjs` runs at the end of `npm run build` and fails if a book-a-demo link is missing `data-umami-event="Book now"`, so this stays the default.

## SEO

- `@astrojs/sitemap` writes `sitemap-index.xml` on every build, and `public/robots.txt` points to it. Every URL gets its `<lastmod>` from the checked-in map `src/config/sitemap-lastmod.json`: route → the America/New_York day of the page's last real content change. There are no git calls (Cloudflare Workers Builds clones shallowly) and no fallback date. Update a page's entry in the same change as its content, add one for every new page, and move `/blog/` or `/compare/` forward when an article is added. Changes that don't show on the page (analytics attributes, structured data alone, CSS) don't count. `src/lib/sitemap-lastmod.mjs` fails the build when a sitemap URL has no entry, an entry has no sitemap URL, a date is in the future, an article's date differs from its frontmatter `updatedDate` (or `pubDate`), or a hub is older than its newest article.
- **IndexNow.** After every push to `main`, `.github/workflows/indexnow.yml` runs `scripts/indexnow-ping.mjs`. The script waits for the deploy, checks the key file `public/975a3ed7c3c69fc7ce07e95f6d1870a3.txt` is live at `https://gohappli.com/975a3ed7c3c69fc7ce07e95f6d1870a3.txt`, and then submits every sitemap URL to `api.indexnow.org` (Bing and others; Google doesn't use IndexNow). The key is public by design, so it isn't a secret. To check what would be sent: `node scripts/indexnow-ping.mjs --dry-run`. To submit only some URLs: `node scripts/indexnow-ping.mjs /pricing/ /blog/<slug>/`, or run the workflow by hand with its `urls` input. If you change the key, rename the file and update `KEY` in the script.
- Every page sets a unique title and meta description, a canonical URL (on `https://gohappli.com`, with a trailing slash), and Open Graph and Twitter tags. The default share image is `public/og-default.png` (1200×630).
- Every page has `Organization` and `WebSite` JSON-LD (added in `BaseLayout`). Home, /pricing/ and the niche page add `SoftwareApplication` with the Solo and Studio `offers`; any page that renders an FAQ gets `FAQPage`; other pages get `BreadcrumbList`.
- `public/robots.txt` allows search and AI-answer crawlers and blocks training-only crawlers. See `.seo/robots.md`.

## Deploy

The site runs on **Cloudflare Workers**. `wrangler.jsonc` names the Worker `happli-website` (it must match the Cloudflare project name), serves `./dist` as static assets, and uses `dist/404.html` for unknown paths. Pages never run the Worker script: only `/api/*` does (`run_worker_first`), for the waitlist below.

Cloudflare Workers Builds is connected to this GitHub repo and deploys on every push to the production branch (`main`). Build settings in the Cloudflare dashboard (**Workers & Pages → happli-website → Settings → Build**):

| Setting | Value |
|---|---|
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy` |
| Preview command (non-production branches, if preview builds are on) | leave the default, `npx wrangler preview` |
| Root directory | `/` (the repo root; leave blank) |
| Node version | 22, from `.node-version` (no `NODE_VERSION` variable needed) |

Workers Builds installs dependencies with `npm` (from `package-lock.json`) and uses the Wrangler version in `package.json`.

One-time launch step: point gohappli.com at the Worker. In Cloudflare, open the `happli-website` Worker and go to **Settings → Domains & Routes → Add → Custom Domain**, then add `gohappli.com` (and `www.gohappli.com` if wanted). The gohappli.com zone must be on Cloudflare, and Cloudflare won't create a Custom Domain on a hostname that already has a CNAME record, so delete the old GitHub Pages DNS records for those hostnames first. Cloudflare then creates the DNS records and certificate.

**URLs and redirects.** Pages live at trailing-slash URLs (`/features/`), and Cloudflare redirects `/features` to `/features/`. `public/_redirects` sends the old `/privacy.html`, `/terms.html` and `/security.html` URLs (and `/privacy`, `/terms`, `/security`) straight to `/privacy/`, `/terms/` and `/security/` with a 301.

## Marketing add-on waitlist

The Marketing add-on card on /pricing/ has a "Get notified when it launches" form. It posts to `/api/waitlist` (`worker/waitlist.ts`), which:

1. returns a silent success if the hidden honeypot field (`company`) is filled,
2. validates the email on the server,
3. verifies the [Cloudflare Turnstile](https://developers.cloudflare.com/turnstile/) token (the widget is invisible unless Cloudflare needs the visitor to click),
4. subscribes the email in [Kit](https://kit.com) and tags it **Happli Marketing waitlist** (an email that's already in Kit counts as success). A `kit_` secret is sent to the v4 API; any other key still uses v3.

Sign-ups are rate-limited to 5 a minute per IP (the `WAITLIST_RATE_LIMITER` binding in `wrangler.jsonc`). Nothing personal (email, IP, token) is logged. If the server-side variables are missing, the endpoint answers `503` and the form shows its "Something went wrong" message.

### Demo bookings → Kit (cron)

Every 5 minutes (`triggers.crons` in `wrangler.jsonc`) the Worker's `scheduled` handler (`worker/demo-sync.ts`) reads TidyCal bookings that started in the last 24 hours or start later (`GET https://tidycal.com/api/bookings?starts_at=…`, paged), keeps the **Happli Demo** ones created in the last 24 hours that aren't canceled or deleted, and tags each contact **Happli demo** in Kit. The windows overlap and Kit's tag subscribe is idempotent, so no state is stored and an outage shorter than a day loses nothing. It reads at most 25 pages per run and logs a warning count if it hits that cap. Only counts and status codes are logged. If a secret or variable is missing it does nothing and logs which names are missing.

Environment variables:

| Name | Where | Required | What it is |
|---|---|---|---|
| `PUBLIC_TURNSTILE_SITE_KEY` | **Build** variable (Workers & Pages → happli-website → Settings → Build → Variables), or `.env` locally | Yes | The Turnstile widget's site key. It's public and is baked into /pricing/ at build time, so rebuild after changing it |
| `TURNSTILE_SECRET_KEY` | Worker **secret** (Settings → Variables and Secrets, or `npx wrangler secret put TURNSTILE_SECRET_KEY`) | Yes | The Turnstile widget's secret key |
| `KIT_API_KEY` | Worker secret | Yes | A Kit **v4** API key from Settings → Developer (it starts with `kit_`). A v3 API key still works. Do not use the v3 API secret |
| `KIT_WAITLIST_TAG_ID` | Worker variable in `wrangler.jsonc` (`vars`) | Yes | The id of the Kit tag "Happli Marketing waitlist" (`24908051`). It isn't secret |
| `TIDYCAL_API_TOKEN` | Worker **secret** (`npx wrangler secret put TIDYCAL_API_TOKEN`) | Yes, for the demo cron | TidyCal API token, read-only use of `GET /api/bookings` |
| `TIDYCAL_BOOKING_TYPE_ID` | Worker variable in `wrangler.jsonc` | Yes, for the demo cron | TidyCal booking type "Happli Demo" (`2132151`) |
| `KIT_DEMO_TAG_ID` | Worker variable in `wrangler.jsonc` | Yes, for the demo cron | Kit tag "Happli demo" (`24907991`) |

Add `gohappli.com` (and any preview hostnames) to the Turnstile widget's allowed hostnames. To try it locally, Turnstile's [test keys](https://developers.cloudflare.com/turnstile/troubleshooting/testing/) always pass:

```sh
PUBLIC_TURNSTILE_SITE_KEY=1x00000000000000000000AA npm run build
# Demo-booking cron: run `npx wrangler dev --test-scheduled`, then open /__scheduled?cron=*/5+*+*+*+*
npx wrangler dev --var TURNSTILE_SECRET_KEY:1x0000000000000000000000000000000AA --var KIT_API_KEY:<a test key>
```

`npm test` runs the Worker tests. They mock `fetch`, so nothing reaches Kit or Cloudflare.

## What's new changelog (/changelog/)

A public, weekly "What's new" page with an RSS feed and a per-week "Copy Facebook post" button. The plan: a happli-coo GitHub Action filters merged, deployed pull requests, and writes only sanitized one-line entries (and an optional WebP screenshot) to this site's Worker, which stores them in Cloudflare KV and R2. The site build reads them back from the Worker. No GitHub token or private-repo access exists in this repo or its build. This repo holds the read side, the page and the write endpoint; the Action is a separate change.

**Two switches, both named `CHANGELOG_ENABLED`.** The Worker var in `wrangler.jsonc` is `"true"`, so the Worker's changelog routes (write, read, image) are live, backed by the bindings `CHANGELOG_KV` (Workers KV namespace `happli-changelog`, id `0e7972f7a79c45178b2f5427815d4910`) and `CHANGELOG_IMAGES` (R2 bucket `happli-changelog-images`), both declared in `wrangler.jsonc`. The page is controlled separately by the **build** variable: without `CHANGELOG_ENABLED=true` in the build, the build has no `/changelog/` page, no RSS, no sitemap entry and no footer or roadmap link (`src/lib/changelog-flag.ts`; `worker/test/changelog-build.test.ts` pins this). So the page is published only by a build that has the build variable, and it is not set yet (last open steps in the checklist below). If the Worker var is set to anything but `"true"`, its changelog routes answer exactly as if they did not exist.

**Empty storage is fine.** With the bindings present and nothing stored yet (no `entries:v1` key), `GET /api/changelog/entries` answers `200` with `{"entries":[]}`, so the first build with the changelog on shows the curated backfill only (`worker/test/changelog-worker.test.ts` pins this). Only a missing binding gives `503`.

| Piece | Where |
|---|---|
| Entry shape and the text rules (plain ASCII sentence, at most 160 characters, no URL, email, phone or markup; images only `/changelog/img/<sha256>.webp`) | `src/lib/changelog-entry.ts`, used by the Worker and the build |
| Build-time loader: reads `GET /api/changelog/entries` from the Worker, merges `src/config/changelog-backfill.json`, drops ids in `src/config/changelog-removals.json`. A failed read or one invalid entry fails the build, so the previous site stays live | `src/lib/changelog.ts` |
| Weeks (Monday to Sunday, New York time), counts, the Facebook post | `src/lib/changelog-weeks.ts` |
| Page and feed | `src/changelog/index.astro`, `src/changelog/rss.xml.ts` |
| The backfill's images, built into the site at `/changelog/img/<sha256>.webp` (only when the changelog is on, only those a shown entry uses) | `src/config/changelog-backfill-images/`, `src/changelog/image.ts` |
| Write endpoint `POST /api/internal/changelog` (multipart: `entries` JSON, optional `image`), read endpoint, image route `GET /changelog/img/<hash>.webp` | `worker/changelog.ts` |
| GitHub Actions OIDC check | `worker/github-oidc.ts` |

**Write access.** Only a request with a valid GitHub Actions OIDC token passes: issuer `https://token.actions.githubusercontent.com`, audience `https://gohappli.com/changelog-ingest`, repository `gkantsios/happli-coo`, ref `refs/heads/main`, `job_workflow_ref` `gkantsios/happli-coo/.github/workflows/changelog-publish.yml@refs/heads/main`, GitHub-hosted runner, signature checked against GitHub's published keys. Anything else gets `401`. Images must be `image/webp`, a real WebP file, at most 1 MB.

**The curated backfill** (`src/config/changelog-backfill.json`) is the changelog's history from before the automation: November and December 2026, one plain sentence per studio-visible change, each checked by Code Review and approved by the owner as a set. It is merged with the entries stored by the Worker, so it needs no storage of its own.

- Entry: `{id, date, text, image?}`, the same shape and text rules as every stored entry (`worker/test/changelog-backfill.test.ts` runs the validator over the whole file).
- Two optional fields exist **only** in the backfill file, never in an entry the Worker stores or accepts: `link` (`{label, href}`: one small button after the text, for example the iPhone app's App Store button) and `headline` (`true`: the entry is pinned first in its week and tagged "New"). The build checks `href` against an allowlist: `https` on exactly `apps.apple.com`, no port, credentials, query or fragment (`hrefProblem` in `src/lib/changelog-entry.ts`). The Worker's validator and the read of its stored entries reject both fields as unknown, and an entry read from the Worker that has one fails the build. The button renders with `rel="noopener"` and an accessible name; the RSS feed carries the link in the item's description and HTML content.
- `date` is the New York day the change merged to `main`. For the backfill, the merge day stands in for the production day.
- `id` is the first 32 hex characters of `SHA-256("happli-changelog:backfill:v1:" + a short topic key)`, for example the key `custom-time-booking`. The happli-coo publish job's ids are `SHA-256("happli-changelog:v1:" + merge commit SHA)`, a different input, so the two sets can never collide. A stored entry with the same id replaces a backfill one.
- The backfill runs from 2 November to 30 December (New York). Its November entries sit in their own November weeks.
- The December backfill ends at 30 December (New York). The live job covers everything from `CHANGELOG_SINCE` on, so there are no 31 December backfill entries. The job reads `CHANGELOG_SINCE` as an instant and keeps a pull request when its merge time is at or after it (`Date.parse(mergedAt) >= since`, `src/lib/changelog/publish/config.ts` and `github.ts` in happli-coo). A bare date such as `2026-12-31` means 00:00 **UTC**, which is 7 PM on 30 December in New York, so it would also pick up the last five hours of 30 December and repeat those entries. Set it with the New York offset instead: `CHANGELOG_SINCE=2026-12-31T00:00:00-05:00` (the same instant as `2026-12-31T05:00:00Z`). A pull request merged at 23:59:59 on 30 December New York time is then left to the backfill, and one merged at 00:00:00 on 31 December or later goes to the live job. Never set it earlier than that, or a December change would appear twice: once here and once, under a different id, from the job. (The job dates an entry by the New York day it first confirms the change live, not by the merge day.)
- An image is a WebP re-encoded from a demo-data screenshot (at most 1600 wide, no metadata, under 1 MB), kept at `src/config/changelog-backfill-images/<sha256 of the file>.webp`. The build copies the ones a shown entry uses to `dist/changelog/img/`, so they need no R2 object. In production the Worker is asked for `/changelog/img/*` first: it answers from R2 when the file is there and otherwise passes the request on to the static assets, which serve the built file. The Worker puts the same strict headers on that static file as on an R2 one (`Content-Type: image/webp`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'; sandbox`, a one-year immutable cache), only while the changelog is on and only for `/changelog/img/<hash>.webp`; `public/_headers` is not used for this, so a default build's `_headers` is unchanged. (`worker/test/changelog-worker.test.ts` pins both; before R2 exists the Worker passes every image request on). A default build (changelog off) outputs none of them.
- Entries are stored as plain ASCII (the validator's rule), so an apostrophe is a straight `'`. It is shown curly on the page, in the RSS feed and in the copied Facebook post (`typographic` in `src/lib/changelog-weeks.ts`), so future automated entries look the same.
- To take an entry down, add its id to `src/config/changelog-removals.json`; its image is then not built either.

**Previews and tests** render with the checked-in fixtures (invented sample lines and a drawn sample image, never published): `CHANGELOG_ENABLED=true CHANGELOG_SOURCE=fixtures npm run dev` (or `build`). Fixtures refuse to run on Cloudflare's build servers.

**Launch checklist:**

1. ~~Create one Workers KV namespace and one R2 bucket.~~ Done: KV namespace `happli-changelog` (id `0e7972f7a79c45178b2f5427815d4910`) and R2 bucket `happli-changelog-images`, same account as the Worker.
2. ~~Declare the bindings in `wrangler.jsonc`.~~ Done: `"kv_namespaces": [{ "binding": "CHANGELOG_KV", "id": "0e7972f7a79c45178b2f5427815d4910" }]` and `"r2_buckets": [{ "binding": "CHANGELOG_IMAGES", "bucket_name": "happli-changelog-images" }]`.
3. Worker var: ~~set `CHANGELOG_ENABLED` to `"true"` in `wrangler.jsonc`~~ done. **Still open:** add the **Build** variable `CHANGELOG_ENABLED=true` (Settings → Build → Variables). This is what publishes the page.
4. ~~Add a Cloudflare deploy hook for the happli-coo Action to call after it writes.~~ Done: the deploy hook `changelog-publish` (branch `main`) exists. Its URL is a secret: it lives only in the happli-coo secret `CHANGELOG_DEPLOY_HOOK_URL` and never in this repo.
5. In happli-coo (Settings, Secrets and variables, Actions): secrets `CHANGELOG_VERSION_TOKEN` (the same value is set on the Railway production web service) and `CHANGELOG_DEPLOY_HOOK_URL`; variables `CHANGELOG_VERSION_URL`, and `CHANGELOG_SINCE=2026-12-31T00:00:00-05:00` (see the backfill notes above; not the bare date).
6. **Still open, last:** set the happli-coo variable `CHANGELOG_PUBLISH_ENABLED=true`.
