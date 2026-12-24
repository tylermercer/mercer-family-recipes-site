/*
 * Each feature flag's rollout level. Kept apart from `featureFlags.ts`, which reads the Astro
 * environment, so scripts that run outside Astro can read the levels too.
 *
 * - `off`: disabled everywhere.
 * - `staging`: enabled on the dev server, in agent builds and on PR deploys; disabled in production.
 * - `production`: enabled everywhere. Once a flag has been here a while, remove it and its checks.
 *
 * Add flags like this:  'new-search': 'staging',
 */
export type FeatureLevel = 'off' | 'staging' | 'production';

export const FLAGS = {
  // Sign-in and account pages (src/auth/, src/pages/account/). Raise it only after the steps in
  // AGENTS.md's "User Accounts" section: the site needs a D1 database and secrets first.
  'user-accounts': 'staging',
  // Tabular "Recipe at a glance" views (design-docs/2026-12-10-recipe-glance-tables.md).
  'recipe-glance': 'staging',
} as const satisfies Record<string, FeatureLevel>;

export type FeatureFlag = keyof typeof FLAGS;
