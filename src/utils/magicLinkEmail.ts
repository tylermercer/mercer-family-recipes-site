/** The text of a sign-in email: its subject, and the same body as HTML and plain text. */
export interface MagicLinkEmail {
  subject: string;
  html: string;
  text: string;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** The email that sends someone their magic link (src/auth/auth.ts). */
export default function magicLinkEmail({ siteName, url, expiresInMinutes }: {
  siteName: string;
  url: string;
  expiresInMinutes: number;
}): MagicLinkEmail {
  const name = escapeHtml(siteName);
  const href = escapeHtml(url);
  return {
    subject: `Sign in to ${siteName}`,
    html: [
      `<p>Use this link to sign in to ${name}:</p>`,
      `<p><a href="${href}">Sign in to ${name}</a></p>`,
      `<p>It works once, for ${expiresInMinutes} minutes. If you didn't ask to sign in, you can ignore this email.</p>`,
    ].join('\n'),
    text: [
      `Use this link to sign in to ${siteName}:`,
      '',
      url,
      '',
      `It works once, for ${expiresInMinutes} minutes. If you didn't ask to sign in, you can ignore this email.`,
    ].join('\n'),
  };
}
