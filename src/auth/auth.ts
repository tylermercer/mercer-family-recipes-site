/**
 * User accounts, with Better Auth (https://better-auth.com). The accounts are the family's, added
 * to each database by `pnpm family-members` (scripts/family-members.ts): nobody signs up, and
 * they're not in the repo. People sign in with a passkey,
 * and make their first one through their own invite link (src/utils/familyInvite.ts), which works
 * only for the account it was made for. Server code only.
 * Browser code uses `authClient.ts`, and pages read the visitor's session with `getSession.ts`.
 *
 * Better Auth's routes are served at /api/auth/* (src/pages/api/auth/[...all].ts). Its data
 * lives in D1 (src/db/), so a Worker builds one instance per request with that request's binding.
 */
import { betterAuth } from 'better-auth';
import { APIError } from 'better-auth/api';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { passkey } from '@better-auth/passkey';
import type { D1Database } from '@cloudflare/workers-types';
import { eq } from 'drizzle-orm';
import { ENV } from 'varlock/env';
import { getDb } from '../db/db';
import { schema, user } from '../db/schema';
import { SITE_NAME, WORKERS_DEV_HOST } from '../site';
import { isLocalDev } from '@utils/env';
import authAllowedHosts from '@utils/authAllowedHosts';
import { decodeInviteClaim, inviteClaimIsValid } from '@utils/familyInvite';
import passkeyRelyingParty from '@utils/passkeyRelyingParty';

/** The hosts links and passkeys may use: production, previews, and the dev server. */
const allowedHosts = authAllowedHosts({
  siteUrl: import.meta.env.SITE,
  workersDevHost: WORKERS_DEV_HOST,
  includeLocal: isLocalDev,
});

/**
 * @param d1 The D1 database, from the request's binding.
 * @param requestUrl The request's URL. Passkeys belong to the host they're made on, so it sets
 *   the relying party; a request to any other host than the site's own can't use passkeys.
 */
export function createAuth(d1: D1Database, requestUrl: string | URL) {
  if (!ENV.BETTER_AUTH_SECRET) {
    throw new Error('BETTER_AUTH_SECRET is not set (see AGENTS.md\'s "User Accounts" section).');
  }
  const db = getDb(d1);
  const relyingParty = passkeyRelyingParty(requestUrl, allowedHosts);

  return betterAuth({
    appName: SITE_NAME,
    secret: ENV.BETTER_AUTH_SECRET,
    baseURL: { allowedHosts },
    basePath: '/api/auth',
    database: drizzleAdapter(db, { provider: 'sqlite', schema }),
    // Limit how often each IP address can call the auth routes, which also slows guessing invite
    // tokens. The counters live in D1, since Worker isolates don't share memory. The dev
    // server doesn't limit, so sign-in can be tested freely.
    rateLimit: {
      enabled: !isLocalDev,
      storage: 'database',
      customRules: {
        // Pages check the session on every request: don't spend a D1 write on each.
        '/get-session': false,
      },
    },
    advanced: {
      // Cloudflare gives the visitor's address in this header.
      ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] },
    },
    user: {
      additionalFields: {
        // Set by the migrations; `input: false` keeps people from changing it through the API.
        username: { type: 'string', required: false, input: false },
      },
    },
    plugins: [
      passkey({
        rpName: SITE_NAME,
        // A host that isn't the site's own gets no origin, which the plugin refuses (fails closed).
        rpID: relyingParty?.rpID ?? 'invalid',
        origin: relyingParty ? relyingParty.origin : [],
        registration: {
          // The join page registers a passkey before anyone is signed in. A signed-in visitor
          // adds one to their own account instead: the plugin uses the session when there is one.
          requireSession: false,
          resolveUser: async ({ context }) => {
            const claim = decodeInviteClaim(context);
            if (!claim || !await inviteClaimIsValid(claim, ENV.INVITE_LINK_SECRET)) {
              throw new APIError('FORBIDDEN', { message: 'This invite link isn\'t valid.', code: 'INVALID_INVITE' });
            }
            const [member] = await db.select({ id: user.id, name: user.name, username: user.username })
              .from(user).where(eq(user.username, claim.username)).limit(1);
            if (!member?.username) {
              throw new APIError('NOT_FOUND', { message: 'There\'s no one with that username.', code: 'UNKNOWN_USERNAME' });
            }
            // `name` is what the device shows when choosing a passkey.
            return { id: member.id, name: member.username, displayName: member.name };
          },
        },
      }),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;

/** A signed-in visitor's session and user, as `getSession.ts` returns them. */
export type Session = Auth['$Infer']['Session'];
