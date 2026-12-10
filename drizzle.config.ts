import { defineConfig } from 'drizzle-kit';

// `pnpm db:generate` writes a SQL migration in `migrations/` for each change to the tables in
// src/db/schema.ts, and wrangler applies them to D1 (the `db:migrate:*` scripts).
export default defineConfig({
  dialect: 'sqlite',
  schema: './src/db/schema.ts',
  out: './migrations',
});
