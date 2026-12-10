// PROPOSAL NUMBERS ONLY, for the hidden /pricing-preview/ page (src/pages/pricing-preview.astro).
// None of these prices are live. Nothing else on the site may import this file, and the live prices stay in
// src/config/pricing.ts until Grant signs off on a change.

/** The website on its own, for businesses not on Happli. Flat per site, covering every location page. */
export const websitePlan = {
  name: 'Website',
  monthly: 39,
};

/** SEO add-on, on either plan. Per location, per month. */
export const seoAddOn = {
  name: 'SEO add-on',
  perLocation: 49,
  features: [
    '2 blog posts a month',
    'A monthly Maps rank grid',
    'A check every 4 weeks of what chat assistants say about you',
    'A weekly wins-and-drops email',
    'An owner checklist',
  ],
};

/** One-time fee for existing website clients moving to the new website. */
export const rebuildFee = {
  start: 279,
  /** Goes up by `step` every `every` signups. */
  step: 20,
  every: 5,
  cap: 399,
};

/** The worked example on the page. */
export const exampleLocations = 4;
