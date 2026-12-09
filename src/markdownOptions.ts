import satteriEmDashes from './utils/satteriEmDashes';

/**
 * Sätteri's Markdown options, shared by `astro.config.mjs` and the tests, so the tests render
 * Markdown exactly as the site does. Add plugins here (`mdastPlugins`, `hastPlugins`).
 */
export const markdownOptions = {
  features: {
    // Tables, strikethrough, task lists, autolinks and footnotes.
    gfm: true,
    // Curly quotes and … for ...; dashes are left to satteriEmDashes.
    smartPunctuation: { quotes: true, ellipses: true, dashes: false },
  },
  mdastPlugins: [satteriEmDashes()],
};
