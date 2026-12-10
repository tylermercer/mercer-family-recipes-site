/**
 * The names to look for in a recipe's steps for each ingredient: its line stripped down to the
 * thing itself ("1 med. Red onion, finely chopped" → "red onion", "onion").
 *
 * 1. Notes come out first: "(optional)", "optional", "to taste", "divided".
 * 2. Parentheticals, and anything after a comma, a dash, " for ", " per " or " plus ", go.
 * 3. The leading amount, unit and size words go ("1 (14 oz.) can", "2 tbsp.", "med.").
 * 4. Leading preparation words go ("chopped", "fresh").
 * 5. What's left is the core. Its keys are the core and each shorter phrase ending at its last
 *    word ("green bell pepper", "bell pepper", "pepper"), except a last word too generic to stand
 *    alone ("powder"), in which case the phrase without it is a key ("curry powder" → "curry").
 *    A trailing part word goes too ("garlic cloves" → "garlic").
 * 6. "X or Y" gives keys for both sides.
 * 7. A small synonym table adds family shorthand ("hamburger" for "ground beef").
 */

export interface IngredientKeys {
  /** The ingredient's name, as cleaned up: the longest key. Empty if nothing was left. */
  core: string;
  /** Keys to match, longest first, all lowercase and singular. */
  keys: string[];
  /** Notes found in the line: "optional", "to taste", "divided". */
  notes: string[];
}

const FRACTIONS: Record<string, string> = {
  '½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4',
  '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8', '⅕': '1/5',
};

const NUMBER = String.raw`\d+(?:[./]\d+)?`;
const AMOUNT = String.raw`(?:${NUMBER}(?:\s*[–—-]\s*${NUMBER})?|[–—-]|to|or|a|an|about|approx\.?|approximately|x|&|and)`;
const UNITS = [
  'cups?', 'c', 'tablespoons?', 'tbsps?', 'tbs', 'tbls?', 'teaspoons?', 'tsps?', 't', 'ounces?', 'oz',
  'fl', 'pounds?', 'lbs?', 'grams?', 'g', 'kg', 'ml', 'l', 'liters?', 'quarts?', 'qts?', 'pints?',
  'pts?', 'gallons?', 'gal', 'cans?', 'bags?', 'packages?', 'pkgs?', 'pkt', 'packets?', 'jars?',
  'box(?:es)?', 'bottles?', 'sticks?', 'pinch(?:es)?', 'dash(?:es)?', 'handfuls?', 'splash(?:es)?',
  'bunch(?:es)?', 'heads?', 'envelopes?', 'containers?', 'cartons?', 'loaf', 'loaves', 'pieces?',
  'slices?', 'scoops?', 'drops?', 'sprigs?', 'cloves?', 'medium', 'med', 'large', 'lg', 'small', 'sm', 'big',
  'whole', 'heaping', 'heaped', 'level', 'scant', 'generous', 'good', 'of', 'the', 'each',
];
const LEADING_AMOUNT = new RegExp(String.raw`^(?:${AMOUNT}|(?:${UNITS.join('|')})\.?)(?=[\s.,]|$)\.?\s*`, 'i');

const PREP_WORDS = new Set([
  'chopped', 'minced', 'diced', 'sliced', 'shredded', 'grated', 'cubed', 'crushed', 'mashed',
  'fresh', 'freshly', 'coarsely', 'finely', 'thinly', 'roughly', 'extra', 'unsalted', 'softened',
  'melted', 'cold', 'warm', 'hot', 'packed', 'lightly', 'firmly', 'ripe', 'overripe', 'boneless',
  'skinless', 'cooked', 'uncooked', 'raw', 'frozen', 'thawed', 'canned', 'peeled', 'pitted',
  'halved', 'quartered', 'toasted', 'beaten', 'sifted', 'room-temperature', 'prepared',
  'store-bought', 'homemade', 'plain', 'good-quality', 'quality', 'organic', 'slice', 'cut', 'drained',
  'rinsed', 'thin', 'thick', 'crumbled', 'trimmed', 'roasted', 'fire-roasted', 'smoked', 'dry',
]);

/** Words that end the name: "chocolate chopped into pieces" → "chocolate". */
const NAME_ENDS = new Set(['into', 'in', 'until', 'with', 'at', 'from', 'about']);

/** Two-word names whose second word can be left off: "cheddar cheese" → "cheddar". */
const DROPPABLE_HEADS = new Set(['cheese']);
const KEEP_HEAD = new Set(['cream', 'cottage', 'goat', 'blue']);

/** Last words too generic to stand for their ingredient alone. */
const GENERIC_HEADS = new Set(['powder', 'extract', 'meal', 'flake', 'seasoning', 'mix', 'leaf', 'paste']);

/** Words a key can't start with. */
const KEY_STOP_WORDS = new Set(['of', 'and', 'the', 'a', 'an', 'with', 'in']);

/** Trailing words naming a part or form of the ingredient: "garlic cloves" → "garlic". */
const PART_WORDS = new Set([
  'clove', 'stalk', 'rib', 'sprig', 'leaf', 'bulb', 'fillet', 'filet', 'breast', 'thigh', 'wedge', 'spear', 'chip',
  'chunk', 'morsel', 'piece', 'bit', 'kernel', 'cube', 'strip', 'half', 'stem',
]);

/** Family shorthand: other names for an ingredient's core. Keys and values are singular. */
const SYNONYMS: Record<string, string[]> = {
  'ground beef': ['hamburger', 'beef', 'meat'],
  hamburger: ['ground beef', 'beef', 'meat'],
  'green onion': ['scallion'],
  scallion: ['green onion'],
  'powdered sugar': ['confectioners sugar', "confectioners' sugar", 'icing sugar'],
  'confectioners sugar': ['powdered sugar'],
  'peanut butter': ['pb'],
  'cilantro': ['coriander'],
  'vanilla extract': ['vanilla'],
};

/** "tomatoes" → "tomato", "berries" → "berry", "leaves" → "leaf"; other words unchanged. */
/** Words that end in s but aren't plurals. */
const NOT_PLURAL = new Set(['molasses', 'hummus', 'asparagus', 'couscous', 'swiss', 'citrus', 'grits', 'bass', 'chess', 'jus']);

export function singular(word: string): string {
  if (word.length < 4 || NOT_PLURAL.has(word)) return word;
  if (/ies$/.test(word)) return word.slice(0, -3) + 'y';
  if (/(?:oes|ches|shes|sses|xes)$/.test(word)) return word.slice(0, -2);
  if (/ves$/.test(word) && ['leaves', 'loaves', 'halves'].includes(word)) return word.slice(0, -3) + 'f';
  if (/[^su]s$/.test(word)) return word.slice(0, -1);
  return word;
}

/** A phrase with every word made singular. */
export function singularPhrase(phrase: string): string {
  return phrase.split(' ').map(singular).join(' ');
}

export function normalizeText(text: string): string {
  return text
    .replace(/[½⅓⅔¼¾⅛⅜⅝⅞⅕]/g, (fraction) => ` ${FRACTIONS[fraction]}`)
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/** A piece of an ingredient line without its amount and preparation words. */
function nameWords(part: string): string[] {
  let text = part.replace(/[*"“”]/g, ' ').replace(/\s+/g, ' ').trim();
  // Amounts come in runs ("1 1/2 cups of"), so drop them until none is left.
  for (let before = ''; before !== text; ) {
    before = text;
    text = text.replace(LEADING_AMOUNT, '').trim();
  }
  const words = text.split(' ').map((word) => word.replace(/^[^\w']+|[^\w']+$/g, '')).filter(Boolean);
  const end = words.findIndex((word, index) => index > 0 && NAME_ENDS.has(word));
  if (end > 0) words.length = end;
  // Preparation words go wherever they are: "3 cloves minced garlic" → "cloves garlic".
  return words.filter((word) => !PREP_WORDS.has(word));
}

export function ingredientKeys(line: string): IngredientKeys {
  let text = normalizeText(line).toLowerCase();
  const notes: string[] = [];
  const note = (pattern: RegExp, name: string) => {
    if (pattern.test(text)) {
      notes.push(name);
      text = text.replace(pattern, ' ');
    }
  };
  note(/\(?\boptional\b\)?|\bif (?:desired|using)\b/g, 'optional');
  note(/\bto taste\b/g, 'to taste');
  note(/\bdivided\b/g, 'divided');

  // Keep only the part before a clarification.
  text = text.replace(/\([^)]*\)?/g, ' ').replace(/\[[^\]]*\]/g, ' ');
  // The name is in the first part that has one: "minced, peeled fresh ginger" → "ginger".
  const parts = text.split(/,|;|\s[–—]\s|—|–|\s-\s|\bfor\b|\bper\b|\bplus\b|\bsuch as\b|\bto\b(?=\s+(?:serve|garnish|top))|:/);
  let words: string[] = [];
  for (const part of parts) {
    words = nameWords(part);
    if (words.length) break;
  }

  const keys = new Set<string>();
  const addPhrase = (phraseWords: string[]) => {
    const whole = phraseWords.map(singular);
    addSuffixes(whole);
    // Without a trailing part word too: "garlic cloves" → "garlic", "chocolate chips" → "chocolate".
    const all = [...whole];
    while (all.length > 1 && PART_WORDS.has(all.at(-1)!)) all.pop();
    if (all.length < whole.length) addSuffixes(all);
  };
  const addSuffixes = (all: string[]) => {
    for (let start = 0; start < all.length; start++) {
      const suffix = all.slice(start);
      const last = suffix.at(-1)!;
      if (suffix.length === 1 && (GENERIC_HEADS.has(last) || PREP_WORDS.has(last) || last.length < 3)) continue;
      if (KEY_STOP_WORDS.has(suffix[0]) || /\d/.test(suffix[0]) || (suffix.length === 1 && PART_WORDS.has(last))) continue;
      keys.add(suffix.join(' '));
    }
    // "curry powder" → "curry", "vanilla extract" → "vanilla", "cheddar cheese" → "cheddar".
    if (all.length === 2 && GENERIC_HEADS.has(all[1])) keys.add(all[0]);
    if (all.length === 2 && DROPPABLE_HEADS.has(all[1]) && !KEEP_HEAD.has(all[0])) keys.add(all[0]);
  };

  // Leading cloves etc. ("cloves garlic") are part words too.
  while (words.length > 1 && PART_WORDS.has(singular(words[0]))) words.shift();
  const orIndex = words.findIndex((word) => word === 'or' || word === 'and' || word === '&');
  if (orIndex > 0 && orIndex < words.length - 1) {
    const left = words.slice(0, orIndex);
    const right = words.slice(orIndex + 1);
    addPhrase(right);
    // "chicken or vegetable broth": the left side shares the right side's head.
    addPhrase(left.length === 1 && right.length > 1 ? [...left, ...right.slice(1)] : left);
  } else if (words.length) {
    addPhrase(words);
  }

  for (const key of [...keys]) for (const synonym of SYNONYMS[key] ?? []) keys.add(synonym);
  const sorted = [...keys].sort((a, b) => b.length - a.length || a.localeCompare(b));
  return { core: words.length ? singularPhrase(words.join(' ')) : '', keys: sorted, notes };
}
