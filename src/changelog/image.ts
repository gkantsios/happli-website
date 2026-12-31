// Serves the checked-in changelog images at /changelog/img/<sha256>.webp, the path the Worker serves stored images from
// (worker/changelog.ts). Only added to the build when the changelog is on (src/lib/changelog-integration.ts), so a
// default build has no /changelog/ folder at all.
//
// - The curated backfill's images live in src/config/changelog-backfill-images/. They are built into dist/ so they appear
//   without R2 existing at build time (R2 is only created at launch).
// - With CHANGELOG_SOURCE=fixtures (previews and tests only) the drawn sample images in src/config/changelog-fixtures/ too.
// - Only an image that a shown entry points at is built: an image of a removed entry (src/config/changelog-removals.json)
//   or one nothing references is never published. An image the live entries name that is not here is not an error: the
//   Worker serves it from R2.
// Static assets versus the Worker: wrangler.jsonc runs the Worker first for /changelog/img/*. With the changelog on, the
// Worker answers from R2 when it has the file and otherwise (R2 not bound yet, or no such object) passes the request on to
// the static assets, which serve the file built here. Pinned in worker/test/changelog-worker.test.ts.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { APIRoute } from 'astro';
import { getChangelog } from '../lib/changelog';
import { IMAGE_SRC_RE } from '../lib/changelog-entry';

const BACKFILL_DIR = 'src/config/changelog-backfill-images';
const FIXTURES_DIR = 'src/config/changelog-fixtures';

const dirsFor = (source: string) => [BACKFILL_DIR, ...(source === 'fixtures' ? [FIXTURES_DIR] : [])].map((d) => path.join(process.cwd(), d));
const fileFor = (source: string, hash: string) => dirsFor(source).map((d) => path.join(d, `${hash}.webp`)).find((f) => existsSync(f));

export async function getStaticPaths() {
  const { source, entries } = await getChangelog();
  const hashes = new Set(entries.flatMap((e) => (e.image ? [IMAGE_SRC_RE.exec(e.image.src)![1]!] : [])));
  return [...hashes].filter((hash) => fileFor(source, hash)).map((hash) => ({ params: { hash } }));
}

export const GET: APIRoute = async ({ params }) => {
  const { source } = await getChangelog();
  return new Response(readFileSync(fileFor(source, params.hash!)!), { headers: { 'content-type': 'image/webp' } });
};
