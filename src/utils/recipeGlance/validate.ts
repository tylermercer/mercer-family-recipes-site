/**
 * Checks a Recipe Glance document. `validateRecipeDocument` enforces the format's own invariants
 * (the spec's "Validation" section); `siteChecks` adds this site's stricter rules for showing a
 * table. A document that fails either gets no table.
 */
import { recipeDocumentSchema, type RecipeDocument } from './schema';

export type ValidationResult =
  | { ok: true; doc: RecipeDocument }
  | { ok: false; errors: string[] };

/** The format's invariants: shape, unique ids, references resolve, one producer each, no cycles. */
export function validateRecipeDocument(input: unknown): ValidationResult {
  const parsed = recipeDocumentSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`),
    };
  }
  const doc = parsed.data;
  const errors: string[] = [];

  // Ids share one namespace, so a reference can't be read two ways.
  const seen = new Set<string>();
  const claim = (id: string, what: string) => {
    if (seen.has(id)) errors.push(`Duplicate id "${id}" (${what})`);
    seen.add(id);
  };
  const ingredientIds = new Set<string>();
  const stepIds = new Set<string>();
  const producerOf = new Map<string, string>();

  for (const ingredient of doc.ingredients) {
    claim(ingredient.id, 'ingredient');
    ingredientIds.add(ingredient.id);
  }
  for (const step of doc.steps) {
    claim(step.id, 'step');
    stepIds.add(step.id);
    for (const use of step.uses) claim(use.id, `use in step "${step.id}"`);
    for (const output of step.outputs ?? []) {
      claim(output.id, `output of step "${step.id}"`);
      producerOf.set(output.id, step.id);
    }
  }

  for (const step of doc.steps) {
    for (const use of step.uses) {
      if (use.source.kind === 'ingredient' && !ingredientIds.has(use.source.ingredientId)) {
        errors.push(`Step "${step.id}" uses unknown ingredient "${use.source.ingredientId}"`);
      }
      if (use.source.kind === 'output' && !producerOf.has(use.source.outputId)) {
        errors.push(`Step "${step.id}" uses unknown output "${use.source.outputId}"`);
      }
      if (use.source.kind === 'output' && producerOf.get(use.source.outputId) === step.id) {
        errors.push(`Step "${step.id}" uses its own output "${use.source.outputId}"`);
      }
    }
    for (const id of step.after ?? []) {
      if (!stepIds.has(id)) errors.push(`Step "${step.id}" comes after unknown step "${id}"`);
      if (id === step.id) errors.push(`Step "${step.id}" comes after itself`);
    }
    const { duration } = step;
    if (
      duration?.minMinutes !== undefined &&
      duration.maxMinutes !== undefined &&
      duration.minMinutes > duration.maxMinutes
    ) {
      errors.push(`Step "${step.id}" has a duration whose minimum is over its maximum`);
    }
  }

  if (errors.length === 0) {
    const cycle = findCycle(doc);
    if (cycle) errors.push(`Steps form a cycle: ${cycle.join(' → ')}`);
  }

  return errors.length ? { ok: false, errors } : { ok: true, doc };
}

/** Each step's direct predecessors, through both uses and `after`. */
export function predecessors(doc: RecipeDocument): Map<string, string[]> {
  const producerOf = new Map<string, string>();
  for (const step of doc.steps) {
    for (const output of step.outputs ?? []) producerOf.set(output.id, step.id);
  }
  const result = new Map<string, string[]>();
  for (const step of doc.steps) {
    const before = new Set<string>(step.after ?? []);
    for (const use of step.uses) {
      if (use.source.kind === 'output') {
        const producer = producerOf.get(use.source.outputId);
        if (producer) before.add(producer);
      }
    }
    result.set(step.id, [...before]);
  }
  return result;
}

function findCycle(doc: RecipeDocument): string[] | undefined {
  const before = predecessors(doc);
  const state = new Map<string, 'visiting' | 'done'>();
  const path: string[] = [];
  const visit = (id: string): string[] | undefined => {
    if (state.get(id) === 'done') return undefined;
    if (state.get(id) === 'visiting') return [...path.slice(path.indexOf(id)), id];
    state.set(id, 'visiting');
    path.push(id);
    for (const prev of before.get(id) ?? []) {
      const cycle = visit(prev);
      if (cycle) return cycle;
    }
    path.pop();
    state.set(id, 'done');
    return undefined;
  };
  for (const step of doc.steps) {
    const cycle = visit(step.id);
    if (cycle) return cycle;
  }
  return undefined;
}

/**
 * This site's rules for showing a table, on a document that passed `validateRecipeDocument`:
 * every ingredient is used, and there are at least two steps that transform something, since a
 * one-step recipe isn't worth a table. Returns the reasons it fails, or an empty list.
 */
export function siteChecks(doc: RecipeDocument): string[] {
  const errors: string[] = [];
  const used = new Set<string>();
  for (const step of doc.steps) {
    for (const use of step.uses) {
      if (use.source.kind === 'ingredient') used.add(use.source.ingredientId);
    }
  }
  for (const ingredient of doc.ingredients) {
    if (!used.has(ingredient.id)) errors.push(`No step uses ingredient "${ingredient.text}"`);
  }
  const working = doc.steps.filter((step) => step.kind !== 'setup' && step.uses.length > 0);
  if (working.length < 2) errors.push('Fewer than two steps use anything');
  return errors;
}
