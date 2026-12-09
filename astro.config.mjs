// @ts-check
import cloudflare from "@astrojs/cloudflare";
import { defineConfig } from 'astro/config';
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
    plugins: [rawFonts(['.woff'])],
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
