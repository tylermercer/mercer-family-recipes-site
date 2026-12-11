import type { APIRoute } from 'astro';
import { isFeatureEnabled } from '../../../featureFlags';
import { getD1 } from '../../../db/db';
import { createAuth } from '../../../auth/auth';

// Better Auth's routes (src/auth/auth.ts): sign-in, sign-out, the session, and account changes.
export const prerender = false;

export const ALL: APIRoute = async ({ request }) => {
  if (!isFeatureEnabled('user-accounts')) {
    return new Response(null, { status: 404 });
  }
  const d1 = getD1();
  if (!d1) {
    console.error('User accounts need a D1 database bound as DB in wrangler.jsonc (see AGENTS.md).');
    return new Response('Accounts are unavailable', { status: 503 });
  }
  return createAuth(d1, request.url).handler(request);
};
