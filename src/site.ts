/** The site's name, as shown in page titles and link previews. */
export const SITE_NAME = 'Family Recipes';

/** The description pages use when they don't give their own, for link previews. */
export const SITE_DESCRIPTION = 'Recipes from across the Mercer family, ready to cook from.';

/**
 * The Worker's workers.dev address: `<worker name>.<account subdomain>.workers.dev`. Pull requests'
 * previews are served beside it, at `<preview>-<worker name>.<account subdomain>.workers.dev`.
 * Sign-in emails link only to the site's own addresses (src/utils/authAllowedHosts.ts), and these
 * are among them. Production is served on the custom domain (`site` in astro.config.mjs) with
 * workers.dev off, but the previews still use this host.
 */
export const WORKERS_DEV_HOST = 'mercer-fam-recipes.tmercer.workers.dev';
