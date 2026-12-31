// The site's Worker. Static pages are served straight from dist/ (assets); only /api/* runs this
// script first (wrangler.jsonc "run_worker_first"). Anything else that reaches it goes to the assets.
import { handleWaitlist, type WaitlistEnv } from './waitlist';
import { syncDemoBookings, type DemoSyncEnv } from './demo-sync';
import { handleChangelog, hardenStaticImage, type ChangelogEnv } from './changelog';

interface Env extends WaitlistEnv, DemoSyncEnv, ChangelogEnv {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/waitlist' || pathname === '/api/waitlist/') return handleWaitlist(request, env);
    // The public changelog's storage (worker/changelog.ts): null while CHANGELOG_ENABLED is not "true", so these
    // paths then behave exactly as if the code were not here (the /api/ 404 below, or the site's own 404 page).
    const changelog = await handleChangelog(request, env);
    if (changelog) return changelog;
    if (pathname.startsWith('/api/')) return Response.json({ ok: false, code: 'not_found' }, { status: 404 });
    return hardenStaticImage(request, env, await env.ASSETS.fetch(request));
  },

  // Cron (wrangler.jsonc "triggers"): tag new Happli Demo bookings in Kit. See worker/demo-sync.ts.
  async scheduled(_controller: unknown, env: Env, ctx: { waitUntil(promise: Promise<unknown>): void }): Promise<void> {
    ctx.waitUntil(syncDemoBookings(env));
  },
};
