// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  decodeInviteClaim,
  encodeInviteClaim,
  familyInviteUrl,
  inviteClaimIsValid,
  inviteToken,
  normalizeUsername,
  parseInviteFragment,
} from './familyInvite';

const SECRET = 'test-secret-not-a-real-one';

describe('normalizeUsername', () => {
  it('trims, drops a leading @ and lowercases', () => {
    expect(normalizeUsername('  @Jane_Doe ')).toBe('jane_doe');
  });
});

describe('inviteToken', () => {
  it('is stable for a username, whatever its case', async () => {
    expect(await inviteToken(SECRET, 'jane')).toBe(await inviteToken(SECRET, '@Jane'));
  });

  it('differs between usernames and between secrets', async () => {
    const jane = await inviteToken(SECRET, 'jane');
    expect(await inviteToken(SECRET, 'john')).not.toBe(jane);
    expect(await inviteToken('another-secret', 'jane')).not.toBe(jane);
  });

  it('is URL-safe base64 of a SHA-256 HMAC', async () => {
    expect(await inviteToken(SECRET, 'jane')).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });
});

describe('inviteClaimIsValid', () => {
  it('accepts a username with its own token', async () => {
    const token = await inviteToken(SECRET, 'jane');
    expect(await inviteClaimIsValid({ username: 'jane', token }, SECRET)).toBe(true);
  });

  it("refuses another person's token, a changed token, or another secret's", async () => {
    const token = await inviteToken(SECRET, 'jane');
    expect(await inviteClaimIsValid({ username: 'john', token }, SECRET)).toBe(false);
    const changed = `${token.slice(0, -1)}${token.endsWith('A') ? 'B' : 'A'}`;
    expect(await inviteClaimIsValid({ username: 'jane', token: changed }, SECRET)).toBe(false);
    expect(await inviteClaimIsValid({ username: 'jane', token }, 'another-secret')).toBe(false);
  });

  it('refuses everything when no secret is set', async () => {
    const token = await inviteToken(SECRET, 'jane');
    expect(await inviteClaimIsValid({ username: 'jane', token }, undefined)).toBe(false);
    expect(await inviteClaimIsValid({ username: 'jane', token }, '')).toBe(false);
  });
});

describe('invite links', () => {
  it('put the username and token in the fragment of the join page, and parse back', async () => {
    const url = await familyInviteUrl('https://example.com', SECRET, '@Jane');
    expect(url).toMatch(/^https:\/\/example\.com\/account\/join\/#u=jane&t=[A-Za-z0-9_-]{43}$/);
    const claim = parseInviteFragment(new URL(url).hash);
    expect(claim?.username).toBe('jane');
    expect(claim && await inviteClaimIsValid(claim, SECRET)).toBe(true);
  });

  it('parse to nothing without both parts', () => {
    expect(parseInviteFragment('')).toBeUndefined();
    expect(parseInviteFragment('#u=jane')).toBeUndefined();
    expect(parseInviteFragment('#t=abc')).toBeUndefined();
    expect(parseInviteFragment('#some-old-shared-code')).toBeUndefined();
  });
});

describe('invite claims as registration context', () => {
  it('round-trip, normalizing the username', () => {
    expect(decodeInviteClaim(encodeInviteClaim({ username: '@Jane', token: 'abc' })))
      .toEqual({ username: 'jane', token: 'abc' });
  });

  it('reject missing, malformed or incomplete contexts', () => {
    expect(decodeInviteClaim(undefined)).toBeUndefined();
    expect(decodeInviteClaim(null)).toBeUndefined();
    expect(decodeInviteClaim('not json')).toBeUndefined();
    expect(decodeInviteClaim('"a string"')).toBeUndefined();
    expect(decodeInviteClaim('null')).toBeUndefined();
    expect(decodeInviteClaim(JSON.stringify({ username: 'jane' }))).toBeUndefined();
    expect(decodeInviteClaim(JSON.stringify({ username: 'jane', token: '' }))).toBeUndefined();
    expect(decodeInviteClaim(JSON.stringify({ username: ' @ ', token: 'abc' }))).toBeUndefined();
    expect(decodeInviteClaim(JSON.stringify({ username: 1, token: 'abc' }))).toBeUndefined();
  });
});
