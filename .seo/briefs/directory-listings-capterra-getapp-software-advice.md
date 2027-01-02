# Brief: directory listings on Capterra, GetApp and Software Advice

> **DRAFT. NOT SUBMITTED.** Internal working notes, prepared January 2, 2027 (daily batch 5). Nothing here has been submitted to any directory, and no account has been created. Submitting, creating vendor accounts, accepting any directory terms and choosing any paid option stay with Grant (`GUARDRAILS.md` rule 3: the loop never submits to directories and never contacts anyone). This file lives in `.seo/briefs/` and is not served by the site. Don't copy it into `src/` or `public/`.

## Status

| | |
|---|---|
| Status | Draft, not submitted |
| Owner | Grant |
| Prepared | 2027-01-02 from the live gohappli.com pages (/, /features/, /pricing/, /spray-tan-studio-software/, /help/, the changelog) and the Happli help center, all fetched that day |
| Tracked in | `.seo/needs-you.md` (NY-1) |
| Recheck before submitting | Prices and the trial on https://gohappli.com/pricing/, and anything marked "coming soon" or "early access" on https://gohappli.com/features/ |

## What we could not check

On January 2, 2027, capterra.com, getapp.com and softwareadvice.com returned HTTP 403 to automated fetches, and the Gartner Digital Markets site dropped the connection. So this brief **does not state** any of the following. Confirm each one in the vendor portal before you fill in a form:

- The vendor sign-up URL for each directory, and whether one account covers all three.
- Who operates each site, and whether a free basic listing exists.
- Required fields, character limits for the descriptions, screenshot and logo sizes, and any verification steps.
- The exact category names each directory uses.
- Any review-collection or lead (pay-per-click) programs and their terms.

Don't write any of those into this brief as fact until they have been read on the directory's own pages, with the date checked.

## Rules for the listing

- **No invented social proof.** No reviews, ratings, review counts, customer names, customer counts, logos or testimonials. Happli has none to cite here. Don't seed or solicit reviews in exchange for anything.
- **Prices must match https://gohappli.com/pricing/** on the day you submit. If a form wants a single starting price, use the launch price billed monthly ($52/month) and say "launch price". Don't list the Marketing add-on as available; it's coming soon.
- **Only shipped features.** Leave out anything "coming soon" (AI COO chat, the Marketing add-on, redeeming package sessions at checkout, the open API) and say "early access" for the website chat assistant if you list it at all.
- **Imports are done by Happli's team.** Don't describe a self-serve CSV import or a direct integration with another booking system.
- **The banned competitor** (`GUARDRAILS.md` rule 4) never appears in any field, including "alternatives" or "competitors" fields.

## Company and website details

| Field | Value | Source |
|---|---|---|
| Product name | Happli | site |
| Legal entity | Happy Industries, Inc. dba Happli | `src/config/site.ts` (footer on every page) |
| Mailing address | 10124 Buggy Horse Rd, Charlotte, NC 28277, United States | `src/config/site.ts` |
| Website | https://gohappli.com | site |
| Pricing page | https://gohappli.com/pricing/ | site |
| Features page | https://gohappli.com/features/ | site |
| Help center | https://support.gohappli.com/ | /help/ |
| Contact email | hello@gohappli.com | /help/ |
| Demo link | https://tidycal.com/gkantsios/happli-demo (30-minute call) | /pricing/ |
| Sign in | https://app.gohappli.com/login | /help/ |
| Platforms | Web browser at https://app.gohappli.com (desktop and phone), and an iPhone app on the App Store: https://apps.apple.com/us/app/happli/id6839446516 | `public/llms.txt`, changelog (Dec 16, 2026) |
| Languages / market | English, United States | `.seo/config.json` |
| Founded, headcount, funding | Not stated on the site. Grant to fill in if a form requires it; don't guess | |
| Logo | `public/logo.png` and `public/logo-white.svg` (pick the format the directory asks for) | repo |
| Screenshots | `docs/screenshots/` has full-page site screenshots; product screenshots from the app would be better. Grant to choose | repo |

## Pricing (from https://gohappli.com/pricing/, checked 2027-01-02)

- **Pricing model:** subscription, one plan with every feature, priced per team member who takes bookings.
- **Happli plan:** $52/month at launch pricing (regular $69), or $44/month billed yearly ($528/year; regular $59), for 1 team member who takes bookings.
- **Each extra team member who takes bookings:** +$10/month, or +$8.60/month billed yearly.
- **Extra locations:** half price. Front desk and admin logins are always free.
- **Free trial:** free until your studio goes live, for up to 30 days.
- **Setup and client import:** free. No setup fee, no contracts, cancel anytime.
- **Card payments:** through the studio's own Stripe account at Stripe's standard rate. Happli takes no cut.
- **Launch pricing note (say it if there's room):** launch pricing is locked for the features in your plan for as long as you stay subscribed. New features added later may cost more.
- **Marketing add-on:** coming soon, optional. Leave it off the listing until it launches.

If a form asks "Free version?", the answer is no. If it asks "Free trial?", yes, with the wording above.

## Suggested categories

These are suggestions only. The names below describe what Happli does; they are **not** confirmed category names on any directory. Pick the closest match from each directory's own category list.

1. Salon software (primary)
2. Spa and beauty salon software
3. Appointment scheduling software
4. Tanning salon or spray tan software, if a category exists
5. Online booking software

## Descriptions

### Tagline (68 characters)

> Booking software for spray tan and beauty studios, with AI built in.

### Short description (155 characters)

> Booking software for spray tan and beauty studios: online booking with deposits, no-show fees, reminders, packages and checkout on your own Stripe account.

### Short description, longer variant (294 characters)

> Happli is booking software for spray tan studios, mobile spray tan artists and beauty pros. Clients book online and pay a deposit, get reminders in your own words, and check out on your own Stripe account. Open gaps, waitlist matches and drafted texts land in one short list for you to approve.

### Long description (191 words, about 1,150 characters)

> Happli is booking software for spray tan studios and appointment-based beauty businesses, including mobile spray tan artists, estheticians, and lash and brow artists. Clients book on a phone-friendly booking page and can pay a deposit to confirm. Automatic confirmations and reminders go out by text, email or both, in your own wording, with custom messages such as prep instructions before a spray tan.
>
> The calendar shows the whole team's day, with open gaps marked. Gaps, waitlist matches and drafted texts, such as gap offers and "on my way" messages for mobile appointments, wait in one "Needs you" list and send only after you approve them. At checkout you collect the balance, tips and sales tax, and you can charge a no-show fee as a percentage of the service.
>
> Payments run on the studio's own Stripe account at Stripe's standard rate, and Happli takes no cut. Happli also handles prepaid packages, online forms and waivers, client notes and history, and reports built from real payments. One plan includes every feature and a website built by our team. Setup and client import are free, done by Happli's team, and there are no contracts.

## Feature list (shipped, from https://gohappli.com/features/ on 2027-01-02)

Use these for "features" checklists. Tick only what's here.

- Online booking page for each location, shareable as a link or embedded on your website
- Deposits at booking, as a percentage of the service, for online bookings, bookings by your team, or both
- No-show fees, as a percentage of the service, collected through a secure Stripe payment page
- Card checkout through secure Stripe checkout, tips, sales tax, and Mark paid for cash or other payments
- Refunds from the appointment
- Calendar with day and week views, a column per team member, drag-to-reschedule and block time
- Booking rules: minimum notice, how far ahead clients can book, cancellation window
- Staff hours, closed days and date ranges
- Multiple locations, including mobile locations, each with its own booking page
- Automatic confirmations and reminders (day before, two hours before), moved or canceled notices, thank-you and time-to-come-back messages, by text, email or both
- Editable message wording, test sends, quiet hours, and up to three custom messages (for example prep instructions)
- Waitlist, including an optional online waitlist, with matches to openings
- Gap offers drafted for you to approve
- Prepaid session packages with client balances
- Client list with notes, visit history, spend and no-shows; STOP opt-outs respected
- Online intake forms and waivers
- Reports: money collected, tips, deposits, no-show fees, package sales, refunds, visits, new vs returning clients, by team member, service and location, with CSV export
- AI features you review before anything is saved or sent: form import from Word or PDF, review request texts, profile from your website, and ask your reports (the roadmap says it is turning on studio by studio, so confirm before listing)
- Client import done by Happli's team, with reminders for imported bookings off until you choose a start date
- Website included, built by Happli's team (gohappybeauty) and kept in sync with Happli
- iPhone app on the App Store

**Leave off (not shipped or not general):** AI COO chat (coming soon), Marketing add-on (coming soon), redeeming package sessions at checkout (coming soon), open API (coming soon), in-person card readers (in progress on the roadmap), memberships (the roadmap says they're turning on studio by studio; confirm with Grant before listing). Website chat assistant: early access only, so list it as early access or not at all.

**Integrations to list:** Stripe (payments, through Stripe Connect). Nothing else is confirmed as an integration. Don't list Vagaro, Square or any other booking system as an integration.

## Per-directory notes

Each directory's requirements are unconfirmed (see "What we could not check"). These notes are what to prepare and what to watch for, not what the directory requires.

### Capterra

- Use the short description and the long description above. If the form has a separate "target audience" field: spray tan studios, mobile spray tan artists, estheticians, lash and brow artists, and small beauty studios with one or more locations.
- Pick the salon or spa category first, then appointment scheduling.
- Pricing: one plan, $52/month launch price, per team member who takes bookings, free trial until go-live (up to 30 days).
- Leave any review sections empty until real customers leave reviews. Don't ask staff, friends or family to review.
- If the portal offers a paid or pay-per-click program, note its terms here and leave the decision to Grant.

### GetApp

- Use the same descriptions, with the feature list above for any feature checklist.
- Integrations: Stripe only.
- Platform fields: web-based, plus iPhone (App Store). Don't claim Android.
- Check whether the listing is created from the same vendor account as Capterra before creating a new one, so there aren't duplicate profiles.

### Software Advice

- Use the longer short description (294 characters) where there's one summary field.
- If the portal asks about lead, advisor or paid programs, record the terms here, with the date read, and leave the decision to Grant.
- Deployment: cloud, web browser. Support: email (hello@gohappli.com), help center, and chat in the help center. Don't list phone support.

## After submitting (for Grant)

- Record in this file: the date submitted, the vendor account used, each listing URL once live, and the category chosen.
- Check that the listing shows the current price and no feature from the "leave off" list.
- Add each live listing URL to `.seo/daily-log.md` so the next `/seo` run can check it, and recheck the prices whenever `src/config/pricing.ts` changes.
