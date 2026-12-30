// Previews only (CHANGELOG_SOURCE=fixtures): serves the drawn sample images in src/config/changelog-fixtures/ at
// /changelog/img/<hash>.webp, the path the Worker serves real images from. Never part of a production build.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { APIRoute } from 'astro';

const dir = path.join(process.cwd(), 'src/config/changelog-fixtures');

export function getStaticPaths() {
  return readdirSync(dir)
    .filter((name) => /^[a-f0-9]{64}\.webp$/.test(name))
    .map((name) => ({ params: { hash: name.replace(/\.webp$/, '') } }));
}

export const GET: APIRoute = ({ params }) =>
  new Response(readFileSync(path.join(dir, `${params.hash}.webp`)), { headers: { 'content-type': 'image/webp' } });
