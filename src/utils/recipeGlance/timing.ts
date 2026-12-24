/**
 * Values derived from a Recipe Glance document when it's shown, never stored in it: how long the
 * recipe takes, how much of that is hands-on, and the equipment it needs.
 */
import { stepAttention, type RecipeDocument } from './schema';
import { predecessors } from './validate';

export interface MinuteRange {
  min: number;
  max: number;
}

export interface GlanceTiming {
  /** The longest path through the steps: parallel branches overlap rather than add. */
  total: MinuteRange;
  /** Hands-on time: the sum of the active steps' durations, since the cook can only do one at a time. */
  active: MinuteRange;
  /** True when a step other than setup has no duration, so both are lower bounds. */
  partial: boolean;
}

export function recipeTiming(doc: RecipeDocument): GlanceTiming {
  const before = predecessors(doc);
  const byId = new Map(doc.steps.map((step) => [step.id, step]));
  const finish = new Map<string, MinuteRange>();
  const finishOf = (id: string): MinuteRange => {
    const known = finish.get(id);
    if (known) return known;
    const step = byId.get(id)!;
    let start: MinuteRange = { min: 0, max: 0 };
    for (const prev of before.get(id) ?? []) {
      const end = finishOf(prev);
      start = { min: Math.max(start.min, end.min), max: Math.max(start.max, end.max) };
    }
    const { min, max } = stepMinutes(step.duration);
    const end = { min: start.min + min, max: start.max + max };
    finish.set(id, end);
    return end;
  };

  let total: MinuteRange = { min: 0, max: 0 };
  let active: MinuteRange = { min: 0, max: 0 };
  for (const step of doc.steps) {
    const end = finishOf(step.id);
    total = { min: Math.max(total.min, end.min), max: Math.max(total.max, end.max) };
    if (stepAttention(step) === 'active') {
      const { min, max } = stepMinutes(step.duration);
      active = { min: active.min + min, max: active.max + max };
    }
  }
  const partial = doc.steps.some(
    (step) => step.kind !== 'setup' && step.duration?.minMinutes === undefined && step.duration?.maxMinutes === undefined,
  );
  return { total, active, partial };
}

function stepMinutes(duration: RecipeDocument['steps'][number]['duration']): MinuteRange {
  const min = duration?.minMinutes ?? duration?.maxMinutes ?? 0;
  const max = duration?.maxMinutes ?? duration?.minMinutes ?? 0;
  return { min, max };
}

/** Every step's equipment, without repeats (ignoring case), in the order it's first needed. */
export function recipeEquipment(doc: RecipeDocument): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const step of doc.steps) {
    for (const item of step.equipment ?? []) {
      const key = item.trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      result.push(item.trim());
    }
  }
  return result;
}

/**
 * "6 min", "45–55 min", "1 hr 10 min", "12 hr – 18 hr 40 min". When partial, only the low end is a
 * known bound: "at least 45 min".
 */
export function formatMinuteRange(range: MinuteRange, partial = false): string {
  const one = (minutes: number) => {
    const rounded = Math.round(minutes);
    const hours = Math.floor(rounded / 60);
    const rest = rounded % 60;
    if (hours === 0) return `${rest} min`;
    return rest === 0 ? `${hours} hr` : `${hours} hr ${rest} min`;
  };
  if (partial) return `at least ${one(range.min)}`;
  if (Math.round(range.min) === Math.round(range.max)) return one(range.min);
  return range.max < 60 ? `${Math.round(range.min)}–${one(range.max)}` : `${one(range.min)} – ${one(range.max)}`;
}
