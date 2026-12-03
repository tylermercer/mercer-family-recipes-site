// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import {
  TIMER_LABEL_FIELD_MAX_LENGTH,
  parseTimerFields,
  timerFieldsFor,
  timerSetupDialog,
  timerSetupMessage,
} from '@utils/timerDialog';

/** jsdom has no <dialog> behavior; the same stand-in as dialog.test.ts. */
beforeAll(() => {
  const proto = HTMLDialogElement.prototype as HTMLDialogElement & { _returnValue?: string };
  Object.defineProperty(proto, 'returnValue', {
    configurable: true,
    get() {
      return this._returnValue ?? '';
    },
    set(value: string) {
      this._returnValue = value;
    },
  });
  proto.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
    this.querySelector<HTMLElement>('[autofocus]')?.focus();
  };
  proto.close = function (this: HTMLDialogElement, value?: string) {
    if (!this.hasAttribute('open')) return;
    if (value !== undefined) this.returnValue = value;
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
  document.addEventListener('submit', (event) => {
    const form = event.target as HTMLFormElement;
    if (form.getAttribute('method') !== 'dialog') return;
    const cancelled = event.defaultPrevented;
    event.preventDefault();
    if (cancelled) return;
    const submitter = (event as SubmitEvent).submitter as HTMLButtonElement | null;
    form.closest('dialog')?.close(submitter?.value ?? '');
  });
});

afterEach(() => {
  document.body.replaceChildren();
});

function openDialog() {
  const dialog = document.querySelector('dialog');
  if (!dialog) throw new Error('no dialog open');
  return dialog;
}

function buttonNamed(name: string) {
  const button = [...openDialog().querySelectorAll('button')].find((b) => b.textContent === name);
  if (!button) throw new Error(`no button "${name}"`);
  return button;
}

function fieldLabeled(name: string) {
  const label = [...openDialog().querySelectorAll('label')].find((l) => l.textContent === name);
  if (!label) throw new Error(`no field "${name}"`);
  return document.getElementById(label.htmlFor) as HTMLInputElement;
}

function fieldNames() {
  return [...openDialog().querySelectorAll('label')].map((l) => l.textContent);
}

function setValue(input: HTMLInputElement, value: string) {
  input.value = value;
  input.dispatchEvent(new Event('input'));
}

function start() {
  openDialog().querySelector('form')!.requestSubmit(buttonNamed('Start timer'));
}

describe('parseTimerFields', () => {
  it('adds up the fields', () => {
    expect(parseTimerFields({ hours: '1', minutes: '15', seconds: '30' })).toEqual({ seconds: 4530 });
    expect(parseTimerFields({ minutes: '90' })).toEqual({ seconds: 5400 });
  });

  it('reads blank fields as zero and ignores surrounding spaces', () => {
    expect(parseTimerFields({ hours: '', minutes: ' 5 ', seconds: '' })).toEqual({ seconds: 300 });
  });

  it('rejects anything but whole numbers, naming the bad fields', () => {
    expect(parseTimerFields({ minutes: '1.5', seconds: '-3' })).toEqual({
      error: 'Enter the time in whole numbers.',
      fields: ['minutes', 'seconds'],
    });
    expect(parseTimerFields({ minutes: 'ten' })).toMatchObject({ fields: ['minutes'] });
  });

  it('rejects zero', () => {
    expect(parseTimerFields({ minutes: '0', seconds: '' })).toEqual({
      error: 'Set a time longer than zero.',
      fields: ['minutes', 'seconds'],
    });
    expect(parseTimerFields({})).toMatchObject({ error: 'Set a time longer than zero.' });
  });

  it('rejects more than a day', () => {
    expect(parseTimerFields({ hours: '24' })).toEqual({ seconds: 86400 });
    expect(parseTimerFields({ hours: '24', seconds: '1' })).toEqual({
      error: 'Timers can run for up to 24 hours.',
      fields: ['hours', 'seconds'],
    });
  });
});

describe('timerFieldsFor', () => {
  it.each([
    [600, 600, ['minutes']],
    [1800, 2400, ['minutes']],
    [30, 60, ['minutes', 'seconds']],
    [300, 300, ['minutes', 'seconds']],
    [90 * 60 + 30, 90 * 60 + 30, ['hours', 'minutes', 'seconds']],
    [1800, 3600, ['hours', 'minutes']],
    [14400, 21600, ['hours', 'minutes']],
  ])('%i–%i → %j', (min, max, fields) => {
    expect(timerFieldsFor(min, max)).toEqual(fields);
  });
});

describe('timerSetupMessage', () => {
  it('states a single value', () => {
    expect(timerSetupMessage(600, 600)).toBe('The recipe says 10 minutes.');
  });

  it('states a range and that it starts at the low end', () => {
    expect(timerSetupMessage(1800, 2400)).toBe('The recipe says 30–40 minutes, so this starts at 30 minutes.');
  });
});

describe('timerSetupDialog', () => {
  it('is a modal named "Set a timer" and described by what the recipe says', () => {
    void timerSetupDialog({ min: 1800, max: 2400, label: 'Bake for 30-40 minutes' });
    const dialog = openDialog();
    expect(dialog.open).toBe(true);
    expect(dialog.getAttribute('role')).toBe('dialog');
    expect(document.getElementById(dialog.getAttribute('aria-labelledby')!)?.textContent).toBe('Set a timer');
    expect(document.getElementById(dialog.getAttribute('aria-describedby')!)?.textContent).toBe(
      'The recipe says 30–40 minutes, so this starts at 30 minutes.',
    );
    expect([...dialog.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Cancel', 'Start timer']);
  });

  it('prefills the low end of a range, focused and selected', () => {
    void timerSetupDialog({ min: 1800, max: 2400, label: 'Bake' });
    expect(fieldNames()).toEqual(['Minutes', 'Label (optional)']);
    const minutes = fieldLabeled('Minutes');
    expect(minutes.value).toBe('30');
    expect(minutes.inputMode).toBe('numeric');
    expect(document.activeElement).toBe(minutes);
    expect([minutes.selectionStart, minutes.selectionEnd]).toEqual([0, 2]);
  });

  it('groups the time fields under a "Time" legend', () => {
    void timerSetupDialog({ min: 4500, max: 4500, label: 'x' });
    const fieldset = openDialog().querySelector('fieldset')!;
    expect(fieldset.querySelector('legend')?.textContent).toBe('Time');
    expect(fieldset.querySelectorAll('input')).toHaveLength(2);
  });

  it('splits longer and uneven times across hours, minutes, and seconds', () => {
    void timerSetupDialog({ min: 3600 + 15 * 60 + 30, max: 3600 + 15 * 60 + 30, label: 'x' });
    expect(fieldNames()).toEqual(['Hours', 'Minutes', 'Seconds', 'Label (optional)']);
    expect(['Hours', 'Minutes', 'Seconds'].map((name) => fieldLabeled(name).value)).toEqual(['1', '15', '30']);
  });

  it('prefills the label, limited in length', () => {
    void timerSetupDialog({ min: 600, max: 600, label: 'Simmer for 10 minutes' });
    const label = fieldLabeled('Label (optional)');
    expect(label.value).toBe('Simmer for 10 minutes');
    expect(label.maxLength).toBe(TIMER_LABEL_FIELD_MAX_LENGTH);
  });

  it('resolves to the edited time and label when started', async () => {
    const result = timerSetupDialog({ min: 1800, max: 2400, label: 'Bake' });
    setValue(fieldLabeled('Minutes'), '35');
    setValue(fieldLabeled('Label (optional)'), '  Lasagna  ');
    start();
    expect(await result).toEqual({ seconds: 2100, label: 'Lasagna' });
    expect(document.querySelector('dialog')).toBeNull();
  });

  it('uses the fallback label when the label is cleared', async () => {
    const result = timerSetupDialog({ min: 600, max: 600, label: 'Simmer', fallbackLabel: 'Chili' });
    setValue(fieldLabeled('Label (optional)'), ' ');
    start();
    expect(await result).toEqual({ seconds: 600, label: 'Chili' });
  });

  it('falls back to "Timer" with no fallback label', async () => {
    const result = timerSetupDialog({ min: 600, max: 600, label: '' });
    start();
    expect(await result).toEqual({ seconds: 600, label: 'Timer' });
  });

  it('resolves null when cancelled', async () => {
    const result = timerSetupDialog({ min: 600, max: 600, label: 'x' });
    buttonNamed('Cancel').click();
    expect(await result).toBeNull();
  });

  it('keeps the dialog open with an announced error tied to the fields when the time is zero', () => {
    void timerSetupDialog({ min: 30, max: 30, label: 'x' });
    setValue(fieldLabeled('Minutes'), '0');
    setValue(fieldLabeled('Seconds'), '');
    start();
    expect(openDialog().open).toBe(true);
    const minutes = fieldLabeled('Minutes');
    const error = document.getElementById(minutes.getAttribute('aria-describedby')!)!;
    expect(error.textContent).toBe('Set a time longer than zero.');
    expect(error.hidden).toBe(false);
    expect(error.getAttribute('aria-live')).toBe('assertive');
    expect(minutes.getAttribute('aria-invalid')).toBe('true');
    expect(fieldLabeled('Seconds').getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(minutes);
  });

  it('marks only the field that is not a whole number, and focuses it', () => {
    void timerSetupDialog({ min: 30, max: 30, label: 'x' });
    setValue(fieldLabeled('Seconds'), '2.5');
    start();
    expect(fieldLabeled('Minutes').hasAttribute('aria-invalid')).toBe(false);
    expect(fieldLabeled('Seconds').getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(fieldLabeled('Seconds'));
  });

  it('rejects more than the maximum', () => {
    void timerSetupDialog({ min: 600, max: 600, label: 'x' });
    setValue(fieldLabeled('Minutes'), '1441');
    start();
    expect(openDialog().querySelector('.c-dialog-error')?.textContent).toBe('Timers can run for up to 24 hours.');
  });

  it('clears the error on edit, then starts', async () => {
    const result = timerSetupDialog({ min: 600, max: 600, label: 'x' });
    setValue(fieldLabeled('Minutes'), '0');
    start();
    setValue(fieldLabeled('Minutes'), '2');
    const minutes = fieldLabeled('Minutes');
    expect(minutes.hasAttribute('aria-invalid')).toBe(false);
    expect(minutes.hasAttribute('aria-describedby')).toBe(false);
    expect((openDialog().querySelector('.c-dialog-error') as HTMLElement).hidden).toBe(true);
    start();
    expect(await result).toEqual({ seconds: 120, label: 'x' });
  });

  it('returns focus to the duration button that opened it', async () => {
    const opener = document.createElement('button');
    document.body.append(opener);
    opener.focus();
    const result = timerSetupDialog({ min: 600, max: 600, label: 'x' });
    buttonNamed('Cancel').click();
    await result;
    expect(document.activeElement).toBe(opener);
  });
});
