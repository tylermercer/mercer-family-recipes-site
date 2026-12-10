/**
 * Stage 1 of building a recipe's glance graph (design-docs/2026-12-10-recipe-glance-tables.md §6):
 * deterministic rules that turn a rendered recipe into a draft Recipe Glance document, plus the
 * gaps the rules couldn't settle. A gap is never guessed: it's a multiple-choice question for
 * stage 2 (fillGaps.ts), and without an answer the recipe gets no table.
 *
 * The rules run on each step sentence in order:
 * - Notes ("Serves 6", nutrition, "Enjoy!") are dropped.
 * - Setup ("Preheat oven", "Grease a pan") becomes a setup step that the next bake or pan step
 *   waits for.
 * - Ingredients the sentence names are used, matched by ingredientKeys.ts. Counting phrases ("the
 *   first six ingredients", "everything") use ingredients by position or all those left.
 * - A sentence that opens with a container ("In a small bowl, ...") or "Meanwhile" starts a new
 *   branch. Otherwise each step also uses the step before's result: the chain default.
 * - Named results ("the chicken mixture", "the dry ingredients") resolve to the one earlier result
 *   that fits, which merges two branches.
 * - A sentence that adds nothing (no ingredients, time or temperature: "Mix well.") joins the
 *   step before it, if they're in the same list item or paragraph line.
 */
import { recipeSteps, sentenceChunks } from '@utils/recipeSteps';
import { parseDurations } from '@utils/parseDurations';
import { ingredientKeys, normalizeText, singular } from './ingredientKeys';
import { RGF_VERSION, type Ingredient, type MaterialUse, type RecipeDocument, type Step } from './schema';

export interface GapOption {
  id: string;
  /** What the option is, for the question: "the result of step 2 (combine the first six ingredients)". */
  description: string;
}

export type Gap =
  | { id: string; kind: 'which-output'; stepId: string; phrase: string; options: GapOption[] }
  | { id: string; kind: 'ambiguous-ingredient'; stepId: string; phrase: string; options: GapOption[] }
  | { id: string; kind: 'where-used'; ingredientId: string; options: GapOption[] };

/** Which rule made each link, for the coverage report. */
export interface RuleHit {
  stepId: string;
  rule: string;
  detail?: string;
}

export interface GlanceDraft {
  doc: RecipeDocument;
  gaps: Gap[];
  trace: RuleHit[];
  /** Which step makes each output, including outputs dropped from the doc because nothing used them. */
  outputOwners: Record<string, string>;
}

const ELEMENT_NODE = 1;
const TEXT_NODE = 3;

const NUMBER_WORDS: Record<string, number> = {
  two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
};

const NOTE = /^(?:serves|serving|servings|makes|yields?|per\b|source|see original|notes?\b|nutrition|calories|recipe (?:from|by)|adapted from|from\b|tip\b|enjoy|yum|gather\b)|\bcalories\b|^serve\W*$/i;
/** Sentences that explain rather than instruct ("This will take 2 minutes.", "If not, ..."). */
const COMMENTARY = /^(?:this|it|they|these|that|there|at first|at this point|if|do not|don't|you|i|we|my|can|may|leftovers?|be (?:sure|careful)|make sure|depending|best|note|the \w+ will|it's|it’s|they're|you'll)\b/i;
const PREHEAT = /^(?:first,?\s*)?(?:pre-?heat|heat the oven|set (?:the )?oven|turn (?:on )?(?:the )?oven)\b/i;
const PAN_SETUP = /^(?:first,?\s*)?(?:grease|butter|oil|spray|line|cover|prepare|flour)\b.*\b(?:pans?|dish|sheet|skillet|tins?(?!\s+foil)|plate|casserole|ramekins?)\b/i;
const BRANCH = /^(?:(?:then|next|now|meanwhile|while [^,]+)\s*,?\s*)?(?:in|using)\s+(?:a|an|another|the other|one|a separate|separate|second|a second|a clean|a different)\b[^,.]*?\b(?:bowls?|saucepans?|sauce pans?|pans?|pots?|skillets?|dish|jars?|containers?|blenders?|food processor|mixers?|measuring cups?)\b|^meanwhile\b/i;
const COUNT_FIRST = /\b(?:the\s+)?first\s+(two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\d+)\s+ingredients\b/i;
const COUNT_REST = /\b(?:all\s+(?:of\s+)?(?:the\s+)?(?:remaining\s+|other\s+)?ingredients|ingredients in (?:the )?order|everything(?:\s+else)?|all together|altogether|(?:the\s+)?(?:remaining|rest of the|other)\s+ingredients|the rest)\b|^(?:mix|combine|stir|blend|whisk|beat)\s+(?:together\s+)?(?:the\s+)?ingredients\b/i;
const REFERENCE = /\b(?:the\s+)?((?:[a-z-]+\s+){0,2}?)(mixture|batter|dough|filling|topping|crust|glaze|ingredients)\b/gi;
const QUALIFIER_STOP = new Set([
  'half', 'second', 'first', 'bottom', 'top', 'cooled', 'baked', 'chilled', 'finished', 'whole', 'entire', 'cooked',
  'hot', 'warm', 'cold', 'thickened', 'your', 'our', 'my', 'it', 'some', 'more', 'bit', 'little',
  'the', 'a', 'an', 'this', 'that', 'into', 'over', 'onto', 'to', 'in', 'with', 'of', 'and', 'all', 'prepared',
  'reserved', 'remaining', 'rest', 'other', 'add', 'stir', 'pour', 'fold', 'mix', 'combine', 'beat', 'whisk', 'spread',
  'spoon', 'remove', 'well', 'then', 'together', 'gently', 'slowly', 'until', 'your',
]);
/** "...into the chicken mixture": the reference is where something goes, so two branches join. */
const MERGE_BEFORE = /\b(?:into|to|with|over|onto|in)\s+(?:the\s+)?$/i;
const PASSIVE = /\b(?:bake[sd]?|baking|roast(?:ed)?|refrigerate[sd]?|chill(?:ed)?|rest|rise|proof|marinate|freeze|soak|cool(?:ed)? (?:completely|on|in|for)|let (?:it |them |the \w+ )?(?:sit|stand|rest|cool)|slow cook)\b/i;
const WAIT_LABELS = new Set(['refrigerate', 'chill', 'rest', 'rise', 'proof', 'cool', 'let', 'freeze', 'marinate', 'soak']);
const DRY_WORDS = /\b(?:flour|sugar|salt|baking soda|baking powder|soda|cocoa|cinnamon|oats?|meal|spice|nutmeg|ginger|cornstarch|yeast|powder)\b/;

const VERBS = new Set([
  'add', 'arrange', 'assemble', 'bake', 'baste', 'beat', 'blend', 'boil', 'break', 'bring', 'broil', 'brown',
  'brush', 'chill', 'chop', 'coat', 'combine', 'cook', 'cool', 'cover', 'cream', 'crumble', 'cut', 'deglaze',
  'dice', 'dip', 'dissolve', 'divide', 'drain', 'drizzle', 'dust', 'flip', 'fold', 'freeze', 'fry', 'garnish',
  'grate', 'grease', 'grill', 'heat', 'knead', 'layer', 'let', 'line', 'marinate', 'mash', 'melt', 'microwave',
  'mince', 'mix', 'pat', 'peel', 'place', 'portion', 'pour', 'preheat', 'press', 'process', 'puree', 'purée',
  'put', 'reduce', 'refrigerate', 'remove', 'rinse', 'roast', 'roll', 'rub', 'saute', 'sauté', 'scoop', 'sear',
  'season', 'serve', 'set', 'shape', 'shred', 'sift', 'simmer', 'slice', 'soak', 'spoon', 'spray', 'spread',
  'sprinkle', 'steam', 'stir', 'continue', 'store', 'strain', 'stuff', 'sweat', 'toast', 'top', 'toss', 'transfer', 'trim',
  'turn', 'warm', 'wash', 'whip', 'whisk', 'wrap',
]);
const PARTICLE_VERBS = new Set(['stir', 'fold', 'mix', 'beat', 'whisk', 'break', 'cut', 'add']);

const EQUIPMENT = /\b((?:\d[\w.×″"'-]*\s*(?:x\s*\d+\s*)?(?:qt\.?|quart|inch|in\.|-inch)?\s*)?(?:(?:square|round|large|medium|small|big|shallow|deep|heavy|non-?stick|cast[- ]iron|greased|clean)\s+)*(?:dutch oven|saucepan|sauce pan|skillet|frying pan|baking (?:dish|pan|sheet)|cookie sheet|sheet pan|loaf pan|muffin (?:tin|pan)|pie (?:plate|pan|dish)|casserole dish|stockpot|pot|bowl|blender|food processor|stand mixer|hand mixer|mixer|slow cooker|crock ?pot|instant pot|oven|grill|whisk|jar|pan|dish))\b/gi;

interface Sentence {
  text: string;
  /** Which list item or line it came from: sentences that add nothing join others from the same one. */
  item: string;
}

interface Mention {
  start: number;
  end: number;
  candidates: number[];
  plural: boolean;
}

/** Builds the draft for a rendered recipe. `root` holds the recipe's HTML. */
export function parseRecipe(root: Element, title: string): GlanceDraft {
  const ingredients = findIngredients(root);
  const keyed = ingredients.map((ingredient) => ({ ingredient, ...ingredientKeys(ingredient.text) }));
  for (const entry of keyed) {
    if (entry.notes.length) entry.ingredient.notes = entry.notes;
  }
  const sentences = findSentences(root);

  const steps: Step[] = [];
  const stepTexts = new Map<string, string>();
  const gaps: Gap[] = [];
  const trace: RuleHit[] = [];
  const usedIngredients = new Set<number>();
  const consumed = new Set<string>();
  const outputs: { id: string; stepId: string }[] = [];
  const setupMentions: { stepId: string; ingredient: number }[] = [];
  let current: string | undefined;
  let lastItem: string | undefined;
  let counter = 0;
  const nextId = (prefix: string) => `${prefix}${++counter}`;

  // Which ingredients each sentence names, so "everything" can leave out ones used later.
  const mentionsBySentence = sentences.map((sentence) => findMentions(sentence.text.toLowerCase(), keyed));

  const addUse = (step: Step, source: MaterialUse['source'], portion?: string) => {
    step.uses.push({ id: nextId('u'), source, ...(portion ? { portion } : {}) });
  };
  const useIngredient = (step: Step, index: number, rule: string, portion?: string) => {
    if (step.uses.some((use) => use.source.kind === 'ingredient' && use.source.ingredientId === ingredients[index].id && !portion)) return;
    addUse(step, { kind: 'ingredient', ingredientId: ingredients[index].id }, portion);
    usedIngredients.add(index);
    trace.push({ stepId: step.id, rule, detail: ingredients[index].text });
  };
  const useOutput = (step: Step, outputId: string, rule: string) => {
    if (step.uses.some((use) => use.source.kind === 'output' && use.source.outputId === outputId)) return;
    addUse(step, { kind: 'output', outputId });
    consumed.add(outputId);
    trace.push({ stepId: step.id, rule, detail: outputId });
  };
  const describeOutput = (outputId: string) => {
    const producer = outputs.find((output) => output.id === outputId)!;
    const index = steps.findIndex((step) => step.id === producer.stepId);
    return `the result of step ${index + 1} (${steps[index].instruction})`;
  };

  sentences.forEach((sentence, sentenceIndex) => {
    const raw = sentence.text;
    const text = raw.toLowerCase();
    if (NOTE.test(text.trim())) return;
    const mentions = mentionsBySentence[sentenceIndex];

    // Setup: no rows of its own; the next step that needs it waits for it.
    if (PREHEAT.test(text) || PAN_SETUP.test(text)) {
      const step: Step = { id: nextId('s'), kind: 'setup', instruction: raw, uses: [] };
      steps.push(step);
      stepTexts.set(step.id, text);
      for (const mention of mentions) for (const index of mention.candidates) setupMentions.push({ stepId: step.id, ingredient: index });
      lastItem = undefined;
      return;
    }

    const countFirst = COUNT_FIRST.exec(text);
    const countRest = COUNT_REST.exec(text);
    const branch = BRANCH.test(text);
    const duration = parseDurations(raw).length > 0 || /\bovernight\b/i.test(raw);
    const temperature = TEMPERATURE.test(raw) || HEAT_LEVEL.test(raw);
    const references = findReferences(text, mentions, [countFirst, countRest]);
    const previous = steps.at(-1);
    const joinPrevious = () => {
      previous!.instruction = `${previous!.instruction} ${raw}`;
      stepTexts.set(previous!.id, `${stepTexts.get(previous!.id)} ${text}`);
    };

    // Commentary joins the step it explains; before any step, it's dropped. It may name an
    // ingredient already used ("the peanut butter layer will bubble"), but not a new one.
    const namesNew = mentions.some((mention) => mention.candidates.some((index) => !usedIngredients.has(index)));
    if (COMMENTARY.test(text.trim()) && !namesNew) {
      if (previous && previous.kind !== 'setup') joinPrevious();
      return;
    }

    // A sentence that adds nothing ("Mix well.") joins the step before it.
    if (
      previous && previous.kind !== 'setup' && lastItem === sentence.item && mentions.length === 0 &&
      references.length === 0 && !countFirst && !countRest && !branch && !duration && !temperature && !PASSIVE.test(text)
    ) {
      joinPrevious();
      return;
    }
    lastItem = sentence.item;

    const step: Step = { id: nextId('s'), kind: 'transform', instruction: raw, uses: [] };
    steps.push(step);
    stepTexts.set(step.id, text);

    // Ingredients by name. One followed by "mixture", "filling" and the like names a result instead.
    const normalized = normalizeText(raw).toLowerCase();
    // Names after "until" describe doneness ("until the potatoes are soft"), so they aren't uses.
    const until = normalized.search(/\buntil\b/);
    for (const mention of mentions) {
      if (/^\s+(?:mixture|batter|dough|filling|topping|glaze)\b/.test(normalized.slice(mention.end))) continue;
      if (until >= 0 && mention.start > until) continue;
      const chosen = chooseCandidates(mention, keyed, usedIngredients);
      if (chosen === undefined) {
        const gap: Gap = {
          id: nextId('g'),
          kind: 'ambiguous-ingredient',
          stepId: step.id,
          phrase: normalizeText(raw).slice(mention.start, mention.end),
          options: mention.candidates.map((index) => ({ id: ingredients[index].id, description: ingredients[index].text })),
        };
        gaps.push(gap);
        continue;
      }
      for (const index of chosen) {
        const before = normalizeText(raw).slice(0, mention.start);
        const portionText = portionBefore(normalizeText(raw), mention.start);
        if (!usedIngredients.has(index)) {
          const divided = keyed[index].notes.includes('divided');
          useIngredient(step, index, 'named', divided || portionText ? portionText : undefined);
        } else if (
          /\b(?:remaining|rest of(?: the)?|other half(?: of)?(?: the)?|reserved)\s+(?:[\d/. ]+\s*\w+\s+)?$/i.test(before) ||
          (keyed[index].notes.includes('divided') && portionText)
        ) {
          const already = step.uses.some((use) => use.source.kind === 'ingredient' && use.source.ingredientId === ingredients[index].id);
          if (!already) useIngredient(step, index, 'divided', portionText ?? 'remaining');
        }
      }
    }

    // Ingredients by position or by what's left.
    if (countFirst) {
      const word = countFirst[1].toLowerCase();
      const count = NUMBER_WORDS[word] ?? Number(word);
      for (let index = 0; index < Math.min(count, ingredients.length); index++) {
        if (!usedIngredients.has(index)) useIngredient(step, index, 'count-first');
      }
    }
    if (countRest) {
      const later = new Set(mentionsBySentence.slice(sentenceIndex + 1).flatMap((list) => list.flatMap((m) => m.candidates)));
      ingredients.forEach((_, index) => {
        if (!usedIngredients.has(index) && !later.has(index)) useIngredient(step, index, 'count-rest');
      });
    }

    // Named results.
    const available = [...outputs.map((output) => output.id).filter((id) => !consumed.has(id) && id !== current)];
    for (const reference of references) {
      const candidates = [...(current ? [current] : []), ...available];
      let matching = candidates;
      if (reference.qualifiers.length) {
        matching = candidates.filter((outputId) => {
          const producerId = outputs.find((output) => output.id === outputId)!.stepId;
          return qualifierFits(reference.qualifiers, stepTexts.get(producerId)!, steps.find((s) => s.id === producerId)!, keyed, ingredients);
        });
      } else if (!reference.merge || available.length === 0) {
        continue; // "the batter": the chain default already uses it.
      } else {
        matching = available;
      }
      if (matching.length === 1) {
        if (matching[0] !== current || branch) useOutput(step, matching[0], 'named-result');
      } else if (candidates.length > 0 && (reference.merge || matching.length > 1)) {
        gaps.push({
          id: nextId('g'),
          kind: 'which-output',
          stepId: step.id,
          phrase: reference.phrase,
          options: (matching.length > 1 ? matching : candidates).map((id) => ({ id, description: describeOutput(id) })),
        });
      }
    }

    // The chain default.
    if (current && !branch) useOutput(step, current, 'chain');

    // A step that still uses nothing ("Place a bowl over simmering water") is setup: it gets no rows.
    if (step.uses.length === 0 && !branch) {
      step.kind = 'setup';
      trace.push({ stepId: step.id, rule: 'nothing-used-setup' });
      return;
    }

    const output = { id: nextId('o'), stepId: step.id };
    step.outputs = [{ id: output.id }];
    outputs.push(output);
    current = output.id;
  });

  // Setup steps use an ingredient only when no other step does ("Oil a skillet").
  for (const { stepId, ingredient } of setupMentions) {
    if (!usedIngredients.has(ingredient)) useIngredient(steps.find((step) => step.id === stepId)!, ingredient, 'setup');
  }

  // Each setup step comes before the next step that needs it.
  steps.forEach((step, index) => {
    if (step.kind !== 'setup') return;
    const text = stepTexts.get(step.id)!;
    const needs = PREHEAT.test(text) ? /\b(?:bake[sd]?|baking|roast|broil|oven)\b/ : /\b(?:pans?|dish|sheet|skillet|tins?|bake[sd]?|baking|pour|spread|place|transfer|press)\b/;
    const target = steps.slice(index + 1).find((later) => later.kind !== 'setup' && needs.test(stepTexts.get(later.id)!));
    if (target) {
      target.after = [...(target.after ?? []), step.id];
      trace.push({ stepId: target.id, rule: 'setup', detail: step.id });
    }
  });

  // Ingredients no step uses: which step takes each? (Not asked when there are no steps at all.)
  const transformSteps = steps.filter((step) => step.kind !== 'setup');
  if (transformSteps.length > 0) ingredients.forEach((ingredient, index) => {
    if (usedIngredients.has(index) || gaps.some((gap) => gap.kind === 'ambiguous-ingredient' && gap.options.some((o) => o.id === ingredient.id))) return;
    gaps.push({
      id: nextId('g'),
      kind: 'where-used',
      ingredientId: ingredient.id,
      options: transformSteps.map((step, stepIndex) => ({ id: step.id, description: `step ${stepIndex + 1} (${step.instruction})` })),
    });
  });

  for (const step of steps) describeStep(step);
  dropUnusedOutputs(steps);

  const doc: RecipeDocument = {
    version: RGF_VERSION,
    meta: { title, ...findServings(root) },
    ingredients,
    steps,
  };
  const outputOwners = Object.fromEntries(outputs.map((output) => [output.id, output.stepId]));
  return { doc, gaps, trace, outputOwners };
}

const TEMPERATURE = /(\d{2,3})\s*(?:°|º|degrees?)(?:\s*([fc])(?![a-z]))?/i;
const HEAT_LEVEL = /\b(?:over\s+)?(?:low|medium[- ]low|medium|medium[- ]high|high)\s+heat\b/i;

function findIngredients(root: Element): Ingredient[] {
  const lists = [...root.querySelectorAll('ul.contains-task-list')].filter(
    (list) => !list.parentElement?.closest('li'),
  );
  const ingredients: Ingredient[] = [];
  for (const list of lists) {
    for (const item of list.children) {
      if (item.tagName !== 'LI') continue;
      const clone = item.cloneNode(true) as Element;
      clone.querySelectorAll('ul, ol, input').forEach((node) => node.remove());
      const text = (clone.textContent ?? '').replace(/\s+/g, ' ').trim();
      if (text) ingredients.push({ id: `i${ingredients.length + 1}`, text });
    }
  }
  return ingredients;
}

/** The recipe's steps as sentences, using the same step finding as step-by-step mode. */
function findSentences(root: Element): Sentence[] {
  const sentences: Sentence[] = [];
  recipeSteps(root).forEach((step, stepIndex) => {
    const lines = fragmentText(step.content).split('\n');
    lines.forEach((line, lineIndex) => {
      for (const [start, end] of sentenceChunks(line, 0)) {
        const text = line.slice(start, end).trim();
        if (/[a-z]/i.test(text)) sentences.push({ text, item: `${stepIndex}:${lineIndex}` });
      }
    });
  });
  return sentences;
}

/** A node's text with a line break between list items, paragraphs and <br>s. */
export function fragmentText(fragment: Node): string {
  let text = '';
  const walk = (node: Node) => {
    if (node.nodeType === TEXT_NODE) {
      text += node.textContent;
      return;
    }
    if (node.nodeType !== ELEMENT_NODE && node.nodeType !== 11) return;
    const tag = (node as Element).tagName?.toLowerCase();
    if (tag === 'br') text += '\n';
    if (tag === 'input') return;
    for (const child of node.childNodes) walk(child);
    if (tag && /^(?:li|p|div|h\d|blockquote)$/.test(tag)) text += '\n';
  };
  walk(fragment);
  return text.replace(/[ \t]+/g, ' ').replace(/\n\s*/g, '\n').trim();
}

function findServings(root: Element): { servings?: string } {
  const match = /\b(?:serves|servings|makes|yields?)\s*:?\s*([^\n.;]{1,30})/i.exec(root.textContent ?? '');
  return match ? { servings: match[1].trim() } : {};
}

/** Where each ingredient is named in a (lowercase) sentence; the longest name wins a span. */
export function findMentions(text: string, keyed: { keys: string[]; core: string }[]): Mention[] {
  const normalized = normalizeText(text).toLowerCase();
  const found: { start: number; end: number; ingredient: number; plural: boolean }[] = [];
  keyed.forEach(({ keys }, ingredient) => {
    for (const key of keys) {
      // Letter-aware word boundaries, so "gruyère" matches.
      const pattern = new RegExp(String.raw`(?<![\p{L}\p{N}])${key.split(' ').map(wordPattern).join(String.raw`[\s-]+`)}(?![\p{L}\p{N}])`, 'gu');
      for (const match of normalized.matchAll(pattern)) {
        const lastWord = match[0].split(/[\s-]+/).at(-1)!;
        found.push({
          start: match.index!,
          end: match.index! + match[0].length,
          ingredient,
          plural: singular(lastWord) !== lastWord && singular(key.split(' ').at(-1)!) === key.split(' ').at(-1),
        });
      }
    }
  });
  found.sort((a, b) => b.end - b.start - (a.end - a.start) || a.start - b.start);
  const mentions: Mention[] = [];
  for (const hit of found) {
    const same = mentions.find((m) => m.start === hit.start && m.end === hit.end);
    if (same) {
      if (!same.candidates.includes(hit.ingredient)) same.candidates.push(hit.ingredient);
      continue;
    }
    if (mentions.some((m) => hit.start < m.end && m.start < hit.end)) continue;
    mentions.push({ start: hit.start, end: hit.end, candidates: [hit.ingredient], plural: hit.plural });
  }
  return mentions.sort((a, b) => a.start - b.start);
}

function wordPattern(word: string): string {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (/[^aeiou]y$/.test(word)) return `${escaped.slice(0, -1)}(?:y|ies)`;
  if (/f$/.test(word) && ['leaf', 'loaf', 'half'].includes(word)) return `${escaped.slice(0, -1)}(?:f|ves)`;
  return `${escaped}(?:e?s)?`;
}

/**
 * Which ingredients a mention means. Undefined when it can't tell, which becomes a gap.
 * - One candidate: that one.
 * - A plural shared name ("season with the salts"): all of them.
 * - Otherwise, the one whose whole name it is ("salt" over "garlic salt"), then the only one not
 *   yet used, then, among ingredients with the same name (a second "peanut butter" for the
 *   topping), the first not yet used.
 */
function chooseCandidates(
  mention: Mention,
  keyed: { core: string }[],
  used: Set<number>,
): number[] | undefined {
  const { candidates } = mention;
  if (candidates.length === 1) return candidates;
  if (mention.plural) return candidates;
  const phraseCore = (index: number) => keyed[index].core;
  const exact = candidates.filter((index) => candidates.every((other) => phraseCore(other).endsWith(phraseCore(index))));
  if (exact.length === 1) return exact;
  const unused = candidates.filter((index) => !used.has(index));
  if (unused.length === 1) return unused;
  const cores = new Set(candidates.map(phraseCore));
  if (cores.size === 1) return [unused[0] ?? candidates[0]];
  return undefined;
}

/** The amount right before a mention: "3/4 cup of the", "remaining", "half the". */
function portionBefore(text: string, start: number): string | undefined {
  const before = text.slice(Math.max(0, start - 40), start);
  const match = /((?:\d+(?:[./]\d+)?\s*)+(?:(?:cups?|c\.|tablespoons?|tbsps?\.?|tbs\.?|teaspoons?|tsps?\.?|oz\.?|ounces?|lbs?\.?|pounds?)\s+)?(?:of\s+)?(?:the\s+)?|(?:the\s+)?(?:remaining|rest of(?:\s+the)?|other half(?:\s+of)?(?:\s+the)?|half(?:\s+of)?(?:\s+the)?|reserved)\s+)$/i.exec(before);
  if (!match) return undefined;
  const portion = match[1].replace(/\s+(?:of\s+)?(?:the\s+)?$/i, '').replace(/^the\s+/i, '').trim();
  return portion || undefined;
}

interface Reference {
  phrase: string;
  qualifiers: string[];
  /** Whether it's where something goes ("into the chicken mixture"), so it joins another branch. */
  merge: boolean;
}

function findReferences(text: string, mentions: Mention[], counts: (RegExpExecArray | null)[]): Reference[] {
  // Mention positions are in normalized text; references are found in the same text.
  text = normalizeText(text).toLowerCase();
  const references: Reference[] = [];
  for (const match of text.matchAll(REFERENCE)) {
    const start = match.index!;
    const end = start + match[0].length;
    if (counts.some((count) => count && start < count.index + count[0].length && count.index < end)) continue;
    // "the pie crust" is an ingredient, not an earlier result.
    const nounStart = end - match[2].length;
    if (mentions.some((mention) => mention.start < end && nounStart < mention.end)) continue;
    // "remaining ingredients" and the like are counting phrases, handled elsewhere.
    if (/\b(?:remaining|other|rest|all|first)\s+(?:\w+\s+)?$/.test(text.slice(0, start + match[0].length - match[2].length))) continue;
    const qualifiers = match[1]
      .trim()
      .split(/\s+/)
      .filter((word) => word && !QUALIFIER_STOP.has(word) && !VERBS.has(word) && !/ly$/.test(word));
    const merge = MERGE_BEFORE.test(text.slice(0, start));
    references.push({ phrase: match[0].trim(), qualifiers, merge });
  }
  return references;
}

function qualifierFits(
  qualifiers: string[],
  producerText: string,
  producer: Step,
  keyed: { keys: string[] }[],
  ingredients: Ingredient[],
): boolean {
  const usedKeys = producer.uses.flatMap((use) => {
    if (use.source.kind !== 'ingredient') return [];
    const id = use.source.ingredientId;
    return keyed[ingredients.findIndex((ingredient) => ingredient.id === id)].keys;
  });
  return qualifiers.every((qualifier) => {
    const word = singular(qualifier);
    if (word === 'dry') return usedKeys.length > 0 && usedKeys.some((key) => DRY_WORDS.test(key)) && !/\b(?:milk|water|oil|egg|butter|juice|cream)\b/.test(usedKeys.join(' '));
    if (word === 'wet') return /\b(?:milk|water|oil|egg|butter|juice|cream|honey|syrup|applesauce|banana)\b/.test(usedKeys.join(' ') + ' ' + producerText);
    return new RegExp(`\\b${word}`).test(producerText) || usedKeys.some((key) => key.split(' ').includes(word));
  });
}

/** Fills in a step's label, kind, attention, time, temperature, doneness and equipment from its text. */
function describeStep(step: Step): void {
  const text = step.instruction;
  step.label = labelFor(text);

  const duration = parseDurations(text)[0];
  if (duration) {
    step.duration = {
      raw: duration.text,
      minMinutes: Math.round((duration.min / 60) * 100) / 100,
      maxMinutes: Math.round((duration.max / 60) * 100) / 100,
    };
  } else if (/\bovernight\b/i.test(text)) {
    step.duration = { raw: 'overnight' };
  }

  const temperature = TEMPERATURE.exec(text);
  if (temperature) {
    const value = Number(temperature[1]);
    const unit = temperature[2]?.toUpperCase() ?? (value >= 200 ? 'F' : undefined);
    step.temperature = { raw: temperature[0].trim(), value, ...(unit ? { unit } : {}) };
  } else {
    const heat = HEAT_LEVEL.exec(text);
    if (heat) step.temperature = { raw: heat[0].replace(/^over\s+/i, '').trim() };
  }

  const until = /\buntil\s+([^.;]+?)(?:,\s*(?:about|approximately|around|or)\b[^.;]*)?(?:[.;]|$)/i.exec(text);
  if (until) step.doneness = until[1].trim();

  const equipment = [...new Set([...text.matchAll(EQUIPMENT)].map((match) => match[1].trim()))];
  if (equipment.length) step.equipment = equipment;

  if (step.kind === 'setup') {
    if (PREHEAT.test(text)) step.attention = 'passive';
    return;
  }
  const passive = PASSIVE.test(text) || (/\bsimmer/i.test(text) && step.duration !== undefined);
  if (step.label === 'serve') step.kind = 'serve';
  else if (WAIT_LABELS.has(step.label.split(' ')[0]) && step.uses.every((use) => use.source.kind === 'output')) step.kind = 'wait';
  if (passive && step.kind !== 'wait') step.attention = 'passive';
}

/** The step's main verb ("whisk", "stir in"), lowercase; its first word when no verb is known. */
export function labelFor(text: string): string {
  const toWords = (part: string) => part.toLowerCase().replace(/[^\p{L}\s'-]/gu, ' ').split(/\s+/).filter(Boolean);
  let words = toWords(text.replace(/^(?:now|then|next|first|finally|meanwhile)\b,?\s*/i, ''));
  // Skip a leading clause: "In a large bowl, ...", "Once thickened, ...". Its comma is the first
  // one outside parentheses.
  if (/^(?:in|using|once|when|after|while|with|as)\b/i.test(text)) {
    const comma = text.replace(/\([^)]*\)/g, (inner) => ' '.repeat(inner.length)).indexOf(',');
    if (comma > 0 && comma < 60) {
      const rest = toWords(text.slice(comma + 1));
      if (rest.length) words = rest;
    }
  }
  const index = words.slice(0, 8).findIndex((word) => VERBS.has(word));
  if (index < 0) return words[0] ?? 'step';
  const verb = words[index] === 'saute' ? 'sauté' : words[index];
  const next = words[index + 1];
  if (PARTICLE_VERBS.has(verb) && (next === 'in' || next === 'together' || next === 'up')) return `${verb} ${next}`;
  return verb;
}

function dropUnusedOutputs(steps: Step[]): void {
  const usedOutputs = new Set(
    steps.flatMap((step) => step.uses.flatMap((use) => (use.source.kind === 'output' ? [use.source.outputId] : []))),
  );
  for (const step of steps) {
    if (!step.outputs) continue;
    step.outputs = step.outputs.filter((output) => usedOutputs.has(output.id));
    if (step.outputs.length === 0) delete step.outputs;
  }
}

/**
 * Applies answers to a draft's gaps, keyed by gap id: an option id, or `none` for "can't tell".
 * Returns the finished document, or the gaps still open.
 */
export function applyAnswers(
  draft: GlanceDraft,
  answers: Record<string, string>,
): { ok: true; doc: RecipeDocument } | { ok: false; open: Gap[] } {
  const doc = structuredClone(draft.doc);
  const open: Gap[] = [];
  let counter = 0;
  const stepById = new Map(doc.steps.map((step) => [step.id, step]));
  for (const gap of draft.gaps) {
    const answer = answers[gap.id];
    if (!answer || answer === 'none' || !gap.options.some((option) => option.id === answer)) {
      open.push(gap);
      continue;
    }
    const useId = `u-${gap.id}-${++counter}`;
    if (gap.kind === 'which-output') {
      stepById.get(gap.stepId)!.uses.push({ id: useId, source: { kind: 'output', outputId: answer } });
      // The output may have been dropped as unused; give it back to its step.
      const producer = stepById.get(draft.outputOwners[answer]);
      if (producer && !producer.outputs?.some((output) => output.id === answer)) {
        producer.outputs = [...(producer.outputs ?? []), { id: answer }];
      }
    } else if (gap.kind === 'ambiguous-ingredient') {
      stepById.get(gap.stepId)!.uses.push({ id: useId, source: { kind: 'ingredient', ingredientId: answer } });
    } else {
      stepById.get(answer)!.uses.push({ id: useId, source: { kind: 'ingredient', ingredientId: gap.ingredientId } });
    }
  }
  return open.length ? { ok: false, open } : { ok: true, doc };
}
