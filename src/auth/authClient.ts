/**
 * Better Auth's client, for browser code: it calls the routes at /api/auth/* on the page's own
 * origin. Import it in a page's `<script>`, never in server code, which uses `auth.ts`.
 */
import { createAuthClient } from 'better-auth/client';
import { passkeyClient } from '@better-auth/passkey/client';

export const authClient = createAuthClient({
  basePath: '/api/auth',
  plugins: [passkeyClient()],
});

/**
 * An auth error's code, such as a passkey plugin's `ERROR_CEREMONY_ABORTED` or the join page's
 * `UNKNOWN_USERNAME` (src/auth/auth.ts). The server sends one with each error, but the client's
 * types leave it off some of them.
 */
export function authErrorCode(error: object): string | undefined {
  return 'code' in error && typeof error.code === 'string' ? error.code : undefined;
}

/**
 * Whether a passkey error came from the browser rather than the server: the person cancelled, or
 * the device had no passkey for the site. The browser doesn't say which, on purpose.
 */
export function isPasskeyCancelled(code: string | undefined): boolean {
  return code === 'AUTH_CANCELLED' || Boolean(code?.startsWith('ERROR_'));
}
