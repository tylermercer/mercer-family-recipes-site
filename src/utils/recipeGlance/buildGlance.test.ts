// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import { buildGlance, checkGlance } from './buildGlance';
import { fixture } from './fixtures';

const INGREDIENTS = '<h2>Ingredients</h2><ul class="contains-task-list">' +
  '<li class="task-list-item"><input type="checkbox" disabled> 1 lb. pasta</li>' +
  '<li class="task-list-item"><input type="checkbox" disabled> 1 jar sauce</li>' +
  '<li class="task-list-item"><input type="checkbox" disabled> Parmesan</li></ul>';

describe('buildGlance', () => {
  it('builds a graph from the rules alone', async () => {
    const result = await buildGlance(`${INGREDIENTS}<ol><li>Boil pasta.</li><li>Toss with sauce and Parmesan.</li></ol>`, 'Pasta');
    expect(result.source).toBe('rules');
    expect(result.glance?.steps).toHaveLength(2);
    expect(result.askedForGaps).toBe(false);
  });

  it('has no graph when there are gaps and no gap filler', async () => {
    const result = await buildGlance(`${INGREDIENTS}<ol><li>Boil pasta.</li><li>Toss with sauce.</li></ol>`, 'Pasta');
    expect(result.glance).toBeUndefined();
    expect(result.reasons).toEqual(['1 gap(s), and no gap filler']);
  });

  it('fills gaps with the gap filler', async () => {
    const fillGaps = vi.fn(async ({ draft }) => ({ [draft.gaps[0].id]: draft.doc.steps[1].id }));
    const result = await buildGlance(`${INGREDIENTS}<ol><li>Boil pasta.</li><li>Toss with sauce.</li></ol>`, 'Pasta', { fillGaps });
    expect(result.source).toBe('rules+llm');
    expect(result.glance).toBeDefined();
    expect(fillGaps.mock.calls[0][0].recipeText).toContain('Toss with sauce.');
  });

  it('has no graph when the gap filler can’t tell', async () => {
    const fillGaps = async () => ({});
    const result = await buildGlance(`${INGREDIENTS}<ol><li>Boil pasta.</li><li>Toss with sauce.</li></ol>`, 'Pasta', { fillGaps });
    expect(result.glance).toBeUndefined();
    expect(result.reasons[0]).toMatch(/wasn't answered/);
  });
});

describe('checkGlance', () => {
  it('passes a good graph and gives the first reason a bad one fails', () => {
    expect(checkGlance(fixture('02-wet-dry-merge-brownies'))).toEqual([]);
    expect(checkGlance(fixture('01-linear-vinaigrette'))).toEqual(['Fewer than two steps use anything']);
    expect(checkGlance(fixture('09-noncontiguous-card-fallback'))).toEqual([
      'No row order keeps every step’s ingredients together',
    ]);
  });
});
