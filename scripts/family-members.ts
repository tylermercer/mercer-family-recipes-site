/**
 * Adds, lists and renames the family's accounts, straight in a D1 database. They aren't in the
 * repo, which is public, so each database (local, preview, production) gets them this way.
 *
 *   pnpm family-members list --db <local|preview|prod>
 *   pnpm family-members add <username> "<Display Name>" --db <local|preview|prod>
 *   pnpm family-members rename <username> "<Display Name>" --db <local|preview|prod>
 *
 * The username goes in the person's invite link (`pnpm invite-links`) and never changes; the
 * display name is what the site shows, which people can change on their account page too.
 * `--db preview` uses wrangler.preview-db.jsonc, `prod` the production database, `local` the dev
 * server's (which needs a database bound in wrangler.jsonc: see AGENTS.md's "User Accounts").
 */
import { execFileSync } from 'node:child_process';
import { addMemberSql, checkName, checkUsername, LIST_MEMBERS_SQL, renameMemberSql } from './familyMembersSql';

const DB_ARGS: Record<string, string[]> = {
  local: ['--local'],
  preview: ['--remote', '--config', 'wrangler.preview-db.jsonc'],
  prod: ['--remote'],
};

function fail(message: string): never {
  console.error(`${message}

Usage:
  pnpm family-members list --db <local|preview|prod>
  pnpm family-members add <username> "<Display Name>" --db <local|preview|prod>
  pnpm family-members rename <username> "<Display Name>" --db <local|preview|prod>`);
  process.exit(1);
}

function d1(dbArgs: string[], sql: string): { results: Record<string, unknown>[] } {
  const output = execFileSync('pnpm', ['exec', 'wrangler', 'd1', 'execute', 'DB', ...dbArgs, '--json', '--command', sql], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const [result] = JSON.parse(output) as [{ results: Record<string, unknown>[] }];
  return result;
}

const args = process.argv.slice(2);
const dbIndex = args.indexOf('--db');
const db = dbIndex >= 0 ? args[dbIndex + 1] : undefined;
const dbArgs = db ? DB_ARGS[db] : undefined;
if (!dbArgs) fail('Give --db local, preview or prod.');
const [command, ...rest] = args.filter((_, i) => i !== dbIndex && i !== dbIndex + 1);

if (command === 'list') {
  const { results } = d1(dbArgs, LIST_MEMBERS_SQL);
  if (results.length === 0) console.log('No family accounts yet.');
  for (const row of results) {
    console.log(`${String(row.name)} (${String(row.username)}): ${String(row.passkeys)} passkey(s)`);
  }
} else if (command === 'add' || command === 'rename') {
  if (rest.length !== 2) fail(`"${command}" takes a username and a display name.`);
  const username = checkUsername(rest[0]!);
  if ('error' in username) fail(username.error);
  const name = checkName(rest[1]!);
  if ('error' in name) fail(name.error);
  if (command === 'add') {
    d1(dbArgs, addMemberSql(username.username, name.name));
    console.log(`Added ${name.name} (${username.username}) to the ${db} database.`);
  } else {
    d1(dbArgs, renameMemberSql(username.username, name.name));
    console.log(`Renamed ${username.username} to ${name.name} in the ${db} database, if they're there.`);
  }
} else {
  fail(command ? `Unknown command "${command}".` : 'Give a command.');
}
