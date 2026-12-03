/**
 * Modal dialogs, in place of the browser's confirm() and alert(), which can't be styled, read
 * "localhost says…" or the domain, and are suppressed in some installed-app contexts.
 *
 * Built on the native <dialog> opened with showModal(), which gives the accessibility basics for
 * free: the rest of the page is inert, focus stays inside, Escape cancels, and it's announced as a
 * dialog. On top of that, these:
 * - name the dialog by its title and describe it by its message (aria-labelledby/-describedby);
 * - use role="alertdialog", since each one interrupts to ask for a decision;
 * - start focus on the safe choice (Cancel) when the action is destructive;
 * - close as a cancel when the backdrop is clicked;
 * - hand focus back to whatever had it before, once closed.
 *
 * The dialog is made when it opens and removed when it closes. Styles are in base.scss (.c-dialog).
 */

export interface ConfirmDialogOptions {
  title: string;
  message?: string;
  /** The confirming button's label. Name the action ("Delete list"), not "OK". */
  confirmLabel: string;
  cancelLabel?: string;
  /** Style the confirming button as destructive, and start focus on Cancel. */
  danger?: boolean;
}

export interface AlertDialogOptions {
  title: string;
  message?: string;
  closeLabel?: string;
}

const CONFIRM = 'confirm';

let nextId = 0;

function element<K extends keyof HTMLElementTagNameMap>(
  doc: Document,
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
): HTMLElementTagNameMap[K] {
  return Object.assign(doc.createElement(tag), props);
}

/** The parts of a dialog, for a variant (like a text prompt) to fill in before it opens. */
export interface DialogParts {
  dialog: HTMLDialogElement;
  form: HTMLFormElement;
  /** Where extra content goes: after the message, before the buttons. */
  body: HTMLElement;
  cancelButton: HTMLButtonElement | null;
  confirmButton: HTMLButtonElement;
}

export interface BuildDialogOptions {
  title: string;
  message?: string;
  confirmLabel: string;
  /** Null for a single-button dialog (an alert). */
  cancelLabel: string | null;
  danger?: boolean;
  role?: 'dialog' | 'alertdialog';
}

/** Builds a dialog's markup, without adding it to the page. */
export function buildDialog(options: BuildDialogOptions, doc: Document = document): DialogParts {
  const id = `dialog-${++nextId}`;
  const dialog = element(doc, 'dialog', { className: 'c-dialog' });
  dialog.setAttribute('role', options.role ?? 'alertdialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-labelledby', `${id}-title`);

  const form = element(doc, 'form', { method: 'dialog', className: 'c-dialog-panel l-stack l-space-s' });
  form.noValidate = true;
  const title = element(doc, 'h2', { id: `${id}-title`, className: 'c-dialog-title', textContent: options.title });
  form.append(title);
  if (options.message) {
    form.append(element(doc, 'p', { id: `${id}-message`, textContent: options.message }));
    dialog.setAttribute('aria-describedby', `${id}-message`);
  }

  const body = element(doc, 'div', { className: 'l-stack l-space-2xs' });
  body.hidden = true;
  form.append(body);

  const actions = element(doc, 'div', { className: 'c-dialog-actions' });
  // Cancel isn't a submit button, so Enter in a field confirms rather than cancels.
  const cancelButton =
    options.cancelLabel === null
      ? null
      : element(doc, 'button', { type: 'button', className: 'button-secondary', textContent: options.cancelLabel });
  const confirmButton = element(doc, 'button', {
    type: 'submit',
    value: CONFIRM,
    className: options.danger ? 'button-danger' : '',
    textContent: options.confirmLabel,
  });
  if (cancelButton) actions.append(cancelButton);
  actions.append(confirmButton);
  form.append(actions);
  dialog.append(form);

  cancelButton?.addEventListener('click', () => dialog.close());
  // A click on the dialog element itself is outside the panel, on the backdrop.
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });

  // Destructive: start on Cancel. Otherwise the first field if any (set by the variant), else confirm.
  (options.danger && cancelButton ? cancelButton : confirmButton).autofocus = true;

  return { dialog, form, body, cancelButton, confirmButton };
}

/**
 * Shows a built dialog and resolves with whether it was confirmed, once it closes. Escape, Cancel,
 * and the backdrop all count as not confirmed. The dialog is removed afterward, and focus goes back
 * to where it was.
 */
export function showDialog({ dialog }: Pick<DialogParts, 'dialog'>, doc: Document = document): Promise<boolean> {
  const returnFocus = doc.activeElement instanceof HTMLElement ? doc.activeElement : null;
  return new Promise((resolve) => {
    dialog.addEventListener(
      'close',
      () => {
        const confirmed = dialog.returnValue === CONFIRM;
        dialog.remove();
        if (returnFocus?.isConnected) returnFocus.focus();
        resolve(confirmed);
      },
      { once: true },
    );
    dialog.returnValue = '';
    doc.body.append(dialog);
    dialog.showModal();
  });
}

/** Asks the user to confirm an action. Resolves to true only if they chose the confirming button. */
export function confirmDialog(options: ConfirmDialogOptions, doc: Document = document): Promise<boolean> {
  const parts = buildDialog({ ...options, cancelLabel: options.cancelLabel ?? 'Cancel' }, doc);
  return showDialog(parts, doc);
}

/** Tells the user something that needs acknowledging, such as an error. Resolves once closed. */
export async function alertDialog(options: AlertDialogOptions, doc: Document = document): Promise<void> {
  const parts = buildDialog(
    { title: options.title, message: options.message, confirmLabel: options.closeLabel ?? 'OK', cancelLabel: null },
    doc,
  );
  await showDialog(parts, doc);
}

export interface PromptDialogOptions {
  title: string;
  message?: string;
  /** The field's visible label. */
  label: string;
  /** The field's starting text, selected so typing replaces it. */
  value?: string;
  confirmLabel: string;
  cancelLabel?: string;
  maxLength?: number;
  /**
   * Checks the text when the user confirms. Return an error message to keep the dialog open and
   * show it under the field, or null to accept.
   */
  validate?: (value: string) => string | null;
}

/**
 * Asks the user for a line of text. Resolves to the text if they confirm (and it passes validate),
 * or null if they cancel. An error is tied to the field (aria-invalid, aria-describedby), announced,
 * and cleared as soon as they edit.
 */
export function promptDialog(options: PromptDialogOptions, doc: Document = document): Promise<string | null> {
  const parts = buildDialog(
    { ...options, cancelLabel: options.cancelLabel ?? 'Cancel', role: 'dialog' },
    doc,
  );
  const { dialog, form, body } = parts;
  const id = dialog.getAttribute('aria-labelledby')!.replace(/-title$/, '');

  const label = element(doc, 'label', { htmlFor: `${id}-field`, className: 'u-label', textContent: options.label });
  const input = element(doc, 'input', {
    type: 'text',
    id: `${id}-field`,
    name: 'value',
    value: options.value ?? '',
    autocomplete: 'off',
    autofocus: true,
  });
  input.setAttribute('enterkeyhint', 'done');
  if (options.maxLength) input.maxLength = options.maxLength;
  const error = element(doc, 'p', { id: `${id}-error`, className: 'c-dialog-error' });
  error.setAttribute('aria-live', 'assertive');
  error.hidden = true;
  body.append(label, input, error);
  body.hidden = false;
  // The field takes first focus, not the button.
  parts.confirmButton.autofocus = false;

  function setError(message: string | null) {
    error.textContent = message ?? '';
    error.hidden = !message;
    if (message) {
      input.setAttribute('aria-invalid', 'true');
      input.setAttribute('aria-describedby', error.id);
    } else {
      input.removeAttribute('aria-invalid');
      input.removeAttribute('aria-describedby');
    }
  }

  input.addEventListener('input', () => setError(null));
  form.addEventListener('submit', (event) => {
    const message = options.validate?.(input.value) ?? null;
    if (!message) return;
    event.preventDefault();
    setError(message);
    input.focus();
  });
  const opened = showDialog(parts, doc);
  // Select the starting text, so typing replaces it.
  input.select();
  return opened.then((confirmed) => (confirmed ? input.value : null));
}
