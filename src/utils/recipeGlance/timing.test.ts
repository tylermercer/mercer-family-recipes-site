import { describe, it, expect } from 'vitest';
import { recipeTiming, recipeEquipment, formatMinuteRange } from './timing';
import { fixture } from './fixtures';

describe('recipeTiming', () => {
  it('matches the brownies worked example: preheat overlaps the mixing', () => {
    expect(recipeTiming(fixture('02-wet-dry-merge-brownies'))).toEqual({
      total: { min: 45, max: 55 },
      active: { min: 6, max: 6 },
      partial: false,
    });
  });

  it('marks totals partial when a step has no duration', () => {
    expect(recipeTiming(fixture('03-sauce-and-main')).partial).toBe(true);
  });

  it('counts a long wait in the total but not the hands-on time', () => {
    const timing = recipeTiming(fixture('05-parallel-wait-bread'));
    expect(timing.total).toEqual({ min: 755, max: 1120 });
    expect(timing.active).toEqual({ min: 0, max: 0 });
  });
});

describe('recipeEquipment', () => {
  it('lists equipment once, in first-use order', () => {
    expect(recipeEquipment(fixture('02-wet-dry-merge-brownies'))).toEqual([
      '8x8-in pan',
      'oven',
      'small saucepan',
      'large bowl',
      'whisk',
      'medium bowl',
    ]);
  });
});

describe('formatMinuteRange', () => {
  it.each([
    [{ min: 6, max: 6 }, false, '6 min'],
    [{ min: 45, max: 55 }, false, '45–55 min'],
    [{ min: 70, max: 70 }, false, '1 hr 10 min'],
    [{ min: 120, max: 120 }, false, '2 hr'],
    [{ min: 755, max: 1120 }, false, '12 hr 35 min – 18 hr 40 min'],
    [{ min: 45, max: 55 }, true, 'at least 45 min'],
  ])('formats %o (partial: %s) as %s', (range, partial, text) => {
    expect(formatMinuteRange(range, partial)).toBe(text);
  });
});
