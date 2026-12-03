/**
 * Finds cooking durations in recipe text ("for 30-40 minutes", "1 hr 15 min", "an hour"), so the
 * recipe page can turn each into a button that starts a timer.
 *
 * Supported:
 * - Units: hours/hour/hrs/hr, minutes/minute/mins/min, seconds/second/secs/sec (any case, with or
 *   without a space after the number: "15min").
 * - Amounts: whole numbers, decimals ("1.5"), fractions ("1/2", "½"), mixed numbers ("1 1/2",
 *   "1½", and "1-1/2" when it can't be a range), number words ("one" to "twelve", "fifteen",
 *   "twenty", ... "ninety"), and "a"/"an" ("an hour").
 * - "half an hour", "a half hour", "half-hour", and "... and a half" ("an hour and a half").
 * - "more"/"additional"/"extra" between the amount and the unit ("10 more minutes").
 * - Compounds, largest unit first: "1 hour 15 minutes", "1 hr 15 min", "1 hour and 10 minutes",
 *   "2 minutes, 30 seconds".
 * - Ranges with "-", "–", "—", "to", or "or" ("30-40 minutes", "15 to 20 minutes", "5 or 6 min",
 *   "30 minutes to an hour", "30 seconds to 1 minute"). The low end must be shorter than the high.
 *
 * Deliberately skipped:
 * - Days, "overnight", and vague amounts ("a few minutes", "several hours", "a couple minutes").
 * - Hyphenated adjectives ("a 30-minute meal"): they describe a dish, not a step to time.
 * - Summary labels ("Prep: 10 mins", "Cook Time: 40 minutes", "Total: 1 hr 5 mins"): those are
 *   the recipe's overview, not a step.
 * - Intervals ("every 15-20 seconds").
 * - Anything longer than MAX_DURATION_SECONDS, and zero.
 *
 * Numbers without a time unit ("350 degrees", "2 cups", "9x13 pan") never match.
 */

export interface DurationMatch {
  /** Index of the first character of the phrase in the text. */
  start: number;
  /** Index just past the last character of the phrase. */
  end: number;
  /** The matched phrase, e.g. "30-40 minutes". */
  text: string;
  /** The duration in seconds; for a range, its low end. */
  min: number;
  /** The high end of a range in seconds; equal to min for a single value. */
  max: number;
}

/** A day: longer than any kitchen timer needs, and it keeps "48 hours" marinades out. */
export const MAX_DURATION_SECONDS = 24 * 60 * 60;

const UNIT_SECONDS = { hour: 3600, minute: 60, second: 1 } as const;
type Unit = keyof typeof UNIT_SECONDS;

const ONES: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
};

const TEENS: Record<string, number> = {
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
};

const TENS: Record<string, number> = {
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
};

const NUMBER_WORDS: Record<string, number> = { ...ONES, ...TEENS, ...TENS };

const VULGAR_FRACTIONS: Record<string, number> = {
  '½': 1 / 2,
  '⅓': 1 / 3,
  '⅔': 2 / 3,
  '¼': 1 / 4,
  '¾': 3 / 4,
  '⅕': 1 / 5,
  '⅖': 2 / 5,
  '⅗': 3 / 5,
  '⅘': 4 / 5,
  '⅙': 1 / 6,
  '⅚': 5 / 6,
  '⅛': 1 / 8,
  '⅜': 3 / 8,
  '⅝': 5 / 8,
  '⅞': 7 / 8,
};

const FRAC_CHARS = Object.keys(VULGAR_FRACTIONS).join('');
const alternatives = (words: Record<string, number>) => Object.keys(words).join('|');
/** "forty-five", "twenty one", "fifteen", "six". Tens before teens before ones, so the longest wins. */
const WORDS = `(?:${alternatives(TENS)})(?:[-\\s]+(?:${alternatives(ONES)}))?|${alternatives(TEENS)}|${alternatives(ONES)}`;

/** An amount: mixed number, fraction, decimal, whole number, or number word. */
const NUM = `(?:\\d+\\s*[${FRAC_CHARS}]|\\d+\\s+\\d+\\/\\d+|\\d+\\/\\d+|\\d+(?:\\.\\d+)?|\\.\\d+|[${FRAC_CHARS}]|(?:${WORDS})(?![\\w-]))`;
const UNIT = '(?:hours?|hrs?|minutes?|mins?|seconds?|secs?)(?![\\w-])';
// "a"/"an" only goes with hours and minutes: "a second" is almost always the ordinal ("a second layer").
const ARTICLE_UNIT = '(?:hour|hr|minute|min)(?![\\w-])';
const MORE = '(?:(?:more|additional|extra)\\s+)?';
// Not glued to a word, number, decimal point, or fraction slash before it, nor hyphenated onto a
// word ("twenty-five" isn't "five").
const LEFT = '(?<![\\w.\\/\\u00BC-\\u00BE\\u2150-\\u215E])(?<![A-Za-z]-)';

/** One amount with its unit: "30 minutes", "an hour", "1½ hrs", "half an hour". */
const QUANTITY = new RegExp(
  `${LEFT}(?:` +
    `(?<half>half\\s+an?\\s+hour|an?\\s+half[\\s-]hour|half[\\s-]hour)(?![\\w-])` +
    `|(?<num>${NUM})\\s*${MORE}(?<unit>${UNIT})` +
    `|(?<article>an?)\\s+${MORE}(?<articleUnit>${ARTICLE_UNIT})` +
    `)(?<andHalf>\\s+and\\s+a\\s+half(?![\\w-]))?`,
  'gi',
);

/** What may sit between the parts of a compound: "1 hour 15 minutes", "1 hour and 15", "2 min, 30 sec". */
const COMPOUND_GAP = /^\s*,?\s+(?:and\s+)?$|^\s*,\s*$/i;
/** What may sit between the ends of a range. */
const RANGE_GAP = /^\s*[-–—]\s*$|^\s+(?:to|or)\s+$/i;
/** A bare number just before a range separator, as in the "30-" of "30-40 minutes". */
const BARE_LOW = new RegExp(`${LEFT}(?<num>${NUM})(?<gap>\\s*[-–—]\\s*|\\s+(?:to|or)\\s+)$`, 'i');
/** A summary label just before the phrase, as in "Prep: " or "Cook Time: ~". */
const SUMMARY_LABEL =
  /\b(?:prep|preparation|cook|cooking|bake|baking|total|inactive|active|chill|chilling|cool|cooling|rest|resting|marinate|ready\s+in|time)(?:\s+time)?\s*:\s*(?:about\s+|approx\.?\s+|[~≈]\s*)?$/i;
const INTERVAL = /\bevery\s+$/i;

function parseNumber(raw: string): number {
  const text = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  if (/^[a-z]/.test(text)) {
    return text.split(/[-\s]+/).reduce((sum, word) => sum + (NUMBER_WORDS[word] ?? NaN), 0);
  }
  const mixedVulgar = text.match(/^(\d+)\s*(.)$/);
  if (mixedVulgar && mixedVulgar[2] in VULGAR_FRACTIONS) {
    return Number(mixedVulgar[1]) + VULGAR_FRACTIONS[mixedVulgar[2]];
  }
  if (text in VULGAR_FRACTIONS) return VULGAR_FRACTIONS[text];
  const mixed = text.match(/^(\d+) (\d+)\/(\d+)$/);
  if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  const fraction = text.match(/^(\d+)\/(\d+)$/);
  if (fraction) return Number(fraction[1]) / Number(fraction[2]);
  return Number(text);
}

function unitOf(raw: string): Unit {
  const lower = raw.toLowerCase();
  if (lower.startsWith('h')) return 'hour';
  if (lower.startsWith('m')) return 'minute';
  return 'second';
}

/** One amount-and-unit match, before compounds and ranges are joined. */
interface Quantity {
  start: number;
  end: number;
  seconds: number;
  unit: Unit;
  /** The amount was a pure fraction under 1 ("1/2"), for reading "1-1/2 hours" as a mixed number. */
  fractionOnly: boolean;
}

function findQuantities(text: string): Quantity[] {
  const quantities: Quantity[] = [];
  for (const match of text.matchAll(QUANTITY)) {
    const groups = match.groups!;
    let seconds: number;
    let unit: Unit;
    let fractionOnly = false;
    if (groups.half) {
      seconds = UNIT_SECONDS.hour / 2;
      unit = 'hour';
    } else {
      unit = unitOf(groups.unit ?? groups.articleUnit);
      const amount = groups.article ? 1 : parseNumber(groups.num);
      if (!Number.isFinite(amount)) continue;
      fractionOnly = !groups.article && amount < 1 && /\/|[^\d\s.]/.test(groups.num) && !/\d\s/.test(groups.num);
      seconds = (amount + (groups.andHalf ? 0.5 : 0)) * UNIT_SECONDS[unit];
    }
    quantities.push({ start: match.index, end: match.index + match[0].length, seconds, unit, fractionOnly });
  }
  return quantities;
}

const UNIT_RANK: Record<Unit, number> = { hour: 3, minute: 2, second: 1 };

/** A compound duration: one or more quantities, largest unit first. */
interface Compound {
  start: number;
  end: number;
  seconds: number;
  parts: Quantity[];
}

function joinCompounds(text: string, quantities: Quantity[]): Compound[] {
  const compounds: Compound[] = [];
  for (const quantity of quantities) {
    const last = compounds.at(-1);
    const lastPart = last?.parts.at(-1);
    if (
      last &&
      lastPart &&
      UNIT_RANK[quantity.unit] < UNIT_RANK[lastPart.unit] &&
      COMPOUND_GAP.test(text.slice(last.end, quantity.start))
    ) {
      last.end = quantity.end;
      last.seconds += quantity.seconds;
      last.parts.push(quantity);
    } else {
      compounds.push({ start: quantity.start, end: quantity.end, seconds: quantity.seconds, parts: [quantity] });
    }
  }
  return compounds;
}

/** Finds every duration phrase in the text, in order, without overlaps. */
export function parseDurations(text: string): DurationMatch[] {
  if (!text) return [];
  const compounds = joinCompounds(text, findQuantities(text));
  const matches: DurationMatch[] = [];

  for (let i = 0; i < compounds.length; i++) {
    const current = compounds[i];
    let start = current.start;
    let end = current.end;
    let min = current.seconds;
    let max = current.seconds;

    // "30 minutes to an hour": a full duration on each side.
    const next = compounds[i + 1];
    if (next && next.seconds > current.seconds && RANGE_GAP.test(text.slice(current.end, next.start))) {
      end = next.end;
      max = next.seconds;
      i++;
    } else {
      // "30-40 minutes": a bare number, then the unit-bearing high end.
      const previousEnd = matches.at(-1)?.end ?? 0;
      const before = text.slice(previousEnd, start);
      const bare = before.match(BARE_LOW);
      if (bare) {
        const first = current.parts[0];
        const low = parseNumber(bare.groups!.num) * UNIT_SECONDS[first.unit];
        const lowStart = previousEnd + bare.index!;
        if (Number.isFinite(low) && low < first.seconds) {
          start = lowStart;
          min = low;
        } else if (
          // "1-1/2 hours" is one and a half hours, not a range down to a half.
          first.fractionOnly &&
          /^-$/.test(bare.groups!.gap) &&
          /^\d+$/.test(bare.groups!.num) &&
          current.parts.length === 1
        ) {
          start = lowStart;
          min = max = low + first.seconds;
        }
      }
    }

    if (min <= 0 || max > MAX_DURATION_SECONDS) continue;
    const before = text.slice(0, start);
    if (SUMMARY_LABEL.test(before) || INTERVAL.test(before)) continue;
    matches.push({ start, end, text: text.slice(start, end), min, max });
  }
  return matches;
}
