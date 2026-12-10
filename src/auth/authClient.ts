/**
 * Better Auth's client, for browser code: it calls the routes at /api/auth/* on the page's own
 * origin. Import it in a page's `<script>`, never in server code, which uses `auth.ts`.
 */
import { createAuthClient } from 'better-auth/client';
import { magicLinkClient } from 'better-auth/client/plugins';

export const authClient = createAuthClient({
  basePath: '/api/auth',
  plugins: [magicLinkClient()],
});
