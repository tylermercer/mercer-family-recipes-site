/** The upstream example recipes (see fixtures/README.md), checked, by file name. For tests and the sample page. */
import { validateRecipeDocument } from './validate';
import type { RecipeDocument } from './schema';

const files = import.meta.glob<{ default: unknown }>('./fixtures/*.json', { eager: true });

export const FIXTURES: Record<string, RecipeDocument> = Object.fromEntries(
  Object.entries(files).map(([path, module]) => {
    const name = path.replace(/^.*\//, '').replace(/\.json$/, '');
    const result = validateRecipeDocument(module.default);
    if (!result.ok) throw new Error(`Fixture ${name} is invalid: ${result.errors.join('; ')}`);
    return [name, result.doc];
  }),
);

export function fixture(name: string): RecipeDocument {
  const doc = FIXTURES[name];
  if (!doc) throw new Error(`No fixture named ${name}`);
  // A copy, so tests can change it freely.
  return structuredClone(doc);
}
