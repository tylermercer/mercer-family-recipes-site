/**
 * Per-person invite links: `/account/join/#u=<username>&t=<token>`, where the token is an HMAC of
 * the username keyed with INVITE_LINK_SECRET. A link makes a passkey only for its own person, so
 * one forwarded to the wrong relative can't claim someone else's account by mistake. The link is
 * in the fragment, so browsers never send it to the server in the page request or a Referer; the
 * join page passes it to passkey registration instead (`context`, checked in src/auth/auth.ts).
 * `pnpm invite-links` prints everyone's (scripts/invite-links.ts). Changing the secret voids
 * every link; passkeys already made keep working.
 *
 * Uses Web Crypto, so it runs in the Worker, the browser and Node.
 */

/** The path of the join page. */
export const JOIN_PATH = '/account/join/';

/** What an invite link carries, and what the join page sends with a passkey registration. */
export interface InviteClaim {
  username: string;
  token: string;
}

/** A username as it's stored: trimmed, without a leading @, lowercase. */
export function normalizeUsername(username: string): string {
  return username.trim().replace(/^@/, '').toLowerCase();
}

function base64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** The token in `username`'s invite link: HMAC-SHA256 of it, keyed with the secret, base64url. */
export async function inviteToken(secret: string, username: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(`family-invite:${normalizeUsername(username)}`),
  );
  return base64Url(new Uint8Array(signature));
}

/** Compares two strings in constant time for equal lengths, so timing doesn't reveal a match. */
function constantTimeEqual(given: string, expected: string): boolean {
  const a = new TextEncoder().encode(given);
  const b = new TextEncoder().encode(expected);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i]! ^ b[i]!;
  return diff === 0;
}

/** Whether `claim` is a real invite link for its username. False when there's no secret set. */
export async function inviteClaimIsValid(claim: InviteClaim, secret: string | undefined): Promise<boolean> {
  if (!secret) return false;
  return constantTimeEqual(claim.token, await inviteToken(secret, claim.username));
}

/** `username`'s invite link for the site at `origin`. */
export async function familyInviteUrl(origin: string, secret: string, username: string): Promise<string> {
  const normalized = normalizeUsername(username);
  const fragment = new URLSearchParams({ u: normalized, t: await inviteToken(secret, normalized) });
  return `${origin}${JOIN_PATH}#${fragment}`;
}

/** The claim in a join page URL's fragment (`location.hash`), or undefined without one. */
export function parseInviteFragment(hash: string): InviteClaim | undefined {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const username = normalizeUsername(params.get('u') ?? '');
  const token = params.get('t') ?? '';
  return username && token ? { username, token } : undefined;
}

/** The registration context the join page sends, as a string. */
export function encodeInviteClaim(claim: InviteClaim): string {
  return JSON.stringify({ username: normalizeUsername(claim.username), token: claim.token });
}

/** The registration context back, or undefined if it isn't a well-formed claim. */
export function decodeInviteClaim(context: string | null | undefined): InviteClaim | undefined {
  if (!context) return undefined;
  let parsed: unknown;
  try {
    parsed = JSON.parse(context);
  } catch {
    return undefined;
  }
  if (typeof parsed !== 'object' || parsed === null) return undefined;
  const { username, token } = parsed as Record<string, unknown>;
  if (typeof username !== 'string' || typeof token !== 'string') return undefined;
  const normalized = normalizeUsername(username);
  if (!normalized || !token) return undefined;
  return { username: normalized, token };
}
