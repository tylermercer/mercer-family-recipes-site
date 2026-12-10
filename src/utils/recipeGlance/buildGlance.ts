/**
 * Builds a recipe's glance graph at build time (design-docs/2026-12-10-recipe-glance-tables.md):
 * the rules make a draft (parseRecipe.ts); if it has gaps, an optional gap filler answers them
 * (fillGaps.ts); then the result must pass the format's invariants, this site's checks and the
 * layout. Anything that fails gets no graph, and its page has no table.
 */
import { JSDOM } from 'jsdom';
import { applyAnswers, fragmentText, parseRecipe, type GlanceDraft } from './parseRecipe';
import { siteChecks, validateRecipeDocument } from './validate';
import { layoutRecipe } from './layout';
import type { GlanceSource, RecipeDocument } from './schema';

export interface GapFillInput {
  title: string;
  /** The recipe as plain text, the way the page shows it. */
  recipeText: string;
  draft: GlanceDraft;
}

/** Answers a draft's gaps, keyed by gap id; undefined when it can't (no key, an error). */
export type GapFiller = (input: GapFillInput) => Promise<Record<string, string> | undefined>;

export interface GlanceResult {
  glance?: RecipeDocument;
  source?: GlanceSource;
  draft: GlanceDraft;
  /** Why there's no graph, when there isn't. */
  reasons: string[];
  /** Whether the gap filler was asked. */
  askedForGaps: boolean;
}

export async function buildGlance(
  html: string,
  title: string,
  options: { fillGaps?: GapFiller } = {},
): Promise<GlanceResult> {
  const { document } = new JSDOM(`<!doctype html><body><div>${html}</div></body>`).window;
  const root = document.body.firstElementChild!;
  const draft = parseRecipe(root, title);

  let doc = draft.doc;
  let source: GlanceSource = 'rules';
  let askedForGaps = false;
  if (draft.gaps.length) {
    if (!options.fillGaps) return { draft, reasons: [`${draft.gaps.length} gap(s), and no gap filler`], askedForGaps };
    askedForGaps = true;
    const answers = await options.fillGaps({ title, recipeText: fragmentText(root), draft });
    if (!answers) return { draft, reasons: ['The gap filler gave no answers'], askedForGaps };
    const applied = applyAnswers(draft, answers);
    if (!applied.ok) {
      return { draft, reasons: applied.open.map((gap) => `Gap ${gap.id} (${gap.kind}) wasn't answered`), askedForGaps };
    }
    doc = applied.doc;
    source = 'rules+llm';
  }

  const reasons = checkGlance(doc);
  return reasons.length ? { draft, reasons, askedForGaps } : { glance: doc, source, draft, reasons, askedForGaps };
}

/** Why a finished graph can't be shown: the format's invariants, this site's checks, then the layout. */
export function checkGlance(doc: RecipeDocument): string[] {
  const valid = validateRecipeDocument(doc);
  if (!valid.ok) return valid.errors;
  const site = siteChecks(valid.doc);
  if (site.length) return site;
  const layout = layoutRecipe(valid.doc);
  return layout.ok ? [] : [layout.reason];
}
