import { describe, it, expect } from 'vitest';
import { layoutRecipe, contiguousOrder, type GlanceLayout } from './layout';
import { fixture } from './fixtures';
import type { RecipeDocument } from './schema';

/** The layout as rows of text: each cell's label repeated across every position it covers. */
function grid(doc: RecipeDocument, layout: GlanceLayout): string[] {
  const rows = layout.rows.map(() => Array<string>(layout.columnCount).fill('.'));
  for (const cell of layout.cells) {
    const label =
      cell.kind === 'ingredient'
        ? layout.rows[cell.row].ingredientId + (layout.rows[cell.row].portion ? '*' : '')
        : cell.kind === 'band'
          ? '-'
          : doc.steps.find((step) => step.id === cell.stepId)!.id;
    for (let r = cell.row; r < cell.row + cell.rowSpan; r++) {
      for (let c = cell.col; c < cell.col + cell.colSpan; c++) rows[r][c] = label;
    }
  }
  return rows.map((row) => row.join(' | '));
}

function laidOut(name: string) {
  const doc = fixture(name);
  const result = layoutRecipe(doc);
  if (!result.ok) throw new Error(result.reason);
  return { doc, layout: result.layout };
}

describe('layoutRecipe', () => {
  it('draws the brownies: two branches packed into the first column, merging at fold', () => {
    const { doc, layout } = laidOut('02-wet-dry-merge-brownies');
    expect(grid(doc, layout)).toEqual([
      'butter | s-melt | s-wet | s-eggs | s-fold | s-bake',
      'sugar | - | s-wet | s-eggs | s-fold | s-bake',
      'vanilla | - | s-wet | s-eggs | s-fold | s-bake',
      'espresso | - | s-wet | s-eggs | s-fold | s-bake',
      'eggs | - | - | s-eggs | s-fold | s-bake',
      'flour | s-dry | s-dry | s-dry | s-fold | s-bake',
      'cocoa | s-dry | s-dry | s-dry | s-fold | s-bake',
      'soda | s-dry | s-dry | s-dry | s-fold | s-bake',
      'salt | s-dry | s-dry | s-dry | s-fold | s-bake',
    ]);
    expect(layout.prerequisites.map((step) => step.id)).toEqual(['s-pan', 's-heat']);
  });

  it('gives a divided ingredient a row per portion', () => {
    const { layout } = laidOut('04-divided-sugar-cookies');
    expect(layout.rows.filter((row) => row.ingredientId === 'sugar').map((row) => row.portion)).toEqual([
      '3/4 cup for dough',
      'remaining 1/4 cup for coating',
    ]);
  });

  it('reorders rows when the doc’s order splits a step’s ingredients', () => {
    const { doc, layout } = laidOut('04-divided-sugar-cookies');
    expect(grid(doc, layout)).toEqual([
      'butter | cream | egg-in | dry | roll | bake',
      'sugar* | cream | egg-in | dry | roll | bake',
      'egg | - | egg-in | dry | roll | bake',
      'flour | - | - | dry | roll | bake',
      'baking_powder | - | - | dry | roll | bake',
      'salt | - | - | dry | roll | bake',
      'sugar* | - | - | - | roll | bake',
    ]);
  });

  it('lets one step’s outputs feed two later steps', () => {
    const { doc, layout } = laidOut('03-sauce-and-main');
    expect(grid(doc, layout)).toEqual([
      'chicken | season | sear | sauce | plate',
      'salt | season | sear | sauce | plate',
      'pepper | season | sear | sauce | plate',
      'oil | - | sear | sauce | plate',
      'shallot | - | - | sauce | plate',
      'wine | - | - | sauce | plate',
      'butter | - | - | sauce | plate',
    ]);
  });

  it('keeps a setup step that uses an ingredient in the table', () => {
    const { doc, layout } = laidOut('05-parallel-wait-bread');
    expect(grid(doc, layout)).toEqual([
      'flour | mix | proof | bake',
      'yeast | mix | proof | bake',
      'salt | mix | proof | bake',
      'water | mix | proof | bake',
      'oil | oil-pan | . | .',
    ]);
    expect(layout.prerequisites.map((step) => step.id)).toEqual(['heat']);
  });

  it('draws three components merging at assembly', () => {
    const { doc, layout } = laidOut('06-multi-component-cake');
    expect(grid(doc, layout).map((row) => row.split(' | ').at(-1))).toEqual(Array(12).fill('assemble'));
  });

  it('finds no table for merges that cross (example 09)', () => {
    const result = layoutRecipe(fixture('09-noncontiguous-card-fallback'));
    expect(result).toEqual({ ok: false, reason: 'No row order keeps every step’s ingredients together' });
  });
});

describe('contiguousOrder', () => {
  it('keeps the original order when it already works', () => {
    expect(contiguousOrder(4, [new Set([0, 1]), new Set([2, 3])])).toEqual([0, 1, 2, 3]);
  });

  it('moves rows to keep each set together', () => {
    expect(contiguousOrder(4, [new Set([0, 2]), new Set([1, 3])])).toEqual([0, 2, 1, 3]);
  });

  it('handles nested sets', () => {
    expect(contiguousOrder(5, [new Set([0, 4]), new Set([0, 4, 2]), new Set([0, 1, 2, 3, 4])])).toEqual([
      0, 4, 2, 1, 3,
    ]);
  });

  it('returns undefined when no order works', () => {
    expect(contiguousOrder(4, [new Set([0, 2]), new Set([1, 3]), new Set([0, 1]), new Set([2, 3])])).toBeUndefined();
  });
});
