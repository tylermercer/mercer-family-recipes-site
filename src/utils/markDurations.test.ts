// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { DURATION_BUTTON_CLASS, markDurations, stepTextAround } from '@utils/markDurations';

function content(html: string) {
  const root = document.createElement('div');
  root.innerHTML = html;
  document.body.append(root);
  return root;
}

afterEach(() => {
  document.body.replaceChildren();
});

describe('markDurations', () => {
  it('wraps each duration in a button, keeping the text exactly', () => {
    const root = content('<ol><li>Bake for 30-40 minutes, then rest 5 min.</li></ol>');
    const before = root.textContent;
    const buttons = markDurations(root);
    expect(buttons.map((b) => b.textContent)).toEqual(['30-40 minutes', '5 min']);
    expect(root.textContent).toBe(before);
    expect(root.querySelector('li')!.innerHTML).toBe(
      'Bake for <button type="button" class="c-duration" data-timer-min="1800" data-timer-max="2400" aria-haspopup="dialog" aria-label="Set a timer for 30-40 minutes">30-40 minutes</button>, then rest <button type="button" class="c-duration" data-timer-min="300" data-timer-max="300" aria-haspopup="dialog" aria-label="Set a timer for 5 min">5 min</button>.',
    );
  });

  it('makes real, non-submitting buttons named for what they do', () => {
    const [button] = markDurations(content('<p>Simmer 10 minutes.</p>'));
    expect(button.tagName).toBe('BUTTON');
    expect(button.type).toBe('button');
    expect(button.classList.contains(DURATION_BUTTON_CLASS)).toBe(true);
    expect(button.getAttribute('aria-label')).toBe('Set a timer for 10 minutes');
    expect(button.getAttribute('aria-haspopup')).toBe('dialog');
  });

  it('returns the buttons in document order across nodes', () => {
    const root = content('<p>Boil 2 minutes.</p><p>Bake 1 hour, cool 15 min.</p>');
    expect(markDurations(root).map((b) => b.textContent)).toEqual(['2 minutes', '1 hour', '15 min']);
  });

  it('adds nothing when run again', () => {
    const root = content('<p>Simmer 10 minutes.</p>');
    markDurations(root);
    expect(markDurations(root)).toEqual([]);
    expect(root.querySelectorAll('button')).toHaveLength(1);
  });

  it('leaves text without durations alone', () => {
    const root = content('<p>Preheat to 350 degrees. Grease a 9x13 pan. Add 2 cups flour.</p>');
    const html = root.innerHTML;
    expect(markDurations(root)).toEqual([]);
    expect(root.innerHTML).toBe(html);
  });

  it('skips links, code, existing buttons, and scaled quantities', () => {
    const root = content(
      '<p><a href="/x">Bake 10 minutes</a> <code>5 min</code> <button>2 min</button> <span class="scaled-qty">1 hour</span> <span data-no-timers>3 min</span></p>',
    );
    expect(markDurations(root)).toEqual([]);
  });

  it('marks durations in a checklist row without touching its checkbox', () => {
    const root = content(
      '<ul class="contains-task-list"><li class="task-list-item"><input type="checkbox"> 1 lb beans, soaked 8 hours</li></ul>',
    );
    const [button] = markDurations(root);
    expect(button.textContent).toBe('8 hours');
    const item = root.querySelector('li')!;
    expect(item.firstElementChild!.matches('input[type="checkbox"]')).toBe(true);
    expect(item.textContent).toBe(' 1 lb beans, soaked 8 hours');
  });

  it('finds durations inside inline formatting', () => {
    const root = content('<p>Bake <strong>for 25 minutes</strong>.</p>');
    expect(markDurations(root).map((b) => b.parentElement!.tagName)).toEqual(['STRONG']);
  });
});

describe('stepTextAround', () => {
  it("gives the step's text and where the button's phrase sits in it", () => {
    const root = content('<ol><li>Top with <em>cheese</em>. Bake for 30-40 minutes.</li></ol>');
    const [button] = markDurations(root);
    const { text, start, end } = stepTextAround(button);
    expect(text).toBe('Top with cheese. Bake for 30-40 minutes.');
    expect(text.slice(start, end)).toBe('30-40 minutes');
  });

  it('uses the paragraph for a button inside inline formatting', () => {
    const root = content('<p>Rest. Bake <strong>for 25 minutes</strong> until golden.</p>');
    const [button] = markDurations(root);
    const { text, start, end } = stepTextAround(button);
    expect(text).toBe('Rest. Bake for 25 minutes until golden.');
    expect(text.slice(start, end)).toBe('25 minutes');
  });

  it("uses a block's data-step-text when it has one", () => {
    const root = content(
      '<table><tr><td data-step-text="Bake 20 minutes until golden."><b>bake</b><span>20 minutes</span></td></tr></table>',
    );
    const [button] = markDurations(root);
    const { text, start, end } = stepTextAround(button);
    expect(text).toBe('Bake 20 minutes until golden.');
    expect(text.slice(start, end)).toBe('20 minutes');
  });

  it('counts earlier duration buttons as plain text', () => {
    const root = content('<p>Boil 2 minutes, then simmer 10 minutes.</p>');
    const [, second] = markDurations(root);
    const { text, start } = stepTextAround(second);
    expect(text.slice(start)).toBe('10 minutes.');
  });
});
