import { Resend } from 'resend';
import { isLocalDev } from './env';

interface EmailEnvelope {
  from: string;
  to: string | string[];
  subject: string;
  replyTo?: string;
}

/** An email with an HTML body, a plain-text body, or both. */
export type EmailMessage = EmailEnvelope & (
  | { html: string; text?: string }
  | { html?: undefined; text: string }
);

export type SendEmailResult = { ok: true } | { ok: false; error: unknown };

export interface SendEmailOptions {
  /** Print the email to the terminal instead of sending it. Defaults to true on the dev server. */
  logOnly?: boolean;
}

/**
 * An HTML email body as plain text for the terminal, with each link's address kept, so a link in a
 * logged email can be opened from the dev server's output.
 */
export function htmlToTerminalText(html: string): string {
  return html
    .replace(/<a\s[^>]*href="([^"]*)"[^>]*>(.*?)<\/a>/gis, (_, href: string, label: string) =>
      label.trim() === href ? href : `${label} (${href})`)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|h[1-6]|blockquote|pre|div|li)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .split('\n')
    .map((line) => line.trim())
    .filter((line, i, lines) => line !== '' || (i > 0 && lines[i - 1] !== ''))
    .join('\n')
    .trim();
}

/** An email as a box of text for the dev server's output. */
export function formatEmailForTerminal(message: EmailMessage): string {
  const to = Array.isArray(message.to) ? message.to.join(', ') : message.to;
  const body = message.text ?? (message.html ? htmlToTerminalText(message.html) : '');
  const rule = '─'.repeat(60);
  return [
    `┌${rule}`,
    '│ Email (dev server: logged, not sent)',
    `│ From:     ${message.from}`,
    `│ To:       ${to}`,
    ...(message.replyTo ? [`│ Reply-To: ${message.replyTo}`] : []),
    `│ Subject:  ${message.subject}`,
    `├${rule}`,
    ...body.split('\n').map((line) => `│ ${line}`),
    `└${rule}`,
  ].join('\n');
}

/**
 * Sends an email with Resend. On the dev server it prints the email to the terminal instead, so
 * flows such as magic-link sign-in work without an email provider. Never throws: failures come back
 * as `{ ok: false }`.
 */
export async function sendEmail(
  apiKey: string | undefined,
  message: EmailMessage,
  { logOnly = isLocalDev }: SendEmailOptions = {},
): Promise<SendEmailResult> {
  if (logOnly) {
    console.log(formatEmailForTerminal(message));
    return { ok: true };
  }

  if (!apiKey) {
    return { ok: false, error: new Error('RESEND_API_KEY is not set') };
  }

  try {
    const envelope = {
      from: message.from,
      to: message.to,
      subject: message.subject,
      ...(message.replyTo ? { replyTo: message.replyTo } : {}),
    };
    const body = message.html !== undefined
      ? { html: message.html, ...(message.text !== undefined ? { text: message.text } : {}) }
      : { text: message.text };
    const { error } = await new Resend(apiKey).emails.send({ ...envelope, ...body });
    return error ? { ok: false, error } : { ok: true };
  } catch (error) {
    return { ok: false, error };
  }
}
