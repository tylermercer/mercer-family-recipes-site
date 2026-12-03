// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { alertDialog, buildDialog, confirmDialog, promptDialog, showDialog } from '@utils/dialog';

/**
 * jsdom has no <dialog> behavior, so this stands in for the parts the module relies on:
 * showModal/close/returnValue, the close event, and a method="dialog" form closing its dialog with
 * the submitter's value.
 */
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
    // A handler that cancelled the submit keeps the dialog open, as in browsers.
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

describe('confirmDialog', () => {
  it('shows a modal named by its title and described by its message', () => {
    void confirmDialog({ title: 'Delete "Soups"?', message: 'Its recipes stay.', confirmLabel: 'Delete list' });
    const dialog = openDialog();
    expect(dialog.open).toBe(true);
    expect(dialog.getAttribute('role')).toBe('alertdialog');
    expect(document.getElementById(dialog.getAttribute('aria-labelledby')!)?.textContent).toBe('Delete "Soups"?');
    expect(document.getElementById(dialog.getAttribute('aria-describedby')!)?.textContent).toBe('Its recipes stay.');
  });

  it('leaves out the description when there is no message', () => {
    void confirmDialog({ title: 'Sure?', confirmLabel: 'Yes' });
    expect(openDialog().hasAttribute('aria-describedby')).toBe(false);
  });

  it('resolves true when confirmed, and removes the dialog', async () => {
    const result = confirmDialog({ title: 'Sure?', confirmLabel: 'Do it' });
    buttonNamed('Do it').click();
    expect(await result).toBe(true);
    expect(document.querySelector('dialog')).toBeNull();
  });

  it('resolves false on Cancel', async () => {
    const result = confirmDialog({ title: 'Sure?', confirmLabel: 'Do it', cancelLabel: 'Keep it' });
    buttonNamed('Keep it').click();
    expect(await result).toBe(false);
  });

  it('resolves false when closed without a choice (Escape)', async () => {
    const result = confirmDialog({ title: 'Sure?', confirmLabel: 'Do it' });
    openDialog().close();
    expect(await result).toBe(false);
  });

  it('resolves false on a backdrop click, but not a click inside the panel', async () => {
    const result = confirmDialog({ title: 'Sure?', confirmLabel: 'Do it' });
    const dialog = openDialog();
    dialog.querySelector('h2')!.click();
    expect(dialog.open).toBe(true);
    dialog.click();
    expect(await result).toBe(false);
  });

  it('starts focus on Cancel for a destructive action', () => {
    void confirmDialog({ title: 'Delete?', confirmLabel: 'Delete', danger: true });
    expect(document.activeElement).toBe(buttonNamed('Cancel'));
    expect(buttonNamed('Delete').className).toBe('button-danger');
  });

  it('starts focus on the confirming button otherwise', () => {
    void confirmDialog({ title: 'Continue?', confirmLabel: 'Continue' });
    expect(document.activeElement).toBe(buttonNamed('Continue'));
  });

  it('puts Cancel before the confirming button, and only the latter submits', () => {
    void confirmDialog({ title: 'Sure?', confirmLabel: 'Do it' });
    const buttons = [...openDialog().querySelectorAll('button')];
    expect(buttons.map((b) => [b.textContent, b.type])).toEqual([
      ['Cancel', 'button'],
      ['Do it', 'submit'],
    ]);
  });

  it('returns focus to the element that had it', async () => {
    const opener = document.createElement('button');
    document.body.append(opener);
    opener.focus();
    const result = confirmDialog({ title: 'Sure?', confirmLabel: 'Do it' });
    buttonNamed('Cancel').click();
    await result;
    expect(document.activeElement).toBe(opener);
  });

  it('does not try to focus an opener that is gone', async () => {
    const opener = document.createElement('button');
    document.body.append(opener);
    opener.focus();
    const result = confirmDialog({ title: 'Sure?', confirmLabel: 'Do it' });
    opener.remove();
    buttonNamed('Do it').click();
    expect(await result).toBe(true);
  });

  it('gives each dialog its own ids', () => {
    const first = buildDialog({ title: 'A', message: 'a', confirmLabel: 'OK', cancelLabel: null });
    const second = buildDialog({ title: 'B', message: 'b', confirmLabel: 'OK', cancelLabel: null });
    expect(first.dialog.getAttribute('aria-labelledby')).not.toBe(second.dialog.getAttribute('aria-labelledby'));
  });

  it('treats text in the title and message as text, not markup', () => {
    void confirmDialog({ title: '<img src=x>', message: '<b>hi</b>', confirmLabel: 'OK' });
    expect(openDialog().querySelector('img, b')).toBeNull();
  });
});

describe('alertDialog', () => {
  it('has one button, and resolves once closed', async () => {
    const result = alertDialog({ title: "Couldn't save", message: 'Storage is blocked.' });
    expect([...openDialog().querySelectorAll('button')].map((b) => b.textContent)).toEqual(['OK']);
    buttonNamed('OK').click();
    await expect(result).resolves.toBeUndefined();
    expect(document.querySelector('dialog')).toBeNull();
  });

  it('takes a custom button label', () => {
    void alertDialog({ title: 'Done', closeLabel: 'Got it' });
    expect(buttonNamed('Got it')).toBeTruthy();
  });
});

describe('showDialog', () => {
  it('clears a returnValue left from an earlier use', async () => {
    const parts = buildDialog({ title: 'A', confirmLabel: 'OK', cancelLabel: 'Cancel' });
    parts.dialog.returnValue = 'confirm';
    const result = showDialog(parts);
    parts.dialog.close();
    expect(await result).toBe(false);
  });
});

describe('promptDialog', () => {
  function field() {
    return openDialog().querySelector('input')!;
  }

  function submit() {
    openDialog().querySelector('form')!.requestSubmit(buttonNamed('Rename'));
  }

  const base = { title: 'Rename list', label: 'Name', confirmLabel: 'Rename' };

  it('labels the field, starts with the given text selected, and focuses it', () => {
    void promptDialog({ ...base, value: 'Soups', maxLength: 60 });
    const input = field();
    expect(openDialog().getAttribute('role')).toBe('dialog');
    expect(openDialog().querySelector(`label[for="${input.id}"]`)?.textContent).toBe('Name');
    expect(input.value).toBe('Soups');
    expect(input.maxLength).toBe(60);
    expect(document.activeElement).toBe(input);
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, 5]);
  });

  it('resolves to the text when confirmed', async () => {
    const result = promptDialog({ ...base, value: 'Soups' });
    field().value = 'Stews';
    submit();
    expect(await result).toBe('Stews');
  });

  it('resolves null when cancelled', async () => {
    const result = promptDialog({ ...base, value: 'Soups' });
    buttonNamed('Cancel').click();
    expect(await result).toBeNull();
  });

  it('keeps the dialog open with an error tied to the field when validation fails', () => {
    void promptDialog({ ...base, validate: (v) => (v.trim() ? null : 'Give the list a name.') });
    submit();
    const input = field();
    const error = document.getElementById(input.getAttribute('aria-describedby')!)!;
    expect(openDialog().open).toBe(true);
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(error.textContent).toBe('Give the list a name.');
    expect(error.hidden).toBe(false);
    expect(error.getAttribute('aria-live')).toBe('assertive');
    expect(document.activeElement).toBe(input);
  });

  it('clears the error once the text is edited, then accepts valid text', async () => {
    const result = promptDialog({ ...base, validate: (v) => (v === 'ok' ? null : 'Nope.') });
    submit();
    const input = field();
    input.value = 'ok';
    input.dispatchEvent(new Event('input'));
    expect(input.hasAttribute('aria-invalid')).toBe(false);
    expect(input.hasAttribute('aria-describedby')).toBe(false);
    submit();
    expect(await result).toBe('ok');
  });

  it('does not validate on cancel', async () => {
    const validate = vi.fn(() => 'Nope.');
    const result = promptDialog({ ...base, validate });
    buttonNamed('Cancel').click();
    expect(await result).toBeNull();
    expect(validate).not.toHaveBeenCalled();
  });
});
