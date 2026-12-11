/** Where a passkey belongs: its relying party ID (a host name) and the origin it's used from. */
export interface PasskeyRelyingParty {
  rpID: string;
  origin: string;
}

/**
 * Whether `host` (a URL's host: name, and port if it isn't the default) matches one of
 * `authAllowedHosts`' patterns, where `*` stands for one or more characters other than `.`,
 * such as `*-my-site.me.workers.dev` for a preview or `localhost:*` for any port.
 */
export function hostMatches(host: string, pattern: string): boolean {
  const regex = new RegExp(
    `^${pattern.split('*').map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^.]+')}$`,
    'i',
  );
  return regex.test(host);
}

/**
 * The relying party for passkeys registered or used through `requestUrl`, or undefined if the
 * request came to a host that isn't one of the site's own (`allowedHosts`, from
 * authAllowedHosts.ts). A passkey works only on the host it was made on, so each PR preview has
 * its own, and production's work only in production.
 */
export default function passkeyRelyingParty(
  requestUrl: string | URL,
  allowedHosts: readonly string[],
): PasskeyRelyingParty | undefined {
  const url = new URL(requestUrl);
  if (!allowedHosts.some((pattern) => hostMatches(url.host, pattern))) return undefined;
  return { rpID: url.hostname, origin: url.origin };
}
