import { describe, expect, it } from 'vitest';
import passkeyRelyingParty, { hostMatches } from './passkeyRelyingParty';

const allowed = ['example.com', 'my-site.me.workers.dev', '*-my-site.me.workers.dev', 'localhost:*', '*.localhost:*'];

describe('hostMatches', () => {
  it('matches an exact host, ignoring case', () => {
    expect(hostMatches('Example.com', 'example.com')).toBe(true);
    expect(hostMatches('example.com.evil.test', 'example.com')).toBe(false);
  });

  it('lets * stand for one label part, without dots', () => {
    expect(hostMatches('my-branch-my-site.me.workers.dev', '*-my-site.me.workers.dev')).toBe(true);
    expect(hostMatches('evil.test-my-site.me.workers.dev', '*-my-site.me.workers.dev')).toBe(false);
    expect(hostMatches('-my-site.me.workers.dev', '*-my-site.me.workers.dev')).toBe(false);
  });

  it('matches any port', () => {
    expect(hostMatches('localhost:4321', 'localhost:*')).toBe(true);
    expect(hostMatches('familyrecipes.localhost:4321', '*.localhost:*')).toBe(true);
    expect(hostMatches('localhost', 'localhost:*')).toBe(false);
  });

  it('treats other regex characters literally', () => {
    expect(hostMatches('exampleXcom', 'example.com')).toBe(false);
  });
});

describe('passkeyRelyingParty', () => {
  it('uses the request host for the site', () => {
    expect(passkeyRelyingParty('https://example.com/api/auth/passkey/x', allowed))
      .toEqual({ rpID: 'example.com', origin: 'https://example.com' });
  });

  it('gives each preview its own relying party', () => {
    expect(passkeyRelyingParty('https://pr-1-my-site.me.workers.dev/account/', allowed))
      .toEqual({ rpID: 'pr-1-my-site.me.workers.dev', origin: 'https://pr-1-my-site.me.workers.dev' });
  });

  it('keeps the port in the dev server origin but not the relying party ID', () => {
    expect(passkeyRelyingParty(new URL('http://familyrecipes.localhost:4321/'), allowed))
      .toEqual({ rpID: 'familyrecipes.localhost', origin: 'http://familyrecipes.localhost:4321' });
  });

  it('refuses other hosts', () => {
    expect(passkeyRelyingParty('https://evil.test/', allowed)).toBeUndefined();
    expect(passkeyRelyingParty('http://localhost:4321/', ['example.com'])).toBeUndefined();
  });
});
