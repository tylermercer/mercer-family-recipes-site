import { describe, it, expect } from 'vitest';
import { validateRecipeDocument, siteChecks } from './validate';
import { FIXTURES, fixture } from './fixtures';

describe('validateRecipeDocument', () => {
  it('accepts every upstream example', () => {
    expect(Object.keys(FIXTURES)).toHaveLength(10);
    for (const doc of Object.values(FIXTURES)) expect(validateRecipeDocument(doc).ok).toBe(true);
  });

  it('rejects a document of the wrong shape', () => {
    const result = validateRecipeDocument({ version: 'rgf/0-draft', meta: {}, ingredients: [], steps: [] });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors[0]).toMatch(/meta\.title/);
  });

  it('rejects duplicate ids, across kinds', () => {
    const doc = fixture('10-setup-prereq-whipped-cream');
    doc.steps[0].id = 'cream';
    const result = validateRecipeDocument(doc);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors).toContain('Duplicate id "cream" (step)');
  });

  it('rejects references that do not resolve', () => {
    const doc = fixture('02-wet-dry-merge-brownies');
    doc.steps[2].uses[0].source = { kind: 'ingredient', ingredientId: 'nope' };
    doc.steps[3].uses[0].source = { kind: 'output', outputId: 'out-nope' };
    doc.steps[7].after = ['s-nope'];
    const result = validateRecipeDocument(doc);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toEqual([
        'Step "s-melt" uses unknown ingredient "nope"',
        'Step "s-wet" uses unknown output "out-nope"',
        'Step "s-bake" comes after unknown step "s-nope"',
      ]);
    }
  });

  it('rejects a cycle through uses and after', () => {
    const doc = fixture('02-wet-dry-merge-brownies');
    doc.steps.find((step) => step.id === 's-melt')!.after = ['s-fold'];
    const result = validateRecipeDocument(doc);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors[0]).toMatch(/^Steps form a cycle: /);
  });

  it('rejects a duration whose minimum is over its maximum', () => {
    const doc = fixture('02-wet-dry-merge-brownies');
    doc.steps[7].duration = { raw: '40–30 min', minMinutes: 40, maxMinutes: 30 };
    expect(validateRecipeDocument(doc).ok).toBe(false);
  });
});

describe('siteChecks', () => {
  it('passes a recipe with several steps that uses every ingredient', () => {
    expect(siteChecks(fixture('02-wet-dry-merge-brownies'))).toEqual([]);
  });

  it('fails a one-step recipe', () => {
    expect(siteChecks(fixture('01-linear-vinaigrette'))).toEqual(['Fewer than two steps use anything']);
  });

  it('fails when an ingredient is never used', () => {
    const doc = fixture('03-sauce-and-main');
    doc.ingredients.push({ id: 'lemon', text: '1 lemon' });
    expect(siteChecks(doc)).toEqual(['No step uses ingredient "1 lemon"']);
  });
});
