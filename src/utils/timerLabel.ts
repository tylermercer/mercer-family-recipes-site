/** How long a default timer label can be: enough for "Bake uncovered for 30-40 minutes". */
export const TIMER_LABEL_MAX_LENGTH = 48;

const ELLIPSIS = '…';
/** Where a sentence or clause ends: punctuation followed by a space (so "1.5" and "9:30" don't). */
const SENTENCE_END = /[.!?;:](?=\s|$)/g;

/**
 * A short label for a timer started from a phrase in a recipe step: the sentence around the
 * phrase, e.g. "Bake uncovered for 30-40 minutes" from "Top with cheese. Bake uncovered for 30-40
 * minutes." A long sentence is cut after the phrase, and if that's still too long it keeps the end
 * (with the phrase) behind an ellipsis.
 *
 * @param text The step's text.
 * @param start Where the phrase starts in it.
 * @param end Where the phrase ends.
 */
export function timerLabelFromStep(text: string, start: number, end: number, maxLength = TIMER_LABEL_MAX_LENGTH): string {
  let sentenceStart = 0;
  let sentenceEnd = text.length;
  for (const match of text.matchAll(SENTENCE_END)) {
    if (match.index < start) sentenceStart = match.index + 1;
    else if (match.index >= end) {
      sentenceEnd = match.index;
      break;
    }
  }

  const tidy = (s: string) => s.replace(/\s+/g, ' ').trim().replace(/[,–—-]+$/, '').trim();
  const sentence = tidy(text.slice(sentenceStart, sentenceEnd));
  if (sentence.length <= maxLength) return sentence;

  const upToPhrase = tidy(text.slice(sentenceStart, end));
  if (upToPhrase.length <= maxLength) return upToPhrase;

  // Keep the end, starting at a word boundary.
  const cut = upToPhrase.length - (maxLength - 1);
  let tail = upToPhrase.slice(cut);
  // Mid-word: start at the next word instead, unless that would eat into the phrase.
  if (upToPhrase[cut - 1] !== ' ') {
    const space = tail.indexOf(' ');
    if (space >= 0 && space < tail.length - (end - start)) tail = tail.slice(space + 1);
  }
  return ELLIPSIS + tail.trimStart();
}
