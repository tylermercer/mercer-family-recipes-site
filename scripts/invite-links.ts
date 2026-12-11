/**
 * Prints each family member's invite link, to send them one by one (each works only for its own
 * person: src/utils/familyInvite.ts).
 *
 *   INVITE_LINK_SECRET=<secret> pnpm invite-links <site-url> --db <local|preview|prod>
 *
 * <site-url> is where the links point: the production domain, or a PR preview's address (a passkey
 * belongs to the host it's made on). --db is the database to read the usernames from: `preview`
 * for previews (wrangler.preview-db.jsonc), `prod` for production, `local` for the dev server.
 * INVITE_LINK_SECRET must be the value that site's Worker has, which CI sets from the repo secret
 * of that name. The output is as sensitive as the secret's, so don't paste it anywhere shared.
 */
import { execFileSync } from 'node:child_process';
import { familyInviteUrl } from '../src/utils/familyInvite';

const DB_ARGS: Record<string, string[]> = {
  local: ['--local'],
  preview: ['--remote', '--config', 'wrangler.preview-db.jsonc'],
  prod: ['--remote'],
};

function usage(message: string): never {
  console.error(`${message}\nUsage: INVITE_LINK_SECRET=<secret> pnpm invite-links <site-url> --db <local|preview|prod>`);
  process.exit(1);
}

const args = process.argv.slice(2);
const dbIndex = args.indexOf('--db');
const db = dbIndex >= 0 ? args[dbIndex + 1] : undefined;
const siteUrl = args.find((arg, i) => !arg.startsWith('--') && i !== dbIndex + 1);
if (!siteUrl) usage('Give the site\'s address.');
if (!db || !DB_ARGS[db]) usage('Give --db local, preview or prod.');
const secret = process.env.INVITE_LINK_SECRET;
if (!secret) usage('Set INVITE_LINK_SECRET.');
const origin = new URL(siteUrl).origin;

const output = execFileSync('pnpm', [
  'exec', 'wrangler', 'd1', 'execute', 'DB', ...DB_ARGS[db]!, '--json',
  '--command', 'SELECT username, name FROM user WHERE username IS NOT NULL ORDER BY name',
], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
const [result] = JSON.parse(output) as [{ results: { username: string; name: string }[] }];

for (const { username, name } of result.results) {
  console.log(`${name} (@${username})\n  ${await familyInviteUrl(origin, secret, username)}\n`);
}
