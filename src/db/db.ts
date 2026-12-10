/**
 * The site's D1 database, for server code only: it reads the binding from `cloudflare:workers`,
 * which prerendered pages (built in Node) don't have.
 */
import { env } from 'cloudflare:workers';
import type { D1Database } from '@cloudflare/workers-types';
import { drizzle } from 'drizzle-orm/d1';
import { schema } from './schema';

/**
 * The D1 database bound as `DB` in wrangler.jsonc, or undefined while there's no such binding. The
 * template ships without one, since only sites that use accounts need a database (see AGENTS.md's
 * "User Accounts" section). The Workers runtime types aren't loaded (`wrangler types
 * --include-runtime=false`), so the binding is typed with `@cloudflare/workers-types`.
 */
export function getD1(): D1Database | undefined {
  const bindings: Env & { DB?: D1Database } = env;
  return bindings.DB;
}

/** Drizzle over the D1 database, with the tables in `schema.ts`. */
export function getDb(d1: D1Database) {
  return drizzle(d1, { schema });
}

export type Db = ReturnType<typeof getDb>;
