export interface AuthAllowedHostsOptions {
  /** The site's address (`site` in astro.config.ts), or undefined if it has none. */
  siteUrl: string | undefined;
  /** The Worker's workers.dev host, such as `my-site.me.workers.dev`. */
  workersDevHost: string;
  /** Whether to allow the dev server's addresses: `localhost` and `<name>.localhost`, any port. */
  includeLocal: boolean;
}

/**
 * The hosts Better Auth may build its links from, such as the magic link in a sign-in email:
 * production, the workers.dev address and pull requests' previews beside it, and, on the dev
 * server, localhost. Links point at whichever of these the request came to, so a sign-in started on
 * a preview finishes there. A request to any other host gets an error rather than a link to it.
 */
export default function authAllowedHosts({ siteUrl, workersDevHost, includeLocal }: AuthAllowedHostsOptions): string[] {
  const hosts = new Set<string>();
  if (siteUrl) hosts.add(new URL(siteUrl).host);
  hosts.add(workersDevHost);
  hosts.add(`*-${workersDevHost}`);
  if (includeLocal) {
    hosts.add('localhost:*');
    hosts.add('*.localhost:*');
  }
  return [...hosts];
}
