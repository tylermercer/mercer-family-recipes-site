/**
 * How far the "Recipe at a glance" rules get on the real recipes
 * (design-docs/2026-12-10-recipe-glance-tables.md §12). Reads the recipes from the local content
 * store, which any `pnpm dev` or `pnpm build` with Drive credentials writes, and reports how many
 * the rules finish alone, how many have gaps, and how many fail even so, with why.
 *
 *   pnpm glance:coverage                    the summary
 *   pnpm glance:coverage --recipe <slug>    one recipe's draft, gaps and rule trace
 *   pnpm glance:coverage --with-llm         also fill gaps with the LLM (through its cache)
 *   pnpm glance:coverage --out <file>       write the report to a file instead
 *
 * Recipe text stays on this machine: the report is for the terminal or a git-ignored file, and
 * the recipes are never committed (this repo is public).
 */
import fs from 'node:fs';
import { unflatten } from 'devalue';
import { buildGlance, type GlanceResult } from '../src/utils/recipeGlance/buildGlance';
import { createGapFiller } from '../src/utils/recipeGlance/fillGaps';

const STORE = '.astro/data-store.json';

const args = process.argv.slice(2);
const option = (name: string) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
};
const only = option('--recipe');
const out = option('--out');
const withLlm = args.includes('--with-llm');

interface StoredRecipe {
  id: string;
  data: { title: string };
  rendered?: { html: string };
}

function loadRecipes(): StoredRecipe[] {
  if (!fs.existsSync(STORE)) {
    console.error(`No ${STORE}: run \`pnpm dev\` or \`pnpm build\` with the Drive credentials first.`);
    process.exit(1);
  }
  const store = unflatten(JSON.parse(fs.readFileSync(STORE, 'utf8'))) as Map<string, Map<string, StoredRecipe>>;
  const recipes = store.get('recipes');
  if (!recipes?.size) {
    console.error(`${STORE} has no recipes: was it written without the Drive credentials?`);
    process.exit(1);
  }
  return [...recipes.values()].filter((recipe) => recipe.rendered?.html);
}

const lines: string[] = [];
const say = (line = '') => lines.push(line);
const count = <T extends string>(map: Map<T, number>, key: T) => map.set(key, (map.get(key) ?? 0) + 1);
const top = (map: Map<string, number>, limit = 15) =>
  [...map].sort(([a, x], [b, y]) => y - x || a.localeCompare(b)).slice(0, limit);

const fillGaps = withLlm ? createGapFiller() : undefined;
if (withLlm && !process.env.ANTHROPIC_API_KEY) console.error('No ANTHROPIC_API_KEY: --with-llm uses cached answers only.');

const recipes = loadRecipes().filter((recipe) => !only || recipe.id === only);
if (only && recipes.length === 0) {
  console.error(`No recipe "${only}" in ${STORE}.`);
  process.exit(1);
}

const results: { recipe: StoredRecipe; result: GlanceResult }[] = [];
for (const recipe of recipes) {
  results.push({ recipe, result: await buildGlance(recipe.rendered!.html, recipe.data.title, { fillGaps }) });
}

if (only) {
  const { result } = results[0];
  say(`# ${recipes[0].data.title}`);
  say(result.glance ? `Table: yes (${result.source})` : `Table: no — ${result.reasons.join('; ')}`);
  say();
  say('## Steps');
  result.draft.doc.steps.forEach((step, index) => {
    const uses = step.uses.map(({ source, portion }) =>
      source.kind === 'ingredient'
        ? result.draft.doc.ingredients.find((i) => i.id === source.ingredientId)?.text + (portion ? ` [${portion}]` : '')
        : `(${source.outputId})`,
    );
    say(`${index + 1}. ${step.id} ${step.kind} "${step.label}" ← ${uses.join(' + ') || 'nothing'}` +
      (step.after?.length ? ` after ${step.after.join(', ')}` : '') +
      (step.outputs?.length ? ` → ${step.outputs.map((o) => o.id).join(', ')}` : ''));
    say(`   ${step.instruction}`);
  });
  say();
  say('## Gaps');
  for (const gap of result.draft.gaps) {
    const subject =
      gap.kind === 'where-used'
        ? `${gap.ingredientId} "${result.draft.doc.ingredients.find((i) => i.id === gap.ingredientId)?.text}"`
        : `${gap.stepId} "${gap.phrase}"`;
    say(`- ${gap.id} ${gap.kind} ${subject}: ${gap.options.map((o) => o.id).join(' | ')}`);
  }
  say();
  say('## Rule trace');
  for (const hit of result.draft.trace) say(`- ${hit.stepId} ${hit.rule}${hit.detail ? `: ${hit.detail}` : ''}`);
} else {
  const rulesAlone = results.filter(({ result }) => result.source === 'rules');
  const withAnswers = results.filter(({ result }) => result.source === 'rules+llm');
  const gapped = results.filter(({ result }) => result.draft.gaps.length > 0);
  const failedNoGaps = results.filter(({ result }) => !result.glance && result.draft.gaps.length === 0);
  const pct = (n: number) => `${Math.round((n / results.length) * 100)}%`;

  say(`Recipes: ${results.length}`);
  say(`Tables from the rules alone: ${rulesAlone.length} (${pct(rulesAlone.length)})`);
  say(`Recipes with gaps: ${gapped.length} (${pct(gapped.length)})`);
  if (withLlm) say(`  …given a table by filling gaps: ${withAnswers.length}`);
  say(`No gaps, but failed the check: ${failedNoGaps.length} (${pct(failedNoGaps.length)})`);
  say(`Tables in all: ${rulesAlone.length + withAnswers.length} (${pct(rulesAlone.length + withAnswers.length)})`);

  const gapKinds = new Map<string, number>();
  const gapPhrases = new Map<string, number>();
  const unmatched = new Map<string, number>();
  const reasons = new Map<string, number>();
  for (const { result } of results) {
    for (const gap of result.draft.gaps) {
      count(gapKinds, gap.kind);
      if (gap.kind === 'where-used') {
        count(unmatched, result.draft.doc.ingredients.find((i) => i.id === gap.ingredientId)!.text);
      } else {
        count(gapPhrases, `${gap.kind}: ${gap.phrase.toLowerCase()}`);
      }
    }
    if (!result.glance && result.draft.gaps.length === 0) {
      for (const reason of result.reasons) count(reasons, reason.replace(/"[^"]*"/g, '"…"'));
    }
  }
  say();
  say('Gaps by kind:');
  for (const [kind, n] of top(gapKinds)) say(`  ${n}  ${kind}`);
  say();
  say('Most common gap phrases:');
  for (const [phrase, n] of top(gapPhrases)) say(`  ${n}  ${phrase}`);
  say();
  say('Ingredients no rule placed (keys may need work):');
  for (const [text, n] of top(unmatched, 30)) say(`  ${n}  ${text}`);
  say();
  say('Why recipes without gaps failed:');
  for (const [reason, n] of top(reasons)) say(`  ${n}  ${reason}`);
  say();
  say('Per recipe:');
  for (const { recipe, result } of results) {
    const status = result.glance ? `table (${result.source})` : result.draft.gaps.length ? `${result.draft.gaps.length} gap(s)` : `fails: ${result.reasons[0]}`;
    say(`  ${recipe.id}: ${status}`);
  }
}

const report = lines.join('\n') + '\n';
if (out) {
  fs.writeFileSync(out, report);
  console.log(`Wrote ${out}`);
} else {
  process.stdout.write(report);
}
