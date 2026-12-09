import { buildDialog, showDialog } from '@utils/dialog';
import { MAX_TIMER_SECONDS, formatDuration, formatDurationRange } from '@utils/timers';

/**
 * The "Set a timer" dialog, opened from a duration in a recipe. Built on the site's modal dialog
 * (dialog.ts), so it gets the same focus handling, Escape and backdrop cancel, and focus return.
 *
 * It's prefilled from the phrase: a range starts at its low end and says what the range was. The
 * time is split into fields (hours only for an hour or more; seconds only for short or uneven
 * times), plus an optional label. Errors use the dialog's error pattern: a message under the
 * fields in --color-danger, announced, and tied to the fields.
 */

export interface TimerSetupOptions {
  /** The duration in seconds; for a range, its low end. */
  min: number;
  /** The high end of a range, or equal to min. */
  max: number;
  /** The label field's starting text. */
  label: string;
  /** Used when the label is left empty. */
  fallbackLabel?: string;
}

export interface TimerSetup {
  seconds: number;
  label: string;
}

export const TIMER_LABEL_FIELD_MAX_LENGTH = 60;

export type TimerFields = Partial<Record<'hours' | 'minutes' | 'seconds', string>>;

/**
 * Reads the time fields into seconds. Blank fields count as zero. Returns an error message (and
 * which fields are at fault) for anything that isn't a whole number, a zero total, or a total over
 * the maximum.
 */
export function parseTimerFields(
  fields: TimerFields,
): { seconds: number } | { error: string; fields: (keyof TimerFields)[] } {
  const units = { hours: 3600, minutes: 60, seconds: 1 } as const;
  let total = 0;
  const present = (Object.keys(units) as (keyof TimerFields)[]).filter((key) => fields[key] !== undefined);
  const bad = present.filter((key) => !/^\d*$/.test(fields[key]!.trim()));
  if (bad.length) return { error: 'Enter the time in whole numbers.', fields: bad };
  for (const key of present) total += Number(fields[key]!.trim() || 0) * units[key];
  if (total <= 0) return { error: 'Set a time longer than zero.', fields: present };
  if (total > MAX_TIMER_SECONDS) {
    return { error: `Timers can run for up to ${formatDuration(MAX_TIMER_SECONDS)}.`, fields: present };
  }
  return { seconds: total };
}

/** Which time fields to show for a duration: hours from an hour up, seconds for short or uneven times. */
export function timerFieldsFor(min: number, max: number): (keyof TimerFields)[] {
  const fields: (keyof TimerFields)[] = [];
  if (max >= 3600) fields.push('hours');
  fields.push('minutes');
  if (min < 600 || min % 60 !== 0) fields.push('seconds');
  return fields;
}

/** What the dialog says about the phrase it came from. */
export function timerSetupMessage(min: number, max: number): string {
  return min === max
    ? `The recipe says ${formatDuration(min)}.`
    : `The recipe says ${formatDurationRange(min, max)}, so this starts at ${formatDuration(min)}.`;
}

const FIELD_LABELS = { hours: 'Hours', minutes: 'Minutes', seconds: 'Seconds' } as const;

/** Asks how long a timer should run and what to call it. Resolves to the choice, or null if cancelled. */
export function timerSetupDialog(options: TimerSetupOptions, doc: Document = document): Promise<TimerSetup | null> {
  const parts = buildDialog(
    {
      title: 'Set a timer',
      message: timerSetupMessage(options.min, options.max),
      confirmLabel: 'Start timer',
      cancelLabel: 'Cancel',
      role: 'dialog',
    },
    doc,
  );
  const { dialog, form, body } = parts;
  const id = dialog.getAttribute('aria-labelledby')!.replace(/-title$/, '');
  const create = <K extends keyof HTMLElementTagNameMap>(
    tag: K,
    props: Partial<HTMLElementTagNameMap[K]> = {},
  ): HTMLElementTagNameMap[K] => Object.assign(doc.createElement(tag), props);

  const fieldset = create('fieldset', { className: 'c-timer-time' });
  fieldset.append(create('legend', { className: 'u-label', textContent: 'Time' }));
  const row = create('div', { className: 'c-timer-time-fields' });
  fieldset.append(row);

  const values = {
    hours: Math.floor(options.min / 3600),
    minutes: Math.floor((options.min % 3600) / 60),
    seconds: options.min % 60,
  };
  const shown = timerFieldsFor(options.min, options.max);
  // Without an hours field, the minutes field holds the whole minutes.
  if (!shown.includes('hours')) values.minutes += values.hours * 60;
  if (!shown.includes('seconds')) values.minutes += Math.round(values.seconds / 60);

  const inputs = {} as Record<keyof TimerFields, HTMLInputElement>;
  for (const key of shown) {
    const input = create('input', {
      type: 'text',
      id: `${id}-${key}`,
      name: key,
      value: String(values[key]),
      autocomplete: 'off',
      inputMode: 'numeric',
    });
    input.setAttribute('pattern', '[0-9]*');
    input.setAttribute('enterkeyhint', 'go');
    input.maxLength = 4;
    const label = create('label', { htmlFor: input.id, className: 'c-timer-time-field' });
    label.append(input, create('span', { className: 'u-label', textContent: FIELD_LABELS[key] }));
    row.append(label);
    inputs[key] = input;
  }

  const labelId = `${id}-label`;
  const labelLabel = create('label', { htmlFor: labelId, className: 'u-label', textContent: 'Label (optional)' });
  const labelInput = create('input', {
    type: 'text',
    id: labelId,
    name: 'label',
    value: options.label,
    autocomplete: 'off',
    maxLength: TIMER_LABEL_FIELD_MAX_LENGTH,
  });
  labelInput.setAttribute('enterkeyhint', 'go');
  const labelGroup = create('div', { className: 'l-stack l-space-3xs' });
  labelGroup.append(labelLabel, labelInput);

  const error = create('p', { id: `${id}-error`, className: 'c-dialog-error' });
  error.setAttribute('aria-live', 'assertive');
  error.hidden = true;

  body.append(fieldset, error, labelGroup);
  body.classList.replace('l-space-2xs', 'l-space-s');
  body.hidden = false;

  // Start on the main time field, with its value selected so typing replaces it.
  parts.confirmButton.autofocus = false;
  const first = inputs.minutes;
  first.autofocus = true;

  const timeInputs = Object.values(inputs);
  function setError(message: string | null, at: (keyof TimerFields)[] = []) {
    error.textContent = message ?? '';
    error.hidden = !message;
    for (const [key, input] of Object.entries(inputs) as [keyof TimerFields, HTMLInputElement][]) {
      if (message && at.includes(key)) {
        input.setAttribute('aria-invalid', 'true');
        input.setAttribute('aria-describedby', error.id);
      } else {
        input.removeAttribute('aria-invalid');
        input.removeAttribute('aria-describedby');
      }
    }
  }

  function read() {
    const fields: TimerFields = {};
    for (const [key, input] of Object.entries(inputs) as [keyof TimerFields, HTMLInputElement][]) {
      fields[key] = input.value;
    }
    return parseTimerFields(fields);
  }

  for (const input of timeInputs) input.addEventListener('input', () => setError(null));
  form.addEventListener('submit', (event) => {
    const result = read();
    if (!('error' in result)) return;
    event.preventDefault();
    setError(result.error, result.fields);
    inputs[result.fields[0]].focus();
  });

  const opened = showDialog(parts, doc);
  first.select();
  return opened.then((confirmed) => {
    if (!confirmed) return null;
    const result = read();
    if ('error' in result) return null;
    const label = labelInput.value.trim() || options.fallbackLabel || 'Timer';
    return { seconds: result.seconds, label };
  });
}
