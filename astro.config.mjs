// @ts-check
import cloudflare from "@astrojs/cloudflare";
import { defineConfig } from 'astro/config';
import { FontaineTransform } from 'fontaine';
import { unified } from '@astrojs/markdown-remark';
import remarkEmdash from './lib/plugins/remark/emdash.js';
import rawFonts from './lib/plugins/vite/rawFonts.js';
import serviceWorker from './src/integrations/service-worker.ts';

// https://astro.build/config
export default defineConfig({
  site: 'https://familyrecipes.tylermercer.net',
  // The site doesn't use Astro.session. Without this, the adapter adds a SESSION KV binding to the
  // built wrangler config, which Workers Previews (PR deploys) don't have, so they fail to deploy.
  session: false,
  adapter: cloudflare(),
  integrations: [
    serviceWorker({ src: './src/service-worker.ts' }),
  ],
  markdown: {
    processor: unified(),
    remarkPlugins: [remarkEmdash],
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
