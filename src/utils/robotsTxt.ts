/**
 * Crawlers that collect pages to train AI models, which `robots.txt` asks to stay away. Search
 * engines' ordinary crawlers aren't on the list, so the site still shows up in search results.
 * Empty the list to let every crawler in.
 */
export const BLOCKED_CRAWLERS = [
  'CCBot',
  'ChatGPT-User',
  'GPTBot',
  'Google-Extended',
  'Omgilibot',
  'FacebookBot',
] as const;

/** The text of `robots.txt`: every crawler may crawl everything, except those in `blocked`. */
export default function robotsTxt({ blocked = BLOCKED_CRAWLERS, sitemapUrl }: {
  blocked?: readonly string[];
  /** Full URL of the sitemap, if the site has one. */
  sitemapUrl?: string | undefined;
} = {}): string {
  const groups = [
    ...blocked.map((agent) => `User-agent: ${agent}\nDisallow: /`),
    'User-agent: *\nAllow: /',
  ];
  if (sitemapUrl) groups.push(`Sitemap: ${sitemapUrl}`);
  return groups.join('\n\n') + '\n';
}
