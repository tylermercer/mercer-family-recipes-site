/**
 * The SQL `pnpm family-members` (scripts/family-members.ts) runs against D1. wrangler's
 * `d1 execute --command` takes no parameters, so values are checked and quoted here.
 */
import { normalizeUsername } from '../src/utils/familyInvite';

/** Lowercase letters, digits, `_`, `-` and `.`, starting with a letter or digit, up to 39. */
const USERNAME = /^[a-z0-9][a-z0-9_.-]{0,38}$/;

/** A username as stored, or an error message if it can't be one. */
export function checkUsername(input: string): { username: string } | { error: string } {
  const username = normalizeUsername(input);
  return USERNAME.test(username)
    ? { username }
    : { error: `"${input}" isn't a username: use lowercase letters, digits, "_", "-" or ".", up to 39.` };
}

/** A display name, or an error message if it's empty or too long. */
export function checkName(input: string): { name: string } | { error: string } {
  const name = input.trim();
  return name && name.length <= 100 ? { name } : { error: 'Give a display name of 1 to 100 characters.' };
}

/** A string as an SQL literal. */
export function sqlString(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

/**
 * Adds an account. Better Auth requires an email address, so it gets a placeholder on the
 * reserved `.invalid` domain, which never receives mail.
 */
export function addMemberSql(username: string, name: string): string {
  return 'INSERT INTO `user` (`id`, `name`, `username`, `email`, `email_verified`, `created_at`, `updated_at`) VALUES ('
    + [`family-${username}`, name, username, `${username}@family.invalid`].map(sqlString).join(', ')
    + ', 0, unixepoch(), unixepoch());';
}

/** Changes an account's display name. */
export function renameMemberSql(username: string, name: string): string {
  return `UPDATE \`user\` SET \`name\` = ${sqlString(name)}, \`updated_at\` = unixepoch() WHERE \`username\` = ${sqlString(username)};`;
}

/** Lists the accounts, with how many passkeys each has. */
export const LIST_MEMBERS_SQL = 'SELECT u.username, u.name, COUNT(p.id) AS passkeys FROM `user` u '
  + 'LEFT JOIN `passkey` p ON p.user_id = u.id WHERE u.username IS NOT NULL GROUP BY u.id ORDER BY u.name;';
