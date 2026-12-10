import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    // Agent worktrees are full checkouts of other branches; their tests aren't this checkout's.
    exclude: [...configDefaults.exclude, '.claude/worktrees/**'],
    server: {
      deps: {
        external: ['googleapis', 'word-extractor', 'mammoth', 'turndown'],
      },
    },
  },
  resolve: {
    alias: {
      '@styles': new URL('./src/styles', import.meta.url).pathname,
      '@components': new URL('./src/components', import.meta.url).pathname,
      '@assets': new URL('./src/assets', import.meta.url).pathname,
      '@layouts': new URL('./src/layouts', import.meta.url).pathname,
      '@utils': new URL('./src/utils', import.meta.url).pathname,
      // Varlock's `ENV` is filled in by its Astro integration, which tests don't run; this stands
      // in for it, so tests don't depend on anyone's .env files.
      'varlock/env': new URL('./tests/mocks/varlock-env.ts', import.meta.url).pathname,
    },
  },
});
