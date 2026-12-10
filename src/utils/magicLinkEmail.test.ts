import { describe, expect, it } from 'vitest';
import magicLinkEmail from './magicLinkEmail';

describe('magicLinkEmail', () => {
  const email = magicLinkEmail({
    siteName: 'Example',
    url: 'https://example.com/api/auth/magic-link/verify?token=abc&callbackURL=%2Faccount%2F',
    expiresInMinutes: 5,
  });

  it('names the site in the subject', () => {
    expect(email.subject).toBe('Sign in to Example');
  });

  it('links to the URL, escaped for HTML', () => {
    expect(email.html).toContain('href="https://example.com/api/auth/magic-link/verify?token=abc&amp;callbackURL=%2Faccount%2F"');
  });

  it('gives the bare URL in the plain-text body', () => {
    expect(email.text).toContain('\nhttps://example.com/api/auth/magic-link/verify?token=abc&callbackURL=%2Faccount%2F\n');
  });

  it('says how long the link works', () => {
    expect(email.text).toContain('for 5 minutes');
    expect(email.html).toContain('for 5 minutes');
  });

  it('escapes the site name in the HTML body only', () => {
    const odd = magicLinkEmail({ siteName: 'A <b> & C', url: 'https://example.com/', expiresInMinutes: 5 });
    expect(odd.html).toContain('A &lt;b&gt; &amp; C');
    expect(odd.subject).toBe('Sign in to A <b> & C');
  });
});
