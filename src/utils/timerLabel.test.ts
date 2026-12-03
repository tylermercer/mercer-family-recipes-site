import { describe, it, expect } from 'vitest';
import { TIMER_LABEL_MAX_LENGTH, timerLabelFromStep } from '@utils/timerLabel';

function label(text: string, phrase: string, maxLength?: number) {
  const start = text.indexOf(phrase);
  if (start < 0) throw new Error(`"${phrase}" not in text`);
  return timerLabelFromStep(text, start, start + phrase.length, maxLength);
}

describe('timerLabelFromStep', () => {
  it('uses the sentence around the phrase', () => {
    expect(label('Top with cheese. Bake uncovered for 30-40 minutes. Serve.', '30-40 minutes')).toBe(
      'Bake uncovered for 30-40 minutes',
    );
  });

  it('uses the whole text when it is one short sentence', () => {
    expect(label('Simmer for 10 minutes', '10 minutes')).toBe('Simmer for 10 minutes');
  });

  it('drops a "Step 2:" style lead-in', () => {
    expect(label('Step 2: Simmer for 10 minutes.', '10 minutes')).toBe('Simmer for 10 minutes');
  });

  it('keeps decimals and clock times inside the sentence', () => {
    expect(label('Rest. Bake 1.5 hours at 350.', '1.5 hours')).toBe('Bake 1.5 hours at 350');
  });

  it('splits on semicolons and other sentence ends', () => {
    expect(label('Stir in garlic; cook 1 minute! Add broth?', '1 minute')).toBe('cook 1 minute');
  });

  it('collapses whitespace and trailing commas', () => {
    expect(label('Cook  until\n soft, 5 minutes,', '5 minutes')).toBe('Cook until soft, 5 minutes');
  });

  it('cuts a long sentence after the phrase', () => {
    const text = 'Cook on low for 4-6 hours, until the meat falls apart and the sauce has thickened nicely.';
    expect(label(text, '4-6 hours')).toBe('Cook on low for 4-6 hours');
  });

  it('keeps the end, with the phrase, when even that is too long', () => {
    const text =
      'Once the onions are deeply golden and the kitchen smells wonderful, simmer for 20 minutes, then serve.';
    const result = label(text, '20 minutes');
    expect(result.startsWith('…')).toBe(true);
    expect(result.endsWith('simmer for 20 minutes')).toBe(true);
    expect(result.length).toBeLessThanOrEqual(TIMER_LABEL_MAX_LENGTH);
    // Starts on a whole word.
    expect(result).toMatch(/^…\S+/);
    expect(text).toContain(result.slice(1));
  });

  it('respects a custom maximum', () => {
    expect(label('Simmer for 10 minutes', '10 minutes', 12)).toBe('…10 minutes');
  });

  it('handles a phrase at the very start', () => {
    expect(label('10 minutes, covered.', '10 minutes')).toBe('10 minutes, covered');
  });
});
