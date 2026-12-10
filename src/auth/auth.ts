/**
 * User accounts, with Better Auth (https://better-auth.com): people sign in with a magic link sent
 * to their email address, and the first sign-in makes their account. Server code only. Browser
 * code uses `authClient.ts`, and pages read the visitor's session with `getSession.ts`.
 *
 * Better Auth's routes are served at /api/auth/* (src/pages/api/auth/[...all].ts). Its data
 * lives in D1 (src/db/), so a Worker builds one instance per request with that request's binding.
 */
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { magicLink } from 'better-auth/plugins';
import type { D1Database } from '@cloudflare/workers-types';
import { ENV } from 'varlock/env';
import { getDb } from '../db/db';
import { schema } from '../db/schema';
import { SITE_NAME, WORKERS_DEV_HOST } from '../site';
import { isLocalDev } from '@utils/env';
import authAllowedHosts from '@utils/authAllowedHosts';
import magicLinkEmail from '@utils/magicLinkEmail';
import { sendEmail } from '@utils/sendEmail';

/** The route that emails a magic link, which is rate limited. */
const MAGIC_LINK_PATH = '/sign-in/magic-link';

/** How long a magic link works. */
const MAGIC_LINK_MINUTES = 10;

export function createAuth(d1: D1Database) {
  if (!ENV.BETTER_AUTH_SECRET) {
    throw new Error('BETTER_AUTH_SECRET is not set (see AGENTS.md\'s "User Accounts" section).');
  }

  return betterAuth({
    appName: SITE_NAME,
    secret: ENV.BETTER_AUTH_SECRET,
    // Links are built from the address each request came to, as long as it's one of the site's
    // own, so a magic link asked for on a pull request's preview opens that preview.
    baseURL: {
      allowedHosts: authAllowedHosts({
        siteUrl: import.meta.env.SITE,
        workersDevHost: WORKERS_DEV_HOST,
        includeLocal: isLocalDev,
      }),
    },
    basePath: '/api/auth',
    database: drizzleAdapter(getDb(d1), { provider: 'sqlite', schema }),
    // Anyone can ask for a magic link to any address, so limit how often each IP address can, to
    // protect inboxes and the sending domain's reputation. The counters live in D1, since Worker
    // isolates don't share memory. The dev server doesn't limit, so sign-in can be tested freely.
    rateLimit: {
      enabled: !isLocalDev,
      storage: 'database',
      customRules: {
        [MAGIC_LINK_PATH]: { window: 10 * 60, max: 5 },
        // Pages check the session on every request: don't spend a D1 write on each.
        '/get-session': false,
      },
    },
    advanced: {
      // Cloudflare gives the visitor's address in this header.
      ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] },
    },
    user: {
      // Settings on the account page (src/pages/account/index.astro).
      deleteUser: { enabled: true },
    },
    plugins: [
      magicLink({
        expiresIn: MAGIC_LINK_MINUTES * 60,
        sendMagicLink: async ({ email, url }) => {
          if (!ENV.AUTH_EMAIL_FROM && !isLocalDev) {
            throw new Error('AUTH_EMAIL_FROM is not set (see AGENTS.md\'s "User Accounts" section).');
          }
          const result = await sendEmail(ENV.RESEND_API_KEY, {
            from: ENV.AUTH_EMAIL_FROM ?? `${SITE_NAME} <accounts@example.com>`,
            to: email,
            ...magicLinkEmail({ siteName: SITE_NAME, url, expiresInMinutes: MAGIC_LINK_MINUTES }),
          });
          if (!result.ok) {
            console.error('Could not send a magic link:', result.error);
            throw new Error('Could not send the sign-in email');
          }
        },
      }),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;

/** A signed-in visitor's session and user, as `getSession.ts` returns them. */
export type Session = Auth['$Infer']['Session'];
