import { isFeatureEnabled } from '../featureFlags';
import { getD1 } from '../db/db';
import { createAuth, type Session } from './auth';

/**
 * The signed-in visitor's session and user, from the request's cookie, or undefined if they're
 * signed out (or accounts are off). For server-rendered pages and endpoints only: prerendered pages
 * are built once for everyone, so they can't know who's reading.
 */
export async function getSession(request: Request): Promise<Session | undefined> {
  if (!isFeatureEnabled('user-accounts')) return undefined;
  const d1 = getD1();
  if (!d1) return undefined;
  const session = await createAuth(d1, request.url).api.getSession({ headers: request.headers });
  return session ?? undefined;
}
