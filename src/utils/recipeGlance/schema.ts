/**
 * The Recipe Glance Format (`rgf/0-draft`): a recipe as a graph of steps, the ingredients and
 * earlier results each step uses, and the steps that must merely happen first. The spec is
 * https://github.com/lurnake/recipe-glance-open-source/blob/main/docs/format.md; this is the site's
 * own copy of its shape, so a later version of the format is a deliberate change here.
 *
 * The schema checks shape only. The graph's invariants (ids resolve, no cycles, ...) are in
 * validate.ts.
 */
import { z } from 'astro/zod';

export const RGF_VERSION = 'rgf/0-draft';

export const metaSchema = z.object({
  title: z.string(),
  servings: z.string().optional(),
  source: z.string().optional(),
  notes: z.string().optional(),
});

export const ingredientSchema = z.object({
  id: z.string().min(1),
  /** The doc's own line, quantity included. Authoritative. */
  text: z.string(),
  /** Tags such as "to taste", "optional", "divided". */
  notes: z.array(z.string()).optional(),
});

export const materialUseSchema = z.object({
  id: z.string().min(1),
  source: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('ingredient'), ingredientId: z.string() }),
    z.object({ kind: z.literal('output'), outputId: z.string() }),
  ]),
  /** Which part of a divided ingredient or output this use takes, e.g. "3/4 cup for dough". */
  portion: z.string().optional(),
});

export const stepOutputSchema = z.object({
  id: z.string().min(1),
  name: z.string().optional(),
});

export const durationSchema = z.object({
  raw: z.string(),
  minMinutes: z.number().nonnegative().optional(),
  maxMinutes: z.number().nonnegative().optional(),
});

export const temperatureSchema = z.object({
  raw: z.string(),
  value: z.number().optional(),
  unit: z.string().optional(),
});

export const stepKinds = ['setup', 'transform', 'wait', 'serve'] as const;

export const stepSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(stepKinds),
  /** One atomic action, in the source's words. */
  instruction: z.string(),
  /** A short verb phrase for the table cell ("bake", not "bake 350°F 30 min"). */
  label: z.string().optional(),
  uses: z.array(materialUseSchema),
  /** Steps that must finish first but aren't consumed (preheat, grease the pan). */
  after: z.array(z.string()).optional(),
  outputs: z.array(stepOutputSchema).optional(),
  duration: durationSchema.optional(),
  temperature: temperatureSchema.optional(),
  doneness: z.string().optional(),
  /** Defaults to passive for wait steps and active otherwise. */
  attention: z.enum(['active', 'passive']).optional(),
  equipment: z.array(z.string()).optional(),
});

export const parseWarningSchema = z.object({
  code: z.string(),
  message: z.string(),
  subjectIds: z.array(z.string()).optional(),
});

export const recipeDocumentSchema = z.object({
  version: z.literal(RGF_VERSION),
  meta: metaSchema,
  ingredients: z.array(ingredientSchema),
  steps: z.array(stepSchema),
  warnings: z.array(parseWarningSchema).optional(),
});

export type RecipeDocument = z.infer<typeof recipeDocumentSchema>;
export type Ingredient = z.infer<typeof ingredientSchema>;
export type Step = z.infer<typeof stepSchema>;
export type MaterialUse = z.infer<typeof materialUseSchema>;
export type StepOutput = z.infer<typeof stepOutputSchema>;
export type Duration = z.infer<typeof durationSchema>;
export type Temperature = z.infer<typeof temperatureSchema>;
export type ParseWarning = z.infer<typeof parseWarningSchema>;

/** Whether the cook can walk away during a step. */
export function stepAttention(step: Step): 'active' | 'passive' {
  return step.attention ?? (step.kind === 'wait' ? 'passive' : 'active');
}

/** How a recipe's glance graph was built: by the rules alone, with an LLM filling gaps, or by hand. */
export const GLANCE_SOURCES = ['rules', 'rules+llm', 'override'] as const;
export type GlanceSource = (typeof GLANCE_SOURCES)[number];
