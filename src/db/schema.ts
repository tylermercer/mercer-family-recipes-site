/**
 * The D1 database's tables, for Drizzle. `pnpm db:generate` writes a migration in `migrations/`
 * from changes to this file, and wrangler applies them (see AGENTS.md's "User Accounts" section).
 *
 * The tables below are Better Auth's (src/auth/auth.ts), with the columns it expects. Add the
 * site's own tables after them, and to `schema` at the end.
 */
import { sqliteTable, text, integer, index } from 'drizzle-orm/sqlite-core';

/**
 * The family's accounts. `pnpm family-members` adds them to each database (they aren't in the
 * repo), never signing up: each person adds a passkey through their invite link
 * (src/pages/account/join.astro).
 * `email` is required by Better Auth, so they get placeholder addresses on the reserved `.invalid`
 * domain, which never receive mail.
 */
export const user = sqliteTable('user', {
  id: text('id').primaryKey(),
  /** The display name, which people can change on the account page. */
  name: text('name').notNull(),
  /** In the person's invite link (src/utils/familyInvite.ts). Lowercase; never changes. */
  username: text('username').unique(),
  email: text('email').notNull().unique(),
  emailVerified: integer('email_verified', { mode: 'boolean' }).notNull().default(false),
  image: text('image'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
});

export const session = sqliteTable('session', {
  id: text('id').primaryKey(),
  expiresAt: integer('expires_at', { mode: 'timestamp' }).notNull(),
  token: text('token').notNull().unique(),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
}, (t) => [index('session_user_id_idx').on(t.userId)]);

/** How each user signs in. Passkeys don't use it, but social sign-in and passwords would. */
export const account = sqliteTable('account', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: integer('access_token_expires_at', { mode: 'timestamp' }),
  refreshTokenExpiresAt: integer('refresh_token_expires_at', { mode: 'timestamp' }),
  scope: text('scope'),
  password: text('password'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
}, (t) => [index('account_user_id_idx').on(t.userId)]);

/** Short-lived values, such as passkey challenges, until they're used or expire. */
export const verification = sqliteTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: integer('expires_at', { mode: 'timestamp' }).notNull(),
  createdAt: integer('created_at', { mode: 'timestamp' }),
  updatedAt: integer('updated_at', { mode: 'timestamp' }),
}, (t) => [index('verification_identifier_idx').on(t.identifier)]);

/** Each user's passkeys (the @better-auth/passkey plugin): a user can have several, one per device. */
export const passkey = sqliteTable('passkey', {
  id: text('id').primaryKey(),
  name: text('name'),
  publicKey: text('public_key').notNull(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  credentialID: text('credential_id').notNull(),
  counter: integer('counter').notNull(),
  deviceType: text('device_type').notNull(),
  backedUp: integer('backed_up', { mode: 'boolean' }).notNull(),
  transports: text('transports'),
  createdAt: integer('created_at', { mode: 'timestamp' }),
  aaguid: text('aaguid'),
}, (t) => [
  index('passkey_user_id_idx').on(t.userId),
  index('passkey_credential_id_idx').on(t.credentialID),
]);

/**
 * Better Auth's rate-limit counters (`rateLimit.storage: 'database'`). They live in D1 because
 * Worker isolates don't share memory.
 */
export const rateLimit = sqliteTable('rate_limit', {
  id: text('id').primaryKey(),
  key: text('key').notNull().unique(),
  count: integer('count').notNull(),
  lastRequest: integer('last_request').notNull(),
});

export const schema = {
  user,
  session,
  account,
  verification,
  passkey,
  rateLimit,
};
