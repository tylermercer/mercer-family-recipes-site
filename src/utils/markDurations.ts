import { parseDurations } from '@utils/parseDurations';

/**
 * Turns the cooking durations in a recipe's text ("for 30-40 minutes") into buttons that open the
 * timer setup dialog. Runs in the browser on the rendered recipe, so with JavaScript off (and in
 * the HTML Pagefind indexes) the text is just text.
 *
 * Each phrase becomes a <button type="button" class="c-duration"> holding the same text, with the
 * duration in data attributes. Text inside links, buttons, form fields, code, and the recipe
 * scaler's quantities is left alone. A phrase split across elements ("<b>30</b> minutes") isn't
 * found.
 */

export const DURATION_BUTTON_CLASS = 'c-duration';

const SKIP = 'a, button, input, textarea, select, label, code, pre, script, style, svg, .scaled-qty, [data-no-timers]';

/** Wraps each duration under root in a button. Returns the new buttons; running it again adds none. */
export function markDurations(root: Element): HTMLButtonElement[] {
  const doc = root.ownerDocument;
  const view = doc.defaultView!;
  const walker = doc.createTreeWalker(root, view.NodeFilter.SHOW_TEXT, {
    acceptNode: (node) =>
      node.parentElement?.closest(SKIP) ? view.NodeFilter.FILTER_REJECT
        : view.NodeFilter.FILTER_ACCEPT,
  });
  const textNodes: Text[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) textNodes.push(node as Text);

  const buttons: HTMLButtonElement[] = [];
  for (const node of textNodes) {
    const matches = parseDurations(node.data);
    const inNode: HTMLButtonElement[] = [];
    // Right to left, so earlier offsets stay valid as the node is split.
    for (const match of matches.reverse()) {
      const phrase = node.splitText(match.start);
      phrase.splitText(match.end - match.start);
      const button = doc.createElement('button');
      button.type = 'button';
      button.className = DURATION_BUTTON_CLASS;
      button.dataset.timerMin = String(match.min);
      button.dataset.timerMax = String(match.max);
      button.setAttribute('aria-haspopup', 'dialog');
      button.setAttribute('aria-label', `Set a timer for ${match.text}`);
      phrase.replaceWith(button);
      button.append(phrase);
      inNode.unshift(button);
    }
    buttons.push(...inNode);
  }
  return buttons;
}

const STEP_BLOCK = 'li, p, td, th, dd, dt, blockquote, h1, h2, h3, h4, h5, h6';

/**
 * The text of the step a duration button sits in (its list item or paragraph), with where the
 * button's own text starts and ends in it. For a timer's default label.
 *
 * A block can give its step's text in `data-step-text` instead, when its own text isn't a sentence:
 * a "Recipe at a glance" step cell shows "bake / 20 minutes / hands off", but its step reads
 * "Bake 20 minutes until golden."
 */
export function stepTextAround(button: Element): { text: string; start: number; end: number } {
  const own = button.textContent ?? '';
  const given = button.closest<HTMLElement>('[data-step-text]')?.dataset.stepText;
  const at = given?.indexOf(own) ?? -1;
  if (given && own && at >= 0) return { text: given, start: at, end: at + own.length };

  const block = button.parentElement?.closest(STEP_BLOCK) ?? button.parentElement ?? button;
  const range = button.ownerDocument.createRange();
  range.selectNodeContents(block);
  range.setEndBefore(button);
  const before = range.toString();
  range.selectNodeContents(block);
  range.setStartAfter(button);
  const after = range.toString();
  return { text: before + own + after, start: before.length, end: before.length + own.length };
}
