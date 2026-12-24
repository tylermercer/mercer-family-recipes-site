# Agent Instructions

## Codebase Overview & Directories

- **`src/`**: the Astro site: `components/`, `layouts/`, `pages/`, `styles/`, `utils/`, `loaders/` (the Google Drive content loader and the Markdown clean-up it does), `auth/` (the family's accounts, with Better Auth and passkeys), `db/` (the D1 database's tables, for Drizzle), and `integrations/` (Astro integrations used by `astro.config.mjs`). `src/content.config.ts` defines the recipes collection, `src/site.ts` holds the site's name, description and workers.dev host, and `src/service-worker.ts` is the offline service worker.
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
- **The Google Drive credentials are the exception**, and must never reach the Worker: `GOOGLE_DRIVE_FOLDER_ID`, `GOOGLE_SERVICE_ACCOUNT_EMAIL` and `GOOGLE_PRIVATE_KEY`, which only the build uses to load the recipes. They aren't declared in `.env.schema`, and they're never in `.env` or `.env.local`, since Varlock would upload them on deploy. Locally they live in `.env.build.local`, which `astro.config.mjs` loads into `process.env` for `astro dev` and `astro build` and Varlock doesn't load. In CI they're set only on the "Build site" step, never on the job or a deploy step. `src/content.config.ts` reads them from `process.env`. Treat any other build-only secret the same way, as `ANTHROPIC_API_KEY` is (see Recipe at a Glance).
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

## Recipe at a Glance

Recipe pages can show a tabular "Recipe at a glance" view, behind the `recipe-glance` flag. The design is `design-docs/2026-12-10-recipe-glance-tables.md`; the code is in `src/utils/recipeGlance/` and `src/components/RecipeGlance.astro`.

- **How it's built:** while loading the recipes, `googleDriveLoader.ts` runs `buildGlance` on each rendered recipe. Deterministic rules (`parseRecipe.ts`, `ingredientKeys.ts`) build a Recipe Glance Format graph and list the questions they can't settle as gaps. If there are gaps, Claude answers them as multiple choice (`fillGaps.ts`), and the graph must then pass `checkGlance`, or the recipe gets no table.
- **The API key** is `ANTHROPIC_API_KEY`, a build-only secret like the Google Drive credentials: in `.env.build.local` locally and only on CI's "Build site" step. It's optional: without it, only cached answers are used. Answers are cached in `assets-cache/recipe-glance/`, keyed by the recipe's text, its draft, the model and `PROMPT_VERSION`; bump `PROMPT_VERSION` when the prompt changes.
- **Improving the rules:** run `pnpm glance:coverage` after a `pnpm dev` or `pnpm build` with the Drive credentials. It reads the recipes from `.astro/data-store.json` and reports how many the rules finish alone, the commonest gaps and the ingredients no rule placed; `--recipe <slug>` shows one recipe's steps, gaps and rule trace. Add a rule, with a test, for whatever comes up most.
- **Tests never contain the family's recipes**, since this repo is public. Use made-up snippets that copy their wording, and the upstream example recipes in `src/utils/recipeGlance/fixtures/` (MIT).

## Known Gotchas

- **Astro sessions are off** (`session: false` in `astro.config.mjs`), because the Cloudflare adapter's `SESSION` KV binding stops Workers Previews from deploying. To use sessions, turn them back on and give previews their own KV namespace under `previews` in `wrangler.jsonc`.
- **Don't read env files**: `.env*`, `.dev.vars` and `.local/` (the Google service account's key) hold secrets, and `.claude/settings.json` denies reading them. The exception is `.env.schema`, which holds no values and is safe to read and edit: it lists every variable (see Environment Variables).
- **Check values with `pnpm exec varlock load --agent`**, which prints the resolved variables as JSON with secrets redacted. Don't run Varlock commands that print raw values (`varlock load --format env`, `shell`, `json` or `json-full` without `--agent`, `varlock reveal`, `varlock printenv`), and never put a secret's value in code, a commit or a chat. If a secret needs setting, ask the person to put it in `.env.local` (or `.env.build.local`, for the Google Drive credentials).
- **Sätteri tests need the `node` environment**: Sätteri's buffers don't work across jsdom's realm, so put `// @vitest-environment node` at the top of tests that call Sätteri.
- **Cloning Sätteri nodes**: Sätteri nodes hold references `structuredClone` can't copy; deep-clone them with `JSON.parse(JSON.stringify(node))`.
- **`pnpm dev` from an agent**: Astro starts the dev server in the background when it detects a coding agent, and gives up if it isn't ready in 30 seconds. This site's dev server loads every recipe from Google Drive first, which takes about a minute, so run `pnpm dev --ignore-lock` instead, which keeps the server in the foreground, as a background shell command.

## User Accounts

The family has accounts, through [Better Auth](https://better-auth.com). Nobody signs up: the accounts are added to each database with `pnpm family-members`, each with a username, and kept out of the repo, which is public, and people sign in with passkeys. Someone makes their first passkey through their own invite link, `/account/join/#u=<username>&t=<token>`, which works only for their account, so a link forwarded to the wrong relative can't claim someone else's. Accounts are behind the `user-accounts` flag in `src/featureFlagLevels.ts`, now at `staging` (the dev server and PR previews). While the flag is off, `/account/`, its pages and `/api/auth/*` answer 404, and the navbar (`src/components/NavBar.astro`) has no Account link.

- **Code:** `src/auth/auth.ts` sets up Better Auth (`createAuth(d1, requestUrl)`, one per request, since a Worker's D1 binding comes with the request), with the `@better-auth/passkey` plugin. `src/pages/api/auth/[...all].ts` serves its routes. Server-rendered pages and endpoints read the visitor with `getSession(Astro.request)` from `src/auth/getSession.ts`, which returns `undefined` for a signed-out visitor; browser scripts use `authClient` from `src/auth/authClient.ts`, and `authErrorCode` to read an error's code. Prerendered pages are the same for everyone, so a page that depends on who's reading needs `export const prerender = false`, a `Cache-Control: private, no-store` header, and a path the service worker skips (`cacheStrategyFor` in `src/utils/serviceWorkerRouting.ts`, which skips `/api/` and `/account/`).
- **Routing:** Cloudflare answers a browser's navigation to a path with no built file with the 404 page, without running the Worker, so `run_worker_first` under `assets` in `wrangler.jsonc` lists the server-rendered paths (`/api/*`, `/account` and `/account/*`: a `/*` pattern doesn't match the path without its trailing slash). Add the path of any new server-rendered page there. The dev server doesn't show this; check a new page by opening it in a browser on a preview, or with `curl -H 'sec-fetch-mode: navigate'`.
- **Pages:** `src/pages/account/sign-in.astro` signs in with a passkey; `src/pages/account/join.astro` is the invite links' page, which makes a passkey for the link's person and signs them in; `src/pages/account/index.astro` shows the account: the name, adding a passkey on another device, and signing out. There's no deleting an account, since nobody could make it again. All are server-rendered and, like the whole site, `noindex`.
- **Family members:** `scripts/family-members.ts` adds, lists and renames them straight in a database: `pnpm family-members add <username> "<Display Name>" --db <local|preview|prod>`, `list` and `rename`. Never put their names or usernames in the repo, which is public: not in migrations, tests or docs, and in PR text and commits only when needed, with usernames in backticks (a bare `@name` notifies the GitHub user of that name). The `user` table's `username` (lowercase, never changed through the API: Better Auth's `additionalFields` with `input: false`) is in each person's invite link; `name` is the display name, which they can change. Better Auth requires an email, so each has a placeholder on the reserved `.invalid` domain.
- **Invite links** (`src/utils/familyInvite.ts`): a link's token is an HMAC-SHA256 of its username, keyed with `INVITE_LINK_SECRET`. Both are in the URL's fragment, so browsers don't send them to the server with the page or in a Referer. The join page passes them with the passkey registration (Better Auth's `context`), and `resolveUser` in `auth.ts` checks the token and looks up the username. `INVITE_LINK_SECRET=<secret> pnpm invite-links <site-url> --db <local|preview|prod>` (`scripts/invite-links.ts`) prints everyone's links, reading the usernames from that database; the secret must be the one that site's Worker has. To void every link, change the secret; passkeys already made keep working.
- **Passkeys and hosts:** a passkey belongs to the host it was made on (its relying party), so each PR preview has its own and production's work only in production. `src/utils/passkeyRelyingParty.ts` takes it from the request's host, which must be one of the site's own: `site` in `astro.config.mjs` (the custom domain), `WORKERS_DEV_HOST` in `src/site.ts` and the PR previews beside it (production's workers.dev address is off, but previews are served there), and, on the dev server, `localhost` and `familyrecipes.localhost` (`src/utils/authAllowedHosts.ts`). If the site moves to another domain, change `site`, and everyone makes new passkeys.
- **Database:** Better Auth's tables are in `src/db/schema.ts`, for Drizzle, in a D1 database bound as `DB` (`getD1()` and `getDb()` in `src/db/db.ts`). Add the site's own tables there too. After changing the schema, run `pnpm db:generate` to write a migration in `migrations/`, `pnpm db:migrate:local` to apply it to the dev server's database, and commit it; apply it to the preview and production databases (`pnpm db:migrate:preview`, `pnpm db:migrate:prod`) before deploying code that needs it. Never edit a migration that has been applied anywhere: add another. A new worktree starts with an empty local database (`.wrangler/` isn't copied), so run `pnpm db:migrate:local` in it.
- **Local testing:** the dev server only has a database if `wrangler.jsonc` binds one at the top level, and production has none yet. To test locally, add `"d1_databases": [{ "binding": "DB", "database_name": "local-test-db", "database_id": "00000000-0000-0000-0000-000000000000", "migrations_dir": "migrations" }]` (any ID works locally) without committing it, run `pnpm db:migrate:local`, add an account or two with `pnpm family-members add … --db local`, and start the server with throwaway values: `BETTER_AUTH_SECRET="$(openssl rand -base64 32)" INVITE_LINK_SECRET=local-test pnpm dev`. Get a link with `INVITE_LINK_SECRET=local-test pnpm invite-links http://familyrecipes.localhost:4321 --db local`. Browsers make passkeys for `localhost` and `familyrecipes.localhost`; in Playwright, add a virtual authenticator through CDP (`WebAuthn.addVirtualAuthenticator`).
- **Rate limits:** each IP address's calls to the auth routes are limited (Better Auth's defaults), counted in D1. The dev server doesn't limit.

### Where accounts are set up

- **PR previews:** the `mercer-fam-recipes-db-preview` database, bound under `previews` in `wrangler.jsonc` (and in `wrangler.preview-db.jsonc` for `pnpm db:migrate:preview`, since `wrangler d1 migrations apply` doesn't read the `previews` block). `pr-deploy.yml` sets `BETTER_AUTH_SECRET` from the `BETTER_AUTH_SECRET_PREVIEW` repo secret and `INVITE_LINK_SECRET` from `INVITE_LINK_SECRET`, in the job's `env`, not only the build step's: the Worker needs them.
- **Production, before raising the flag to `production`:** create the database (`pnpm exec wrangler d1 create mercer-fam-recipes-db`), bind it as `DB` at the top level of `wrangler.jsonc` (`"d1_databases": [{ "binding": "DB", "database_name": "mercer-fam-recipes-db", "database_id": "<id>", "migrations_dir": "migrations" }]`; database IDs aren't secrets), run `pnpm types` and `pnpm db:migrate:prod`, add a `BETTER_AUTH_SECRET` repo secret (`openssl rand -base64 32`, different from the preview's), and an `INVITE_LINK_SECRET_PROD` one (so preview links never work in production), and set `BETTER_AUTH_SECRET` and `INVITE_LINK_SECRET` from them in `prod.yml`'s job `env`. The dev server then uses the production binding's local copy, so drop the local-testing step above.

## Astroflare

This site was made from the [Astroflare](https://github.com/tylermercer/astro-cloudflare-starter) template. `astroflare.json` records which of the template's upgrade recipes the site has.

- **To bring in features added to Astroflare since:** follow `upgrades/README.md` in the template repo.
- **To remove a feature that came from Astroflare:** follow "Removing a feature" in that same file, and mark the feature's recipe `declined` in `astroflare.json` so a later upgrade doesn't add it back.
