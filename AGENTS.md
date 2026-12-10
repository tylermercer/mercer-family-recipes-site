# Agent Instructions

## Codebase Overview & Directories

- **`src/`**: the Astro site: `components/`, `layouts/`, `pages/`, `styles/`, `utils/`, `loaders/` (the Google Drive content loader and the Markdown clean-up it does), `auth/` (user accounts, with Better Auth), `db/` (the D1 database's tables, for Drizzle), and `integrations/` (Astro integrations used by `astro.config.mjs`). `src/content.config.ts` defines the recipes collection, `src/site.ts` holds the site's name, description and workers.dev host, and `src/service-worker.ts` is the offline service worker.
- **`migrations/`**: the D1 database's SQL migrations, written by `pnpm db:generate` (drizzle-kit) from `src/db/schema.ts` and applied by wrangler.
- **`lib/`**: **git submodule** of utilities shared with other sites (file system caches, Vite and Sass plugins, small helpers).
- **`scripts/`**: development and CI scripts, such as `worktree.sh`, `prune-assets-cache.ts` and `set-pr-demo-path.sh`.
- **`tests/`**: the mocks Vitest uses for modules that only exist in a build (`varlock/env`). Unit tests sit next to the code they test, as `*.test.ts`.
- **`design-docs/`**: designs and plans for features, written before building them.
- **`DESIGN.md`**: the site's visual design: its look, colors, type and components. Read it before changing how the site looks, and update it when the design changes.

## TypeScript and Code Conventions

- **Use `undefined` instead of `null`** in new code, for optional or missing values, in types, interfaces, schemas and helper functions. Existing uses of `null` can stay until that code is next changed.
- **No `any`** in new code: explicit `any` and `as any` are disallowed. Use specific types, type-safe parsing, or `unknown` with narrowing. Existing uses can stay until that code is next changed.

## Git

- **Never create merge commits.** To bring a branch up to date with `main`, rebase it onto `main` (`git rebase origin/main`) and push with `git push --force-with-lease`. Don't use `git merge` or `git pull` without `--rebase` or `--ff-only`.

## Design System

`DESIGN.md` is the site's style guide: color tokens (light and dark), typography, spacing, and component rules. Follow it for any UI change. Use the `--color-*` tokens rather than raw colors, keep corners square, add no shadows, and only add borders where the guide allows them. Any new color pairing must meet the contrast targets listed there.

## Styles and Fonts

- **CSS layers**: styles live in `src/styles/` in the cascade layers declared in `_layers.scss` (`theme`, `base`, `layouts`, `utilities`). Layout classes start with `l-` and utility classes with `u-`; reuse them before writing new CSS.
- **Avoid `!important`** in new rules: override a rule with one that comes later in the source order (or in a later layer) and has at least the same specificity. Existing ones can stay until that code is next changed.
- **Organization**: follow [How I organize my CSS](https://tylermercer.net/posts/software/how-i-organize-my-css/), which this setup is based on.
- **Fonts**: web fonts are imported with Fontsource in `src/layouts/Base.astro`, and Fontaine (`astro.config.mjs`) generates a size-matched `"<family> fallback"` face for each, so text doesn't shift as fonts load. A font stack kept in a custom property must name the fallback right after the font, e.g. `'Figtree Variable', 'Figtree Variable fallback', system-ui, sans-serif`. For a serif or monospace font, list local fallbacks for it under Fontaine's `fallbacks` option.

## tsconfig.json Import Aliases

The `tsconfig.json` file defines import aliases for cleaner and more maintainable import paths. When working with imports, prefer using these aliases:

- `@styles/*`: maps to `src/styles/*`
- `@components/*`: maps to `src/components/*`
- `@assets/*`: maps to `src/assets/*`
- `@layouts/*`: maps to `src/layouts/*`
- `@utils/*`: maps to `src/utils/*`

## Astro Configuration (astro.config.mjs)

The `astro.config.mjs` file contains the Astro project configuration. Key things to note:

- **Output Mode**: The site is configured for static output (`output: "static"`), but the project may have SSR routes, which will be designated by `export const prerender = false;` in the route Astro file.
- **Adapter**: It uses the `@astrojs/cloudflare` adapter for deployment.
- **Markdown**: Markdown, including the recipes from Google Drive, is processed by [Sätteri](https://github.com/bruits/satteri) (`@astrojs/markdown-satteri`), not remark. Its options and plugins are in `src/markdownOptions.ts`, which `src/markdownOptions.test.ts` renders sample Markdown with. Smart punctuation curls quotes, and `satteriEmDashes` (`src/utils/`) turns both `--` and `---` into an em dash, since recipes typed in Google Docs use `--` for one. Sätteri plugins are written with `defineMdastPlugin`/`defineHastPlugin` from `satteri`, not as remark or rehype plugins.
- **Vite Configuration**: Includes settings for raw font loading (used for OG images), and SSR external dependencies (to allow OG image generation at build time)

## Environment Variables

[Varlock](https://varlock.dev) manages the site's environment variables; its agent skill is in `.agents/skills/varlock`. `.env.schema` declares every one of them, with its type, whether it's required and whether it's a secret, and is the only place to declare one: Astro's `env.schema` isn't used, and `pnpm types` (`varlock-wrangler types`) generates the Worker's `Env` type from it. Values come from, in rising precedence, `.env.schema`'s defaults, the git-ignored `.env` and `.env.local`, and the process environment (where CI sets them). Varlock turns every key in `.env` and `.env.local` into a variable, a secret unless `.env.schema` declares it `@public`, so each key there should be declared; keep tool credentials such as `CLOUDFLARE_API_TOKEN` out of them. Mode files such as `.env.production` aren't loaded. There's no `.dev.vars`: Varlock gives the dev server its values, and a `.dev.vars` file would clash with it.

- **Reading them:** `import { ENV } from 'varlock/env'` gives typed values (booleans are booleans), on the server and, for `@public` items, in client code. Varlock writes their types to `env.d.ts` (git-ignored) whenever it loads the schema.
- **Adding one:** declare it in `.env.schema` with a comment saying what it's for. Items are secrets unless marked `@public`; mark each secret `@sensitive` too, and `@required` if the site can't run without it. A secret that a pull request's checks need must also be set in CI (in the workflows' `env`, from a GitHub secret), or left optional. Add a value for the test mock in `tests/mocks/varlock-env.ts` if code that tests import reads it. Server code reads it through `ENV` too, not `env` from `cloudflare:workers`: in `astro dev`, only `ENV` gets the values. Give a secret a real value in `.env.local`, or a long random string if the site doesn't need a working one locally, not a placeholder such as `foo`: Varlock fails the build when a secret's value appears in a page. In a workflow, don't set an item that has a default or a type (`@type=boolean`, `@type=url`) from a secret or variable that may be unset: GitHub passes an empty string, which overrides the default and fails validation.
- **The Google Drive credentials are the exception**, and must never reach the Worker: `GOOGLE_DRIVE_FOLDER_ID`, `GOOGLE_SERVICE_ACCOUNT_EMAIL` and `GOOGLE_PRIVATE_KEY`, which only the build uses to load the recipes. They aren't declared in `.env.schema`, and they're never in `.env` or `.env.local`, since Varlock would upload them on deploy. Locally they live in `.env.build.local`, which `astro.config.mjs` loads into `process.env` for `astro dev` and `astro build` and Varlock doesn't load. In CI they're set only on the "Build site" step, never on the job or a deploy step. `src/content.config.ts` reads them from `process.env`. Treat any other build-only secret the same way.
- **Cloudflare credentials:** `CLOUDFLARE_ACCOUNT_ID` is declared, since wrangler reads it on deploy. `CLOUDFLARE_API_TOKEN` isn't, and must never be in `.env` or `.env.local`: Varlock would upload it to the Worker. It lives only in CI's secrets; locally, `wrangler login` replaces it.
- **Serving the build locally:** after `pnpm build`, run `pnpm exec varlock-wrangler dev`, not `wrangler dev`, which doesn't give the Worker its variables.
- **On deploy**, `varlock-wrangler` uploads every variable that has a value to the Worker, the public ones as vars and the secrets as secrets, along with `__VARLOCK_ENV`, which `ENV` reads. Secrets set in the Cloudflare dashboard or with `wrangler secret put` stay on the Worker, but `ENV` doesn't see them, so a secret the site reads must be in `.env.schema` and set in the deploy job's environment.

## Environments

`src/utils/env.ts` says where the code is running: `appMode` is `local` (`astro dev`), `claude` (a build with `CLAUDE_ENV=true`), `pr` (a pull request's preview deploy, built with `IS_PR_DEPLOY=true`) or `production`, and `isLocalDev`, `isClaudeEnv`, `isPrDeploy` and `isProduction` are shorthands. Use them rather than reading env vars directly. In `astro.config.mjs`, use `src/utils/buildEnv.ts` instead: `env.ts` reads `import.meta.env.DEV`, which isn't set while the config loads. Environment variables are declared in `.env.schema` (see Environment Variables).

## Feature Flags

Gate unfinished features with flags. Set each flag's level in `src/featureFlagLevels.ts` (`off`, `staging`: on everywhere except production, or `production`), and check it with `isFeatureEnabled('flag-name')` from `src/featureFlags.ts`. For a page that shouldn't exist in production yet, call `isFeatureEnabled` in the route's `getStaticPaths()` and return `[]` when it's off. When a flag has been at `production` for a while, remove it and its checks.

## CI and Deploys

`.github/workflows/prod.yml` deploys each push to `main` to production, after `pnpm check` and `pnpm test` pass.

`.github/workflows/pr-deploy.yml` runs the same checks on each pull request, builds it with `IS_PR_DEPLOY=true`, deploys it as a Workers Preview named after the branch (`varlock-wrangler preview --name`), and comments the preview URL on the PR. Use `wrangler preview`, not `wrangler versions upload --preview-alias`, which a Worker-scoped API token can't run.

Both deploy with `varlock-wrangler`, never plain `wrangler deploy` or `wrangler preview`: it uploads the variables in `.env.schema` along with the Worker, and a server-rendered route's Worker fails without them. The variables CI sets are in each job's `env`, so the build and the deploy see the same values, except the Google Drive credentials, which are only on the build step.

Build caches (such as rendered OG images) go in `assets-cache/`, which CI saves between runs. The caches in `lib/cache` mark an entry as used whenever a build reads it, and after each build CI runs `pnpm prune-assets-cache`, which deletes entries no build has used in 30 days. Locally, run it only right after a full `pnpm build`. The site has no build caches yet: use `lib/cache` (`StringCache`, `BufferCache`) under `assets-cache/` when adding one, so pruning works.

## PR Deploy Demo Path

Before opening a pull request, run `pnpm set-pr-demo-path <path>` and commit the file it writes, so the PR's deploy comment links to the page that best shows the change. `<path>` must be a real page on the site that starts with `/`, such as `/` or `/posts/my-post/`. The file is named after the branch, so parallel PRs don't conflict over it.

## Working in Git Worktrees

A fresh worktree can't build without setup: it lacks the untracked `.env*` files (such as `.env.local` and `.env.build.local`), the `lib` submodule and `node_modules`. It also starts without `assets-cache/`, so its first build regenerates every cached asset.

- **New worktree:** `pnpm worktree new <path> <branch> [<base>]` adds the worktree, creating `<branch>` from `<base>` (default `origin/main`) unless it exists, and then sets it up.
- **Worktree made another way** (for example by an agent tool): run `pnpm worktree setup` inside it.

Setup symlinks the main checkout's untracked `.env*` and `.dev.vars*` files, checks out `lib`, runs `pnpm install --frozen-lockfile`, and copies the main checkout's `assets-cache/`. The cache is copied, not shared, so parallel builds never write the same file.

## PWA Icons (pwa-assets.config.ts)

`favicon.ico`, the web app manifest icons (`pwa-*.png`, `maskable-icon-512x512.png`) and `apple-touch-icon-180x180.png` in `public/` are generated from `public/app-icon.svg` by `@vite-pwa/assets-generator`. After changing the SVG, run `pnpm generate-pwa-assets` and commit the results. The browser-tab icon, `public/favicon.svg`, is drawn separately.

## Page Metadata

`src/layouts/Base.astro` writes each page's `<title>`, description, canonical link, and Open Graph and Twitter tags for link previews. Pass `title` (the page's own; `formatPageTitle` adds " · " and the site name, and the home page leaves it out), `description` (defaults to `SITE_DESCRIPTION` in `src/site.ts`), `ogType="article"` and `modified` for recipes, and up to two `details` pairs for Slack. Every page shares one preview image, `public/og-image.png`. The whole site is `noindex` (in `Base.astro` and `public/_headers`), so there's no per-page option. The service worker's `pageTitleFromDocumentTitle` undoes the title format: change both together.

## Utility Functions (src/utils)

The `src/utils` directory contains various helper and utility functions, with each function typically residing in its own TypeScript file.

For example, `src/utils/getBaseUrl.ts` provides a function to get the base URL of the site, differentiating between production and development environments.

When looking for or creating reusable utility logic, check this directory first.

## Pages and Routing (src/pages)

The `src/pages` directory is where Astro's file-based routing happens. Each `.astro`, `.md`, or `.mdx` file in this directory (or its subdirectories) becomes a page on the site.

- **Static Routes**: Files like `src/pages/index.astro` create routes corresponding to their path (e.g., `/`).
- **Dynamic Routes**: The project uses dynamic routes for content collections. For example, `src/pages/posts/[slug].astro` generates pages for individual blog posts. The `getStaticPaths` function in these files is responsible for determining which paths are generated at build time.
- **API Routes**: Files in `src/pages/api/` are used to create API endpoints. For example, `src/pages/api/submit-form.ts`.

## Verifying Work

Before finishing a change, run:

1. `pnpm check`: generates the Worker types (`pnpm types`) and type checks the project with `astro check`.
2. `pnpm test`: the unit tests.
3. `pnpm build`: then look at the built HTML in `dist/` for pages the change affects.

After changing `.env.schema`, also run `pnpm exec varlock load --agent`, which fails if a variable is missing or invalid.

## Testing Guidance (Vitest)

This project uses [Vitest](https://vitest.dev/) for unit testing utility functions and helper modules.

- **Running Tests**: Run unit tests once with `pnpm test` (`vitest run`) or in watch mode with `pnpm test:watch` (`vitest`).
- **File Naming & Co-location**: Co-locate unit test files alongside the module they test, using the `.test.ts` (or `.spec.ts`) extension (e.g. `src/utils/logCommitHash.test.ts`).
- **Import Aliases**: Vitest configuration (`vitest.config.ts`) resolves the same import aliases as `tsconfig.json` (`@utils/*`, `@components/*`, `@styles/*`, `@layouts/*`, `@assets/*`). Use path aliases in test files when referencing module code.
- **Best Practices**:
  - Always write unit tests when creating new utility functions or modifying existing ones in `src/utils/` or helper modules.
  - Mock browser APIs (like `window.location` or `localStorage`) cleanly using Vitest utilities (`vi.fn()`, `vi.spyOn()`) and reset mocks after tests.
  - Maintain thorough test coverage for edge cases, null/undefined inputs, and environment variable states.

## Known Gotchas

- **Astro sessions are off** (`session: false` in `astro.config.mjs`), because the Cloudflare adapter's `SESSION` KV binding stops Workers Previews from deploying. To use sessions, turn them back on and give previews their own KV namespace under `previews` in `wrangler.jsonc`.
- **Don't read env files**: `.env*`, `.dev.vars` and `.local/` (the Google service account's key) hold secrets, and `.claude/settings.json` denies reading them. The exception is `.env.schema`, which holds no values and is safe to read and edit: it lists every variable (see Environment Variables).
- **Check values with `pnpm exec varlock load --agent`**, which prints the resolved variables as JSON with secrets redacted. Don't run Varlock commands that print raw values (`varlock load --format env`, `shell`, `json` or `json-full` without `--agent`, `varlock reveal`, `varlock printenv`), and never put a secret's value in code, a commit or a chat. If a secret needs setting, ask the person to put it in `.env.local` (or `.env.build.local`, for the Google Drive credentials).
- **Sätteri tests need the `node` environment**: Sätteri's buffers don't work across jsdom's realm, so put `// @vitest-environment node` at the top of tests that call Sätteri.
- **Cloning Sätteri nodes**: Sätteri nodes hold references `structuredClone` can't copy; deep-clone them with `JSON.parse(JSON.stringify(node))`.
- **`pnpm dev` from an agent**: Astro starts the dev server in the background when it detects a coding agent, and gives up if it isn't ready in 30 seconds. This site's dev server loads every recipe from Google Drive first, which takes about a minute, so run `pnpm dev --ignore-lock` instead, which keeps the server in the foreground, as a background shell command.

## User Accounts

People can have accounts, through [Better Auth](https://better-auth.com): they sign in with a magic link emailed to them, and the first sign-in makes the account. It's off until the site turns it on (the `user-accounts` flag in `src/featureFlagLevels.ts`); while it's off, `/account/`, `/account/sign-in/` and `/api/auth/*` answer 404, and the navbar (`src/components/NavBar.astro`) has no Account link.

- **Code:** `src/auth/auth.ts` sets up Better Auth (`createAuth`, one per request, since a Worker's D1 binding comes with the request). `src/pages/api/auth/[...all].ts` serves its routes. Server-rendered pages and endpoints read the visitor with `getSession(Astro.request.headers)` from `src/auth/getSession.ts`, which returns `undefined` for a signed-out visitor; browser scripts use `authClient` from `src/auth/authClient.ts`. Prerendered pages are the same for everyone, so a page that depends on who's reading needs `export const prerender = false`, a `Cache-Control: private, no-store` header, and a path the service worker skips (`cacheStrategyFor` in `src/utils/serviceWorkerRouting.ts`, which skips `/api/` and `/account/`).
- **Routing:** Cloudflare answers a browser's navigation to a path with no built file with the 404 page, without running the Worker, so `run_worker_first` under `assets` in `wrangler.jsonc` lists the server-rendered paths (`/api/*`, `/account` and `/account/*`: a `/*` pattern doesn't match the path without its trailing slash). Add the path of any new server-rendered page there. The dev server doesn't show this; check a new page by opening it in a browser on a preview, or with `curl -H 'sec-fetch-mode: navigate'`.
- **Pages:** `src/pages/account/sign-in.astro` asks for an email address; `src/pages/account/index.astro` shows the account, with the name, signing out and deleting it. Both are server-rendered and, like the whole site, `noindex`.
- **Database:** Better Auth's tables are in `src/db/schema.ts`, for Drizzle, in a D1 database bound as `DB` (`getD1()` and `getDb()` in `src/db/db.ts`). Add the site's own tables there too. After changing the schema, run `pnpm db:generate` to write a migration in `migrations/`, `pnpm db:migrate:local` to apply it to the dev server's database, and commit it; apply it to the preview and production databases (`pnpm db:migrate:preview`, `pnpm db:migrate:prod`) before deploying code that needs it. Never edit a migration that has been applied anywhere: add another. A new worktree starts with an empty local database (`.wrangler/` isn't copied), so run `pnpm db:migrate:local` in it.
- **Email:** `src/utils/sendEmail.ts` sends through Resend. On the dev server it prints the email to the terminal instead (the output of `pnpm dev --ignore-lock`; `astro dev logs` if the server runs detached), so open the magic link from there.
- **Allowed hosts:** magic links point at the host the request came to, but only one of the site's own: `site` in `astro.config.mjs` (the custom domain), `WORKERS_DEV_HOST` in `src/site.ts` and the PR previews beside it (production's workers.dev address is off, but previews are served there), and, on the dev server, `localhost` and `familyrecipes.localhost` (`src/utils/authAllowedHosts.ts`). If the site moves to another domain, change `site`.
- **Rate limits:** each IP address can ask for 5 magic links in 10 minutes, counted in D1. The dev server doesn't limit.

### Turning accounts on

1. Create the databases, one for production and one for PR previews (Previews don't share production's bindings): `pnpm exec wrangler d1 create mercer-fam-recipes-db` and `pnpm exec wrangler d1 create mercer-fam-recipes-db-preview`.
2. In `wrangler.jsonc`, bind them as `DB`: `"d1_databases": [{ "binding": "DB", "database_name": "mercer-fam-recipes-db", "database_id": "<id>", "migrations_dir": "migrations" }]` at the top level, and the preview database the same way inside a `"previews"` block. `wrangler d1 migrations apply` doesn't read the `previews` block, so `pnpm db:migrate:preview` reads a `wrangler.preview-db.jsonc` beside it: `{ "name": "mercer-fam-recipes", "d1_databases": [{ "binding": "DB", "database_name": "mercer-fam-recipes-db-preview", "database_id": "<id>", "migrations_dir": "migrations" }] }`. Commit both (database IDs aren't secrets), and run `pnpm types`.
3. Apply the migrations: `pnpm db:migrate:local`, `pnpm db:migrate:preview` and `pnpm db:migrate:prod`.
4. Set the variables (declared in `.env.schema`). Give `AUTH_EMAIL_FROM` its value in `.env.schema` itself: an address on a domain verified in Resend, such as `Family Recipes <accounts@mail.example.com>`. Put a `BETTER_AUTH_SECRET` (`openssl rand -base64 32`) in `.env.local`. For CI, add `BETTER_AUTH_SECRET`, `BETTER_AUTH_SECRET_PREVIEW` (another random string, so a preview can't sign sessions production accepts) and `RESEND_API_KEY` as repository secrets, and set them in the jobs' `env`: `BETTER_AUTH_SECRET: ${{ secrets.BETTER_AUTH_SECRET }}` and `RESEND_API_KEY: ${{ secrets.RESEND_API_KEY }}` in `prod.yml`, and `BETTER_AUTH_SECRET: ${{ secrets.BETTER_AUTH_SECRET_PREVIEW }}` and the same `RESEND_API_KEY` in `pr-deploy.yml`. Unlike the Google Drive credentials, these go in the job's `env`, not only the build step's: the Worker needs them.
5. Raise the flag to `staging`, and check sign-in on the dev server and, in a browser, on a PR's preview: the emailed link should open `/account/` signed in, and a sixth link asked for within 10 minutes should be refused with a message to wait. Then raise it to `production`.

## Astroflare

This site was made from the [Astroflare](https://github.com/tylermercer/astro-cloudflare-starter) template. `astroflare.json` records which of the template's upgrade recipes the site has.

- **To bring in features added to Astroflare since:** follow `upgrades/README.md` in the template repo.
- **To remove a feature that came from Astroflare:** follow "Removing a feature" in that same file, and mark the feature's recipe `declined` in `astroflare.json` so a later upgrade doesn't add it back.
