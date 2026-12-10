import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const sendMock = vi.fn();
vi.mock('resend', () => ({
  Resend: class {
    emails = { send: sendMock };
  },
}));

import { sendEmail, htmlToTerminalText, formatEmailForTerminal } from './sendEmail';

const message = {
  from: 'Example <accounts@example.com>',
  to: ['reader@example.com'],
  subject: 'Sign in to Example',
  html: '<p>Click below:</p><p><a href="https://example.com/verify?token=abc&amp;x=1">Sign in</a></p>',
};

describe('sendEmail', () => {
  let logSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    sendMock.mockReset();
    logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    logSpy.mockRestore();
  });

  it('logs the email instead of sending it when logOnly is set', async () => {
    const result = await sendEmail(undefined, message, { logOnly: true });

    expect(result).toEqual({ ok: true });
    expect(sendMock).not.toHaveBeenCalled();
    const output = String(logSpy.mock.calls[0]?.[0]);
    expect(output).toContain('Subject:  Sign in to Example');
    expect(output).toContain('reader@example.com');
    expect(output).toContain('Sign in (https://example.com/verify?token=abc&x=1)');
  });

  it('sends with Resend when not in log-only mode', async () => {
    sendMock.mockResolvedValue({ data: { id: '1' }, error: undefined });

    const result = await sendEmail('key', message, { logOnly: false });

    expect(result).toEqual({ ok: true });
    expect(sendMock).toHaveBeenCalledWith({
      from: message.from,
      to: message.to,
      subject: message.subject,
      html: message.html,
    });
    expect(logSpy).not.toHaveBeenCalled();
  });

  it('sends both bodies and the reply-to address when given', async () => {
    sendMock.mockResolvedValue({ data: { id: '1' }, error: undefined });

    await sendEmail('key', { ...message, text: 'Sign in: https://example.com', replyTo: 'hi@example.com' }, { logOnly: false });

    expect(sendMock).toHaveBeenCalledWith(expect.objectContaining({
      text: 'Sign in: https://example.com',
      replyTo: 'hi@example.com',
    }));
  });

  it('fails without an API key outside log-only mode', async () => {
    const result = await sendEmail(undefined, message, { logOnly: false });

    expect(result.ok).toBe(false);
    expect(sendMock).not.toHaveBeenCalled();
  });

  it('reports Resend errors', async () => {
    sendMock.mockResolvedValue({ data: undefined, error: { message: 'boom' } });

    expect(await sendEmail('key', message, { logOnly: false })).toEqual({ ok: false, error: { message: 'boom' } });
  });

  it('reports a thrown error instead of throwing', async () => {
    sendMock.mockRejectedValue(new Error('network'));

    const result = await sendEmail('key', message, { logOnly: false });

    expect(result.ok).toBe(false);
  });
});

describe('htmlToTerminalText', () => {
  it('keeps link targets and drops tags', () => {
    expect(htmlToTerminalText('<p><strong>Post:</strong> hello</p><p><a href="/a">Approve</a> | <a href="/d">Delete</a></p>'))
      .toBe('Post: hello\nApprove (/a) | Delete (/d)');
  });

  it('prints a link once when its text is the URL', () => {
    expect(htmlToTerminalText('<a href="https://x.test/a">https://x.test/a</a>')).toBe('https://x.test/a');
  });
});

describe('formatEmailForTerminal', () => {
  it('prefers the plain-text body and includes reply-to', () => {
    const output = formatEmailForTerminal({
      from: 'a@example.com',
      to: 'b@example.com',
      replyTo: 'c@example.com',
      subject: 'Hi',
      text: 'Line 1\nLine 2',
    });
    expect(output).toContain('Reply-To: c@example.com');
    expect(output).toContain('│ Line 1\n│ Line 2');
  });
});
