# Recipes at a Glance: Tabular Recipes Built at Build Time

Status: rollout phases 1–3 built, behind the `recipe-glance` flag at `staging` · 2026-12-10 (see §15)

## 1. Summary

Add a "Recipe at a glance" view to recipe pages: a tabular recipe in the style of Michael Chu's
[Cooking for Engineers](https://www.cookingforengineers.com/) tables. Ingredients sit on the left,
each step is a block to the right that spans the ingredients it consumes, and each ingredient's
band runs into the step that uses it. Branches (wet and dry mixes) and merges are visible at a
glance, as are the steps where the cook can walk away.

The table is drawn from a **Recipe Glance Format** (RGF, `rgf/0-draft`) document: a small JSON
graph of steps, the ingredients and earlier results each step uses, and the steps that must merely
happen first. The format comes from
[lurnake/recipe-glance-open-source](https://github.com/lurnake/recipe-glance-open-source) (MIT); its
spec is [`docs/format.md`](https://github.com/lurnake/recipe-glance-open-source/blob/main/docs/format.md).

The site builds each recipe's RGF document at build time, in three stages:

1. **Rules.** A deterministic parser builds as much of the graph as it can from the recipe's
   ingredient checklist and steps. Every link it isn't sure of becomes a **gap**, not a guess.
2. **LLM gap filling (only when there are gaps).** Each gap becomes a multiple-choice question.
   Claude answers the questions, and structured outputs limit every answer to the listed options, so
   it can't invent an ingredient, a step, a time or a temperature. The graph's shape still comes
   from the rules.
3. **Check.** The finished graph must pass RGF's invariants and this site's own checks. A recipe
   that fails gets no table, and its page is the same as today.

A hand-written override can replace the result for any recipe. A coverage script reports how many
recipes each stage handles, so that the next rule to write is chosen from data.

## 2. Background

### 2.1 The format, briefly

See the upstream spec for the details. What matters here:

- `ingredients[]`: `{ id, text, notes? }`. `text` is the doc's own line, quantity included.
- `steps[]`: `{ id, kind: setup | transform | wait | serve, instruction, label, uses[], after?,
  outputs?, duration?, temperature?, doneness?, attention?, equipment? }`.
- A **use** (`uses[]`) brings an ingredient or an earlier step's output *into* a step. Each use has
  its own id, so a divided ingredient is used twice with different `portion`s.
- `after[]` lists steps that must finish first but aren't consumed (preheat, grease the pan).
- **The graph is canonical, and the layout is derived.** Row and column positions are never stored.
- **Never invent optional data.** A duration or temperature the source doesn't state is left out.

### 2.2 What this site's recipes look like

The recipes are Google Docs written by different people over many years. A survey of the 97
recipes in a recent local content store (`.astro/data-store.json`) found:

| Shape | Recipes |
|---|---|
| Ingredient checklist (made by `checklistIngredients` when the doc has none) | 97 |
| Numbered steps | 37 |
| No numbered steps (bulleted steps, or prose paragraphs) | 60 |
| More than one ingredient list ("Topping", "Glaze") | 9 |
| Headings in the body | 27 |
| Ingredients per recipe | median 10, max 21 |

Signs of the hard cases, by the number of recipes whose text contains them:

| Pattern | Recipes | Why it's hard |
|---|---|---|
| "mixture", "batter", "dough", "sauce", "filling", "topping" | 56 | Usually means the last result, but not always |
| "divided", "remaining", "reserve(d)", "half of" | 20 | One ingredient, two uses |
| "everything", "all ingredients", "remaining ingredients" | 11 | Uses aren't named |
| "dry ingredients", "wet ingredients" | 5 | Needs a branch, sometimes with the members listed in parentheses |
| "the first six", "the rest" | 3 | Counts into the ingredient list |
| Link to another recipe on the site | 3 | A sub-recipe |

Many recipes are a **single chain**: each step takes what the last one made and adds a few named
ingredients. Those are easy for rules. Some are **two bowls and a merge** ("In a small bowl,
combine…; stir into the chicken mixture"), which wording rules can catch. The rest are where gaps
come from.

The site already has pieces this builds on:

- `src/loaders/checklistIngredients.ts` finds the ingredient list.
- `src/utils/recipeSteps.ts` finds steps, from numbered lists or by splitting prose into sentences
  (`sentenceChunks`).
- `src/utils/parseDurations.ts` finds durations ("30-40 minutes", "an hour").

## 3. Goals and non-goals

### Goals

- Show a correct tabular view for as many recipes as possible, and **no view rather than a wrong
  one**.
- Keep every table cell traceable: to a rule, to an LLM answer to a recorded question, or to an
  override.
- Build without an API key. Without one, recipes that have gaps get no table.
- Make the rules measurable and improvable: a coverage report, and unit tests for each rule.
- Spend almost nothing on the LLM. It is called only for recipes with gaps, answers are cached, and
  a recipe is asked again only when its doc changes.

### Non-goals

- Replacing the recipe text. The doc stays the authoritative recipe, and the table is an extra view.
- Parsing quantities. The ingredient `text` is shown as the doc wrote it (see §9.4 on scaling).
- An LLM that writes the whole graph. That is the upstream project's approach. Here the LLM may only
  choose among options the rules give it.
- The upstream card fallback. This site's page already lists the steps in order, so a recipe that
  can't be a table just doesn't get one.

## 4. Overview

```
Google Doc ──► loader (googleDriveLoader.ts, pass 3)
                 │ cleaned Markdown → rendered HTML (as today)
                 ▼
          ┌─────────────────────────────┐
          │ 1. Rules (deterministic)    │──► Draft: partial RGF graph + gaps[]
          └─────────────────────────────┘
                 │ gaps? ── no ─────────────────────────────┐
                 ▼ yes                                      │
          ┌─────────────────────────────┐                   │
          │ 2. LLM gap filling          │  cache hit? use it│
          │    (multiple choice only)   │  no key? skip     │
          └─────────────────────────────┘                   │
                 ▼                                          ▼
          ┌──────────────────────────────────────────────────┐
          │ 3. Check: RGF invariants + site checks           │
          └──────────────────────────────────────────────────┘
                 │ pass                          │ fail
                 ▼                               ▼
        recipe.data.glance = RGF doc      recipe.data.glance = undefined
                 │
                 ▼
  [slug].astro → layout (rows/columns) → <RecipeGlance> table
```

An override (§8), when one exists, replaces stages 1 and 2 for its recipe. Stage 3 still runs.

## 5. Where it runs

In `googleDriveLoader.ts`, pass 3, after `renderMarkdown`. The parser works on the rendered HTML,
so it sees the same ingredient checklist and step structure as the page. That lets it reuse
`recipeSteps`' rules, which today run in the browser.

- **A DOM at build time.** `recipeSteps` uses DOM APIs (`querySelectorAll`,
  `compareDocumentPosition`, `Node` constants, `createRange`). The loader would parse the HTML with
  a server-side DOM. `jsdom` is already a dev dependency for tests. Moving it, or a lighter
  `linkedom`, to `dependencies` is an implementation choice. `recipeSteps.ts` reads globals like
  `Node`, so it would need to take them from the element's own window (`ownerDocument.defaultView`)
  rather than the global scope. That's a small change, and it keeps the browser and build in step.
- **Collection schema.** Add two optional fields to `src/content.config.ts`:
  - `glance`: the RGF document (`RecipeDocument`), validated by the Zod schema in §7.1.
  - `glanceSource`: `'rules' | 'rules+llm' | 'override'`, for the coverage report and for the page's
    note (§9.3).
- **Code layout.** `src/utils/recipeGlance/` holds the pure modules, each with tests beside it:
  `schema.ts`, `validate.ts`, `ingredientKeys.ts`, `parseRecipe.ts` (the rules), `gaps.ts`,
  `fillGaps.ts` (the LLM), `layout.ts`, `timing.ts`. The loader calls one entry point,
  `buildGlance(html, title, options)`.
- **The no-credentials build** (`getStaticPaths` in `[slug].astro`) gives its sample recipe one of
  the upstream example files (§11), so the table still renders in builds without Drive access.

## 6. Stage 1: the rules

The parser turns a recipe into a **draft**: an RGF document in which some uses are unresolved, plus
a list of gaps. Each rule below is a small function with its own tests.

### 6.1 Ingredients

- Take the checklist items in order. Each becomes an ingredient with `id` from its position
  (`i1`, `i2`, …) and `text` exactly as the doc wrote it.
- **Ingredient sections.** A heading or label before a second list ("Topping", "For the glaze")
  marks the items under it as a group. Groups feed the branch rules (§6.4).
- **Notes.** "(optional)", "optional", "to taste" and "divided" become `notes`.
- **Not ingredients.** Headings such as "Equipment" mark a list as equipment, not ingredients. Those
  items become `equipment` on the first step that names them, or are dropped.

### 6.2 Matching keys

To find ingredients in step text, each ingredient gets one or more **keys**, made by stripping its
text down to its name (`ingredientKeys.ts`):

1. Drop the leading amount and unit: numbers, fractions (`½`, `1/8`, `1 ½`), and units with their
   abbreviations ("tbsp.", "Tablespoons", "oz.", "med.", "can", "bag", "cloves").
2. Drop parentheticals ("(14 oz.)", "(mashed)"), and anything after a comma ("finely chopped",
   "peeled and chopped").
3. Drop preparation and size words ("chopped", "minced", "fresh", "large", "softened",
   "unsalted").
4. Keep the remaining phrase and its last noun as keys ("green bell pepper", "pepper"), with
   singular and plural forms.
5. A small **synonym table** handles common family shorthand: "hamburger" for "ground beef", "PB"
   for "peanut butter", "curry" for "curry powder". It grows from the coverage report.

When a key could mean more than one ingredient (two kinds of "sugar", or "pepper" as both "black
pepper" and "bell pepper"), the longest key that matches wins. If the match is still a tie, it
becomes a gap (`ambiguous-ingredient`).

### 6.3 Steps

- Use `recipeSteps`' rules: the items of numbered and bulleted lists, or the sentences of the prose
  after the checklist. Within a list item, split it into sentences too when it has more than one
  action ("Add garlic… Cook 1 minute."), so each step stays one action.
- **Notes aren't steps.** Drop or set aside sentences matching "Serves 6", "Makes 24", "Per serving
  …", calories and nutrition, "Source:", "See original". When a sentence only *might* be a note,
  it becomes a `note-or-step` gap.
- **Steps that use nothing** ("Enjoy!", "Serve.") at the end become a `serve` step using the last
  result, or are dropped if they add nothing.

### 6.4 Building the graph

The rules run in order. Each produces uses (links into a step) or `after` links.

1. **Named ingredients.** A step uses each ingredient whose key it mentions and that hasn't been used
   yet. Later mentions of an already-used ingredient ("season with salt" after salt went in) are a
   gap only if the doc doesn't mark the ingredient divided.
2. **Divided ingredients.** An ingredient noted "divided", or mentioned with "remaining" or "half
   of", gets one use per step that names it, each with the step's own wording as its `portion`
   ("¼ cup peanut butter").
3. **Lists in parentheses.** "Add the dry ingredients (oats, almond meal, flaxseed…)" uses exactly
   the listed ingredients.
4. **Counting phrases.** "The first six ingredients" uses ingredients 1–6. "The rest" or "the
   remaining ingredients" uses every ingredient not yet used. These are deterministic once the list
   is known.
5. **The chain default.** Each transform step also uses the most recent output, unless a branch rule
   below says it starts something new. This one rule is what makes most single-chain recipes work.
6. **New branches.** A step starts a branch (it doesn't use the most recent output) when it opens
   with a container phrase: "In a separate/small/medium/large bowl", "In another bowl",
   "Meanwhile", "In a saucepan" when the current result is in a bowl. Ingredient sections (§6.1)
   also start branches, so a "Topping" list's first step doesn't use the base.
7. **Merges.** "Stir/fold/pour into the X", "add to the X", "combine with the X", "add the wet
   ingredients to the dry" use a named earlier output as well as the current one. The X is resolved
   by rule 8.
8. **Named results.** A reference to "the mixture", "the batter", "the chicken mixture" or "the dry
   ingredients" resolves to the one earlier output that fits: the only open (not yet used) output,
   or the only one whose step used the named ingredient ("chicken mixture" → the step that used
   chicken). With more than one candidate, it becomes a `which-output` gap.
9. **Setup steps.** "Preheat oven to…", "grease a pan", "line a sheet with foil" become `setup`
   steps. The next step that bakes, or that puts something in the pan, gets them in `after`. A
   setup step that names an ingredient (oil for the skillet) uses it, as in upstream fixture 05.
10. **Unclaimed ingredients.** An ingredient that no step names becomes a `where-used` gap, unless
    "everything" or "all ingredients" in a step accounts for it.
11. **Steps with no ingredients and no clear input** ("Mix well." after a branch) become an
    `unspecified-uses` gap.

### 6.5 Step details

- **`instruction`**: the step's own sentence(s), as written.
- **`label`**: the step's main verb, from a verb list ("whisk", "sauté", "simmer", "fold in",
  "bake", "chill"), lowercased. It falls back to the step's first word. Every non-setup step gets
  one, which the table needs.
- **`duration`**: from `parseDurations`, which already skips vague amounts. `minMinutes` and
  `maxMinutes` are its range in minutes. "Overnight" and days aren't parsed today; this can add
  "overnight" as `raw` only, with no minutes, so the timing total is marked partial (§9.2).
- **`temperature`**: "350°F", "350 degrees", "350º", "medium heat" as `raw`, and `value`/`unit` when
  there's a number.
- **`attention`**: `passive` for bake, roast, refrigerate, chill, rest, rise, proof, marinate,
  freeze, soak, and simmer with a duration. Otherwise `active`. `kind: wait` for steps that only
  wait ("refrigerate overnight").
- **`equipment`**: pans and appliances named in the step ("8×8″ baking pan", "Dutch oven"), in the
  doc's wording.
- **`doneness`**: "until golden", "until a toothpick comes out clean", when the step has an "until"
  clause.
- **`outputs`**: one per transform step, `{ id: "o<step>" }` with no `name` unless the doc names the
  result. Names aren't needed for the table.

### 6.6 The draft

```ts
interface GlanceDraft {
  doc: RecipeDocument;   // uses for gaps are left out; ids are final
  gaps: Gap[];           // empty when the rules finished the graph
  ruleTrace: RuleHit[];  // which rule produced each use and after link, for the coverage report
}
```

## 7. Stage 2: filling gaps with an LLM

### 7.1 Gaps are multiple choice

```ts
type Gap =
  | { id: string; kind: 'which-output'; stepId: string; phrase: string; options: OutputOption[] }
  | { id: string; kind: 'unspecified-uses'; stepId: string; options: UseOption[]; multiple: true }
  | { id: string; kind: 'where-used'; ingredientId: string; options: StepOption[]; multiple: true }
  | { id: string; kind: 'ambiguous-ingredient'; stepId: string; phrase: string; options: IngredientOption[] }
  | { id: string; kind: 'note-or-step'; text: string; options: ['step', 'note'] };
```

Every option is an id the draft already has, with a short human description for the prompt
("o3: the result of step 3, 'combine the first six ingredients'"). Every gap also offers **"none of
these / can't tell"**, which fails the recipe rather than forcing a choice.

### 7.2 The request

One request per recipe that has gaps, made with the Anthropic TypeScript SDK
(`@anthropic-ai/sdk`):

- **Model**: `claude-sonnet-5-5`, with adaptive thinking (on by default for this model) and
  `output_config.effort: "medium"`, set explicitly (its default is `high`). Choosing among a few
  listed options in a short recipe doesn't need a larger model. The questions are small, so cost is
  dominated by the recipe text. The model and effort live in one constant, so the coverage script's
  `--with-llm` run (§12) can compare answers at another effort or on another model before a change.
- **Refusals**: the request sets the server-side `fallbacks: "default"` option (beta
  `server-side-fallback-2026-07-01`), so a rare refusal on recipe text is retried on a fallback model
  in the same call. A response that still ends in `stop_reason: "refusal"` is treated as "can't
  tell".
- **Structured outputs**: `output_config.format` with a JSON schema built *per recipe* from its
  gaps. Each gap is a required property whose value is an `enum` of that gap's option ids, or an
  array of them for `multiple` gaps. The model can't return anything outside the options.
- **Prompt**: a fixed system prompt (the format's rules, what each gap kind means, "answer only from
  the recipe text; choose can't tell when the text doesn't say") followed by the recipe's text, the
  draft's numbered steps, the ingredient list with ids, and the questions. The system prompt is
  stable, so it's marked for prompt caching. Each answer has an optional one-line `because`, which is
  logged for review and never shown on the page.
- **Concurrency**: a handful of requests at a time, with the SDK's own retries. The Message Batches
  API is cheaper, but it can take hours, and a build needs its answers right away. A cold-cache run
  over every recipe could use it later if that cost ever matters.
- **Cost**: with prompts of a few thousand tokens, each recipe that has gaps costs cents, and only
  once. Normal builds hit the cache and make no requests.

### 7.3 Caching answers

Answers go in `assets-cache/recipe-glance/` through `lib/cache`'s `StringCache`, so CI saves them
between runs and `pnpm prune-assets-cache` drops the ones no build has read in 30 days.

The cache key (`generateCacheKey`) covers everything that could change the answer:
`{ promptVersion, model, recipeText, draftSteps, gaps }`. Editing the doc, changing a rule that
changes the draft, or bumping `PROMPT_VERSION` asks again. Fixing a rule that removes a gap simply
stops asking, and the old entry ages out.

### 7.4 Without a key, or when a call fails

- **No `ANTHROPIC_API_KEY`**: recipes with gaps use cached answers if there are any, and otherwise get
  no table. The build logs how many were skipped and doesn't fail.
- **API error or timeout**: the same as no answer, logged as a warning. A failed answer isn't
  cached, so the next build tries again.

### 7.5 The key is a build-only secret

`ANTHROPIC_API_KEY` is handled like the Google Drive credentials (see `AGENTS.md`):

- It is **not** declared in `.env.schema` and never in `.env` or `.env.local`, since Varlock would
  upload it to the Worker.
- Locally it goes in `.env.build.local`, which `astro.config.mjs` loads for builds and the dev
  server.
- In CI it's set only on the "Build site" step of `prod.yml` and `pr-deploy.yml`, from a GitHub
  secret. PR builds on GitHub can read caches saved by `main`, so they reuse its answers.
- The SDK reads `ANTHROPIC_API_KEY` from `process.env` by itself, so no code reads it directly.

Recipe text from docs that have gaps is sent to Anthropic's API. Docs without gaps never leave the
build.

## 8. Overrides

For a recipe the stages can't handle, or get wrong, an override replaces stages 1 and 2:

- **What it holds**: a complete RGF document for the recipe, written by hand (or by fixing a
  generated one).
- **Where it lives**: in Google Drive, next to the recipe, as a JSON file with the same name plus
  `.glance.json`. The loader already walks the folders. Keeping overrides out of this repo matters
  because the repo is public and the overrides contain the recipes.
- **When the doc changes**: the override records a hash of the recipe text it was written for. When
  the text no longer matches, the build logs a warning and ignores the override, so the table can't
  drift from the doc unnoticed.

Overrides are a later phase (§13). The coverage report says whether they're worth building.

## 9. Showing it

### 9.1 Layout

`layout.ts` turns a checked RGF document into table cells, following the upstream layout policy:

1. **Rows are ingredient uses**, not ingredients, so a divided ingredient gets two rows. Outputs
   don't get rows: a step spans the rows of all the ingredients that flow into it.
2. **Columns are depth**: a step's column is one more than the deepest step it uses. Steps whose
   rows don't overlap share a column.
3. **Row order**: each step's ingredient rows must be **contiguous**. The engine tries the doc's
   order first, then searches for a reordering. With at most about 25 rows and a handful of merges,
   a backtracking search with pruning is fast enough. It prefers orders closest to the doc's.
4. **No contiguous order** (upstream fixture 09): no table for that recipe. The layout never fakes a
   span over an unrelated row.
5. **Setup steps** don't take rows. They're listed above the table ("First: preheat oven to 350°F;
   grease an 8×8 pan"), and the steps they unblock show a small marker.

The result is a plain grid of cells (`{ row, col, rowSpan, colSpan, kind, stepId? }`), easy to test
and independent of the markup.

### 9.2 Derived values

Computed at render time, never stored (upstream §6.2):

- **Total time**: the critical path through the graph, so parallel branches overlap rather than add.
- **Hands-on time**: the sum of `active` step durations.
- **Partial**: when any non-setup step has no duration, both are shown as "at least".
- **Equipment**: every step's equipment, deduplicated, in first-use order.

### 9.3 The component

`src/components/RecipeGlance.astro` renders the cells as a real `<table>`, so screen readers can
read it by row and column: an ingredient `<th scope="row">` starts each row, and each step is a
`<td>` with `rowspan`/`colspan`. It follows `DESIGN.md`:

- **No borders or grid lines.** Regions are separated by fills and space.
- **Ingredient bands**: each ingredient row's cells up to its step are filled with
  `--color-surface`, so the band reads as one strip.
- **Step blocks**: filled with a tint that deepens with the step's depth, mixed from
  `--color-surface` toward `--color-accent-soft` with `color-mix()`. The step's label is in the
  heading face, with its duration and temperature below in the label voice. Every tint must meet
  the text contrast targets in `DESIGN.md` in both themes; the measured ratios go in `DESIGN.md`
  with the component.
- **Passive steps**: a diagonal hatch in `--color-pattern` behind the text, plus the word "hands
  off", so the state isn't carried by pattern alone.
- **Square corners, no shadows.**
- **Small screens**: the table scrolls sideways in its own container, with the ingredient column
  sticky. Recipes are cooked from phones, so this needs testing on one early; if it's poor, the view
  can be desktop and print only at first.
- **Durations** become timer buttons like the rest of the page (`markDurations`), later.
- **Print**: the table prints, in black on white like the rest of the page, kept on one page where
  it fits (`break-inside: avoid`).
- **Pagefind**: `data-pagefind-ignore`, so the table doesn't double the recipe in the search index.
- **A note under the table**: "Built from the recipe's text. If it disagrees with the recipe, the
  recipe is right." When `glanceSource` is `rules+llm`, the note adds that some links were chosen by
  AI.

### 9.4 On the page

A "Recipe at a glance" disclosure (`<details>`, styled like the other disclosures in `DESIGN.md`)
goes between the recipe tools and the recipe text, closed by default while this is new. It isn't
rendered for recipes with no `glance`.

The table shows the doc's ingredient text, so the recipe scaler doesn't change it. While the page
is scaled, the scaler's note covers the table too. Scaling the table's ingredient text with
`scaleQuantity` is a later step.

## 10. Stage 3: the check

`validate.ts` runs on every result: rules only, rules plus answers, or an override. It enforces
the RGF invariants (upstream §5):

- The Zod schema (`astro/zod`) matches.
- Ids are unique.
- Every `ingredientId`, `outputId` and `after` id resolves.
- Each output has exactly one producing step.
- The combined `uses` + `after` graph has no cycles.
- Each duration has `minMinutes ≤ maxMinutes`.

It adds checks of this site's own:

- **Every ingredient is used**, once, or once per portion when it's divided.
- **Every gap was answered** with one of its options, and no answer was "can't tell".
- **At least two transform steps.** A one-step recipe isn't worth a table.
- **The layout succeeds** (§9.1, rule 4).

A failure is logged with its reason and the recipe gets `glance: undefined`.

## 11. Testing

The repo is public, so **tests never contain the family's recipes**. They use:

- **The upstream examples** (01–10), copied into `src/utils/recipeGlance/fixtures/` with the MIT
  license notice. They test the schema, the validator (including deliberately broken copies), the
  layout (09 must find no table), and the timing (02's worked example: about 45–55 minutes total,
  6 minutes hands-on).
- **Made-up recipe snippets**, one or more per rule in §6, written to copy the real recipes'
  wording without copying any recipe: "In a small bowl, combine the mayo and mustard; stir into the
  chicken mixture" for a merge, "Combine the first three ingredients" for counting, and so on.
- **Gap filling with a mocked SDK**: the schema built from a set of gaps, answers applied to a draft,
  "can't tell" failing the recipe, an answer outside the options rejected, and the cache key changing
  when the recipe text does.
- **Ingredient keys**: a table-driven test of ingredient lines and their keys, the largest single
  test file, since matching drives everything else.

Tests that need a DOM run in the jsdom environment, like the existing `recipeSteps` tests.

## 12. The coverage script

`pnpm glance:coverage` runs stages 1 and 3 over every recipe in the local content store
(`.astro/data-store.json`, written by any `pnpm dev` or `pnpm build` with Drive credentials). It
never calls the LLM and never writes recipe text to the repo. It reports:

- How many recipes the rules finish alone, how many need gap filling, and how many fail the check
  even then, with the reason.
- Gap counts by kind, and the phrases behind them ("the mixture" ×14, "mix well" ×6), which point to
  the next rule to write.
- Ingredients the keys failed to match, the main input to the synonym table.
- Per recipe, with `--recipe <slug>`: the draft, its gaps, and which rule produced each link.

With `--with-llm` and a key, it also runs stage 2 (through the cache), to report how many gaps the
LLM closes and which answers it gave, for spot checks.

Output goes to the terminal, or to a git-ignored file with `--out`.

## 13. Rollout

Behind a feature flag, `recipe-glance` in `src/featureFlagLevels.ts`, at `staging` until it's
proven: the loader skips the work and the page skips the disclosure when the flag is off.

1. **Format and table.** The schema, validator, layout, timing and `RecipeGlance` component, tested
   on the upstream examples. The sample page uses example 02. No parsing yet.
2. **Rules and coverage.** The ingredient keys, the rules in §6, and the coverage script. Iterate on
   the rules until the share the rules finish alone levels off. This is where the real number comes
   from: if the rules alone cover most recipes, stage 2 may wait.
3. **Gap filling.** The SDK, the cache, the build-only key, and the CI change. Review the LLM's
   answers through the coverage script before turning the flag on anywhere it's seen.
4. **Polish.** Small-screen layout, timer buttons in steps, the scaled-table question.
5. **Overrides**, if the coverage report leaves recipes worth fixing by hand.
6. **Production**, then remove the flag.

When the component ships, add its rules to `DESIGN.md` (a "Recipe at a glance" section, with
measured contrast for the tints).

## 14. Risks and open questions

- **Wrong but valid graphs.** The check catches broken graphs, not wrong ones: a rule can link the
  wrong mixture and still pass. The answers are rules that gap rather than guess, the trace in the
  coverage report, and the note under the table. Reviewing every table once before production is
  feasible at about 100 recipes.
- **Phones.** Tabular recipes are wide. If sideways scrolling is poor in the kitchen, the view may be
  better as print and desktop only, or as a dialog like step-by-step mode.
- **Rules growing hard to follow.** The rules run in a fixed order and each lives in its own
  function with its own tests, so a new rule changes behavior in one place. If they start fighting,
  that's the moment to move more cases to gaps rather than add a rule.
- **Sub-recipes.** Three recipes link to another recipe on the site ("make one batch of pie crust").
  For now that's an ingredient-like use with a link. Joining two recipes' graphs is out of scope.
- **Cache loss.** If CI's cache is lost, the next build asks again for every recipe with gaps. That
  costs a little, and the answers may differ slightly. Committing answers isn't an option in a
  public repo. Storing them in Drive beside the doc, like overrides, is if this matters.
- **Labels from a verb list** may read oddly for unusual steps ("pierce", "tent"). The coverage
  report lists steps that fell back to their first word.
- **Format churn.** `rgf/0-draft` isn't final. The site depends only on its own copy of the schema,
  so a later `rgf/1` is a deliberate migration, not a surprise.

## 15. Implementation notes

Built on 2026-12-10: rollout phases 1–3 (§13). Where the code differs from the plan above:

- **Ingredient sections don't start branches** (§6.1, §6.4 rule 6). A "Topping" list's first step is
  usually spread on the base ("spread peanut butter over the top"), so the chain default is right
  and a branch would be wrong.
- **Fewer gap kinds** (§7.1). `note-or-step` and `unspecified-uses` aren't used:
  - Notes are dropped by pattern ("Serves 6", calories, "Gather your ingredients").
  - Commentary ("This will take 2 minutes.", "If not, ...") joins the step before it.
  - A step that still uses nothing ("Place the bowl over simmering water") becomes a setup step
    shown above the table.
  - An ingredient no step names becomes a `where-used` gap, whose options include every step.
- **Names after "until" aren't uses**: "bake until the potatoes are soft" doesn't put the potatoes in
  the bake.
- **Overrides (§8) aren't built yet.**
- **Phase 4 (polish)** came after, on its own branch:
  - Durations in the table are timer buttons. Each step cell carries its instruction in
    `data-step-text`, so a timer is named from the step, not from the cell's few words.
  - The recipe scaler scales the table's amounts and portions too (§9.4).
  - On phones the columns narrow below 30rem, and a hint says to scroll sideways while the table
    is wider than its space.
- **Rendering**: the table is in a closed disclosure. It prints only when open. Cell spacing is
  drawn as page-colored cell edges, so the sticky ingredient column covers what scrolls under it.

First coverage, on the 98 recipes in a local content store: the rules alone give **48%** a table.
46% have gaps for the LLM, mostly `where-used` (105 questions), plus 14
`ambiguous-ingredient` and 4 `which-output`. 6% fail even with no gaps. Most of those are
incomplete recipes with no steps.

