// @ts-check
import cloudflare from "@astrojs/cloudflare";
import { existsSync } from 'node:fs';
import { defineConfig } from 'astro/config';
import varlock from '@varlock/astro-integration';
import { FontaineTransform } from 'fontaine';
import { satteri } from '@astrojs/markdown-satteri';
import { markdownOptions } from './src/markdownOptions.ts';
import rawFonts from './lib/plugins/vite/rawFonts.js';
import serviceWorker from './src/integrations/service-worker.ts';
import devHostname from './src/integrations/devHostname.ts';

// Build-only secrets the recipes loader reads from process.env: the Google Drive credentials
// (src/content.config.ts) and ANTHROPIC_API_KEY ("Recipe at a glance", src/utils/recipeGlance/).
// Locally they live in .env.build.local, not .env.local, so Varlock never loads them: it would
// upload them to the Worker on a deploy. Values already in the environment (CI's) win.
if (existsSync('.env.build.local')) process.loadEnvFile('.env.build.local');

// https://astro.build/config
export default defineConfig({
  site: 'https://familyrecipes.tylermercer.net',
  // The site doesn't use Astro.session. Without this, the adapter adds a SESSION KV binding to the
  // built wrangler config, which Workers Previews (PR deploys) don't have, so they fail to deploy.
  session: false,
  adapter: cloudflare(),
  integrations: [
    // Loads and checks the variables declared in .env.schema, and gives code typed access to them
    // with `import { ENV } from 'varlock/env'`. On Cloudflare, the built Worker gets them from
    // deploys made with `varlock-wrangler` (see the workflows).
    varlock(),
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
