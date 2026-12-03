import { describe, it, expect } from 'vitest';
import { MAX_DURATION_SECONDS, parseDurations } from '@utils/parseDurations';

const MIN = 60;
const HOUR = 3600;

/** The single match in the text, as [phrase, min, max]. */
function one(text: string) {
  const matches = parseDurations(text);
  expect(matches).toHaveLength(1);
  const [match] = matches;
  expect(text.slice(match.start, match.end)).toBe(match.text);
  return [match.text, match.min, match.max];
}

function phrases(text: string) {
  return parseDurations(text).map((match) => match.text);
}

describe('parseDurations', () => {
  describe('single values', () => {
    it.each([
      ['Bake for 10 minutes.', '10 minutes', 10 * MIN],
      ['Simmer 1 minute', '1 minute', MIN],
      ['Bake at 350º for 1 hour or until done', '1 hour', HOUR],
      ['Blend 30 seconds.', '30 seconds', 30],
      ['Microwave 45 sec', '45 sec', 45],
      ['Microwave 45 secs', '45 secs', 45],
      ['Bake at 400 for 35 mins', '35 mins', 35 * MIN],
      ['Cook on high for 40 min. Mix', '40 min', 40 * MIN],
      ['Rest 15min', '15min', 15 * MIN],
      ['Roast 2 hrs', '2 hrs', 2 * HOUR],
      ['Roast 1 hr', '1 hr', HOUR],
      ['Simmer 1.5 hours', '1.5 hours', 1.5 * HOUR],
      ['Chill .5 hour', '.5 hour', 0.5 * HOUR],
      ['Braise 1 1/2 hours', '1 1/2 hours', 1.5 * HOUR],
      ['Braise 1½ hours', '1½ hours', 1.5 * HOUR],
      ['Braise 1 ½ hours', '1 ½ hours', 1.5 * HOUR],
      ['Braise 1-1/2 hours', '1-1/2 hours', 1.5 * HOUR],
      ['Rest 1/2 hour', '1/2 hour', 0.5 * HOUR],
      ['Rest ½ hour', '½ hour', 0.5 * HOUR],
      ['Bake for an hour', 'an hour', HOUR],
      ['Wait a minute', 'a minute', MIN],
      ['Bake an extra hour', 'an extra hour', HOUR],
      ['Bake for 10 more minutes, until golden', '10 more minutes', 10 * MIN],
      ['cook an additional 2 minutes', '2 minutes', 2 * MIN],
      ['Boil and stir one minute.', 'one minute', MIN],
      ['blend for ten seconds to combine', 'ten seconds', 10],
      ['Cover and bake 350º for one hour.', 'one hour', HOUR],
      ['Bake twenty-five minutes', 'twenty-five minutes', 25 * MIN],
      ['Bake forty five minutes', 'forty five minutes', 45 * MIN],
      ['Bake fifteen minutes', 'fifteen minutes', 15 * MIN],
      ['Rest half an hour', 'half an hour', 0.5 * HOUR],
      ['Rest a half hour', 'a half hour', 0.5 * HOUR],
      ['Rest a half-hour', 'a half-hour', 0.5 * HOUR],
      ['Rest half hour', 'half hour', 0.5 * HOUR],
      ['Bake an hour and a half', 'an hour and a half', 1.5 * HOUR],
      ['Bake 2 hours and a half', '2 hours and a half', 2.5 * HOUR],
      ['BAKE 20 MINUTES', '20 MINUTES', 20 * MIN],
      ['Bake 20 Minutes', '20 Minutes', 20 * MIN],
    ])('%s', (text, phrase, seconds) => {
      expect(one(text)).toEqual([phrase, seconds, seconds]);
    });
  });

  describe('compound values', () => {
    it.each([
      ['Bake 1 hour 15 minutes', '1 hour 15 minutes', HOUR + 15 * MIN],
      ['Bake 1 hr 15 min', '1 hr 15 min', HOUR + 15 * MIN],
      ['Bake at 350º for 1 hour and 10 minutes.', '1 hour and 10 minutes', HOUR + 10 * MIN],
      ['Total 6 hours 10 minutes here', '6 hours 10 minutes', 6 * HOUR + 10 * MIN],
      ['Knead 2 minutes, 30 seconds', '2 minutes, 30 seconds', 2 * MIN + 30],
      ['Bake 1 hour, 5 minutes, 10 seconds', '1 hour, 5 minutes, 10 seconds', HOUR + 5 * MIN + 10],
      ['Bake 1 hr 5 mins)', '1 hr 5 mins', HOUR + 5 * MIN],
    ])('%s', (text, phrase, seconds) => {
      expect(one(text)).toEqual([phrase, seconds, seconds]);
    });

    it('keeps same-unit neighbors apart', () => {
      expect(phrases('Simmer 10 minutes, 5 minutes if small.')).toEqual(['10 minutes', '5 minutes']);
    });

    it('only joins largest unit first', () => {
      expect(phrases('Rest 30 seconds 2 minutes')).toEqual(['30 seconds', '2 minutes']);
    });

    it("doesn't join across a sentence", () => {
      expect(phrases('Bake 1 hour. 10 minutes before the end, baste.')).toEqual(['1 hour', '10 minutes']);
    });
  });

  describe('ranges', () => {
    it.each([
      ['Bake for 30-40 minutes', '30-40 minutes', 30 * MIN, 40 * MIN],
      ['Bake for 30–40 min', '30–40 min', 30 * MIN, 40 * MIN],
      ['Bake for 30—40 min', '30—40 min', 30 * MIN, 40 * MIN],
      ['Bake for 30 - 40 min', '30 - 40 min', 30 * MIN, 40 * MIN],
      ['Bake for 30 – 40 min', '30 – 40 min', 30 * MIN, 40 * MIN],
      ['Bake for 30 to 40 minutes', '30 to 40 minutes', 30 * MIN, 40 * MIN],
      ['Grill 5 or 6 minutes per side', '5 or 6 minutes', 5 * MIN, 6 * MIN],
      ['cook on Low for 4-6 hours, until', '4-6 hours', 4 * HOUR, 6 * HOUR],
      ['Cook 1 to 1½ hours', '1 to 1½ hours', HOUR, 1.5 * HOUR],
      ['Cook 1-1 1/2 hours', '1-1 1/2 hours', HOUR, 1.5 * HOUR],
      ['Add garlic and cook for 30–60 seconds', '30–60 seconds', 30, 60],
      ['marinade in fridge for 30 minutes to an hour', '30 minutes to an hour', 30 * MIN, HOUR],
      ['blend on high for 30 second to 1 minute', '30 second to 1 minute', 30, MIN],
      ['Bake 1 hour to 1 hour 15 minutes', '1 hour to 1 hour 15 minutes', HOUR, HOUR + 15 * MIN],
      ['Bake 45 min - 1 hr', '45 min - 1 hr', 45 * MIN, HOUR],
      ['Bake ten to fifteen minutes', 'ten to fifteen minutes', 10 * MIN, 15 * MIN],
    ])('%s', (text, phrase, min, max) => {
      expect(one(text)).toEqual([phrase, min, max]);
    });

    it('treats a "range" whose low end is longer as a single value', () => {
      expect(one('Heat to 350 to 30 minutes')).toEqual(['30 minutes', 30 * MIN, 30 * MIN]);
      expect(one('Bake 40-30 minutes')).toEqual(['30 minutes', 30 * MIN, 30 * MIN]);
    });

    it("doesn't join two durations that aren't separated by a range word", () => {
      expect(phrases('Bake 20 minutes and 30 minutes more')).toEqual(['20 minutes', '30 minutes']);
    });

    it('reads an equal pair as two values, not a range', () => {
      expect(phrases('Bake 5 minutes to 5 minutes')).toEqual(['5 minutes', '5 minutes']);
    });
  });

  describe('several in one text', () => {
    it('finds each, in order, with their spans', () => {
      const text = 'Bake 20 minutes. Reduce heat and bake 15-30 minutes longer, then rest 5 min.';
      const matches = parseDurations(text);
      expect(matches.map((m) => [m.text, m.min, m.max])).toEqual([
        ['20 minutes', 20 * MIN, 20 * MIN],
        ['15-30 minutes', 15 * MIN, 30 * MIN],
        ['5 min', 5 * MIN, 5 * MIN],
      ]);
      for (const m of matches) expect(text.slice(m.start, m.end)).toBe(m.text);
    });

    it("doesn't let one match's number become the next one's range start", () => {
      expect(phrases('Bake 10 minutes - 5 minutes rest')).toEqual(['10 minutes', '5 minutes']);
    });
  });

  describe('not durations', () => {
    it.each([
      'Preheat to 350 degrees.',
      'Bake at 350°F.',
      'Add 2 cups flour.',
      'Grease a 9x13 pan.',
      'Grease a 9 x 13 pan.',
      'Use 1/2 tsp salt.',
      'Serves 4-6.',
      'Makes 50 cookies.',
      'Use minute rice.',
      'Minute Rice works.',
      'Step 2: mix.',
      'Repeat for a second layer.',
      'Cut the second pie crust.',
      'wait a few minutes',
      'wait a couple of minutes',
      'wait a couple minutes',
      'refrigerate several hours',
      'cook for few minutes',
      'Refrigerate overnight.',
      'Keeps for 4 days.',
      'Keeps for 3 – 4 days.',
      'Make it 1 day ahead.',
      'A 30-minute meal.',
      'This 5-minute frosting',
      'some hours later',
      'sometime',
      'the 2nd hour',
      'Phone 555-1234',
      '',
    ])('%s', (text) => {
      expect(parseDurations(text)).toEqual([]);
    });

    it("doesn't take a number glued to a word or another number", () => {
      expect(parseDurations('abc10 minutes')).toEqual([]);
      expect(phrases('v2.5 hours')).toEqual([]);
    });

    it("doesn't read part of a hyphenated number word", () => {
      expect(phrases('Bake twenty-five minutes')).toEqual(['twenty-five minutes']);
      expect(phrases('Bake fortyfive minutes')).toEqual([]);
    });
  });

  describe('skipped contexts', () => {
    it.each([
      'Yield: 10 servings (Prep: 20 mins | Cook: 35 mins)',
      'Prep Time: 10 min Cooking Time: 40 minutes',
      'Total Time: 6 hours 10 minutes',
      'Total: 1 hr 5 mins',
      '(Prep: 10 mins | Bake: 45–50 mins)',
      'Time: ~40 minutes',
      'Inactive: 4 hours',
      'Cool: 4 hours',
      'Ready in: about 30 minutes',
      'Stop the microwave every 15-20 seconds and stir.',
      'Stir every 5 minutes.',
    ])('%s', (text) => {
      expect(parseDurations(text)).toEqual([]);
    });

    it('still finds a duration in a step that starts with a label', () => {
      expect(phrases('Bake: Bake for 25 minutes at 425°F.')).toEqual(['25 minutes']);
    });
  });

  describe('limits', () => {
    it('skips zero', () => {
      expect(parseDurations('Bake 0 minutes')).toEqual([]);
    });

    it('allows up to a day, and skips longer', () => {
      expect(one('Marinate 24 hours')).toEqual(['24 hours', MAX_DURATION_SECONDS, MAX_DURATION_SECONDS]);
      expect(parseDurations('Marinate 48 hours')).toEqual([]);
      expect(parseDurations('Marinate 12-36 hours')).toEqual([]);
    });

    it('handles null-ish input', () => {
      expect(parseDurations(undefined as unknown as string)).toEqual([]);
    });
  });
});
