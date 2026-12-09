// @ts-check
import cloudflare from "@astrojs/cloudflare";
import { defineConfig, envField } from 'astro/config';
import { FontaineTransform } from 'fontaine';
import { satteri } from '@astrojs/markdown-satteri';
import { markdownOptions } from './src/markdownOptions.ts';
import rawFonts from './lib/plugins/vite/rawFonts.js';
import serviceWorker from './src/integrations/service-worker.ts';
import devHostname from './src/integrations/devHostname.ts';

// https://astro.build/config
export default defineConfig({
  site: 'https://familyrecipes.tylermercer.net',
  env: {
    schema: {
      // The commit being built, logged in the browser console. Set by CI.
      PUBLIC_COMMIT_HASH: envField.string({ context: "client", access: "public", optional: true }),
      // Set by CI when building a pull request's preview deploy (see src/utils/env.ts).
      IS_PR_DEPLOY: envField.boolean({ context: "client", access: "public", default: false }),
      // Set when a coding agent builds the site to check its work.
      CLAUDE_ENV: envField.boolean({ context: "client", access: "public", default: false }),
    },
  },
  // The site doesn't use Astro.session. Without this, the adapter adds a SESSION KV binding to the
  // built wrangler config, which Workers Previews (PR deploys) don't have, so they fail to deploy.
  session: false,
  adapter: cloudflare(),
  integrations: [
    // Prints the dev server's address as familyrecipes.localhost, so this site's cookies and
    // storage don't mix with other projects'.
    devHostname('familyrecipes'),
    serviceWorker({ src: './src/service-worker.ts' }),
  ],
  markdown: {
    // Sätteri, a fast Markdown processor written in Rust. Its options (and any plugins) are in
    // src/markdownOptions.ts.
    processor: satteri(markdownOptions),
  },
  vite: {
    plugins: [
      rawFonts(['.woff']),
      // Adds size-adjusted local fallback faces ("Figtree Variable fallback") for the web fonts,
      // so text doesn't shift when they load. Fontaine can't rewrite font stacks kept in custom
      // properties, so the stacks in src/styles/theme.scss name the fallbacks themselves. It
      // picks sans-serif fallbacks unless told otherwise: list them under `fallbacks` for a serif,
      // e.g. { 'EB Garamond Variable': ['Times New Roman', 'Georgia'] }.
      //
      // It generates a set of fallbacks per @font-face, and the set for a Fontsource font's
      // latin-ext subset is sized wrongly (about 140%) because that file lacks the basic Latin
      // letters it measures. Fontsource declares the latin subset last, and of identical faces the
      // last wins, so the correct set is the one used. Check this when adding a font: in the
      // browser, the same text in "<family>" and "<family> fallback" should be about as wide.
      FontaineTransform.vite({ fallbacks: {} }),
    ],
    ssr: {
      external: [
        'astro/container',
        'crypto',
        'fs',
        'path',
        'sharp',
        'esbuild',
      ].flatMap(id => [id, `node:${id}`]),
    },
  },
});
