/**
 * Lays out a checked Recipe Glance document as a tabular recipe: ingredient uses down the left,
 * steps as blocks to the right spanning the rows of every ingredient that flows into them.
 *
 * - Rows are ingredient *uses*, so a divided ingredient gets a row per portion.
 * - A step's column is one more than the deepest step it uses, so independent steps at the same
 *   depth share a column ("melt" and the dry "mix" in the brownies example).
 * - Each step's rows must be contiguous. The doc's order is tried first, then a search for the
 *   closest order that works. When none does, there's no table: the layout never draws a span
 *   over a row that doesn't belong to it.
 * - Setup steps that use nothing (preheat, grease the pan) don't take rows; they're returned as
 *   prerequisites, listed above the table.
 * - Each block extends right until the column of the step that uses it, and each ingredient's
 *   band runs until the step that consumes it.
 */
import type { RecipeDocument, Step } from './schema';

export interface GlanceRow {
  useId: string;
  ingredientId: string;
  text: string;
  portion?: string;
  notes?: string[];
}

interface CellBase {
  row: number;
  col: number;
  rowSpan: number;
  colSpan: number;
}

export type GlanceCell =
  | (CellBase & { kind: 'ingredient'; rowIndex: number })
  | (CellBase & { kind: 'band'; rowIndex: number })
  | (CellBase & { kind: 'step'; stepId: string; depth: number });

export interface GlanceLayout {
  rows: GlanceRow[];
  /** Columns including the ingredient column (column 0). */
  columnCount: number;
  /** Every cell, in row order and then column order. Positions no cell covers are empty. */
  cells: GlanceCell[];
  /** Setup steps that use nothing, in the doc's order. */
  prerequisites: Step[];
}

export type LayoutResult = { ok: true; layout: GlanceLayout } | { ok: false; reason: string };

/** Gives up on the row-order search after this many tries, so a pathological recipe can't stall a build. */
const SEARCH_BUDGET = 200_000;

export function layoutRecipe(doc: RecipeDocument): LayoutResult {
  const prerequisites = doc.steps.filter((step) => step.kind === 'setup' && step.uses.length === 0);
  const tableSteps = doc.steps.filter((step) => !prerequisites.includes(step));
  const ingredientsById = new Map(doc.ingredients.map((ingredient) => [ingredient.id, ingredient]));

  // Rows: each ingredient's uses, in ingredient order and then step order.
  const rowsByIngredient = new Map<string, GlanceRow[]>();
  for (const step of tableSteps) {
    for (const use of step.uses) {
      if (use.source.kind !== 'ingredient') continue;
      const ingredient = ingredientsById.get(use.source.ingredientId);
      if (!ingredient) return { ok: false, reason: `Unknown ingredient "${use.source.ingredientId}"` };
      const row: GlanceRow = {
        useId: use.id,
        ingredientId: ingredient.id,
        text: ingredient.text,
        portion: use.portion,
        notes: ingredient.notes,
      };
      rowsByIngredient.set(ingredient.id, [...(rowsByIngredient.get(ingredient.id) ?? []), row]);
    }
  }
  const docRows = doc.ingredients.flatMap((ingredient) => rowsByIngredient.get(ingredient.id) ?? []);
  if (docRows.length === 0) return { ok: false, reason: 'No step uses an ingredient' };
  const rowIndexOfUse = new Map(docRows.map((row, index) => [row.useId, index]));

  // Which step makes each output, and which rows flow into each step.
  const producerOf = new Map<string, Step>();
  for (const step of tableSteps) {
    for (const output of step.outputs ?? []) producerOf.set(output.id, step);
  }
  const leaves = new Map<string, Set<number>>();
  const depth = new Map<string, number>();
  const resolving = new Set<string>();
  const resolve = (step: Step): boolean => {
    if (leaves.has(step.id)) return true;
    if (resolving.has(step.id)) return false;
    resolving.add(step.id);
    const rows = new Set<number>();
    let level = 1;
    for (const use of step.uses) {
      if (use.source.kind === 'ingredient') {
        rows.add(rowIndexOfUse.get(use.id)!);
      } else {
        const producer = producerOf.get(use.source.outputId);
        if (!producer || !resolve(producer)) return false;
        for (const row of leaves.get(producer.id)!) rows.add(row);
        level = Math.max(level, depth.get(producer.id)! + 1);
      }
    }
    resolving.delete(step.id);
    leaves.set(step.id, rows);
    depth.set(step.id, level);
    return true;
  };
  for (const step of tableSteps) {
    if (!resolve(step)) return { ok: false, reason: `Step "${step.id}" uses an output no table step makes` };
    if (leaves.get(step.id)!.size === 0) return { ok: false, reason: `Step "${step.id}" uses nothing` };
  }

  const order = contiguousOrder(
    docRows.length,
    tableSteps.map((step) => leaves.get(step.id)!),
  );
  if (!order) return { ok: false, reason: 'No row order keeps every step’s ingredients together' };
  const positionOf = new Map(order.map((rowIndex, position) => [rowIndex, position]));

  // How far right each node reaches: up to the column of the first step that uses it.
  const consumerColumns = new Map<string, number[]>();
  const addConsumer = (key: string, col: number) =>
    consumerColumns.set(key, [...(consumerColumns.get(key) ?? []), col]);
  for (const step of tableSteps) {
    const col = depth.get(step.id)!;
    for (const use of step.uses) {
      if (use.source.kind === 'ingredient') addConsumer(`use:${use.id}`, col);
      else addConsumer(`step:${producerOf.get(use.source.outputId)!.id}`, col);
    }
  }
  const reach = (key: string, from: number) => {
    const cols = consumerColumns.get(key);
    return cols ? Math.max(from, Math.min(...cols) - 1) : from;
  };

  const cells: GlanceCell[] = [];
  for (const row of docRows) {
    const rowIndex = rowIndexOfUse.get(row.useId)!;
    const position = positionOf.get(rowIndex)!;
    cells.push({ kind: 'ingredient', rowIndex, row: position, col: 0, rowSpan: 1, colSpan: 1 });
    const end = reach(`use:${row.useId}`, 0);
    if (end >= 1) cells.push({ kind: 'band', rowIndex, row: position, col: 1, rowSpan: 1, colSpan: end });
  }
  for (const step of tableSteps) {
    const positions = [...leaves.get(step.id)!].map((rowIndex) => positionOf.get(rowIndex)!);
    const top = Math.min(...positions);
    const col = depth.get(step.id)!;
    cells.push({
      kind: 'step',
      stepId: step.id,
      depth: col,
      row: top,
      col,
      rowSpan: positions.length,
      colSpan: reach(`step:${step.id}`, col) - col + 1,
    });
  }

  const columnCount = Math.max(...cells.map((cell) => cell.col + cell.colSpan));
  const overlap = findOverlap(cells, order.length, columnCount);
  if (overlap) return { ok: false, reason: overlap };

  cells.sort((a, b) => a.row - b.row || a.col - b.col);
  return {
    ok: true,
    layout: { rows: order.map((rowIndex) => docRows[rowIndex]), columnCount, cells, prerequisites },
  };
}

function findOverlap(cells: GlanceCell[], rowCount: number, columnCount: number): string | undefined {
  const grid: (GlanceCell | undefined)[][] = Array.from({ length: rowCount }, () => Array(columnCount));
  for (const cell of cells) {
    for (let r = cell.row; r < cell.row + cell.rowSpan; r++) {
      for (let c = cell.col; c < cell.col + cell.colSpan; c++) {
        if (grid[r][c]) return 'Two blocks would cover the same cell';
        grid[r][c] = cell;
      }
    }
  }
  return undefined;
}

/**
 * An order of `count` rows in which every set's rows are next to each other, keeping as close to
 * the original order as the search finds first. Rows that belong to exactly the same sets move as
 * one block, which keeps the search small. Undefined if there's no such order, or the search ran
 * out of budget.
 */
export function contiguousOrder(count: number, sets: Set<number>[]): number[] | undefined {
  // Group rows by membership, in order of their first row.
  const blocks: number[][] = [];
  const blockOf = new Map<string, number>();
  for (let row = 0; row < count; row++) {
    const key = sets.map((set) => (set.has(row) ? '1' : '0')).join('');
    if (!blockOf.has(key)) {
      blockOf.set(key, blocks.length);
      blocks.push([]);
    }
    blocks[blockOf.get(key)!].push(row);
  }
  const blockSets = sets
    .map((set) => {
      const members = new Set<number>();
      blocks.forEach((rows, index) => {
        if (set.has(rows[0])) members.add(index);
      });
      return members;
    })
    .filter((members) => members.size > 1);

  const placed: number[] = [];
  const used = new Set<number>();
  const placedCount = blockSets.map(() => 0);
  let budget = SEARCH_BUDGET;

  const search = (): boolean => {
    if (placed.length === blocks.length) return true;
    for (let block = 0; block < blocks.length; block++) {
      if (used.has(block)) continue;
      if (--budget < 0) return false;
      // Placing this block must not break a set that's started but not finished.
      let fits = true;
      for (let s = 0; s < blockSets.length; s++) {
        const started = placedCount[s] > 0 && placedCount[s] < blockSets[s].size;
        if (started && !blockSets[s].has(block)) {
          fits = false;
          break;
        }
      }
      if (!fits) continue;
      used.add(block);
      placed.push(block);
      blockSets.forEach((members, s) => {
        if (members.has(block)) placedCount[s]++;
      });
      if (search()) return true;
      blockSets.forEach((members, s) => {
        if (members.has(block)) placedCount[s]--;
      });
      placed.pop();
      used.delete(block);
    }
    return false;
  };

  return search() ? placed.flatMap((block) => blocks[block]) : undefined;
}
