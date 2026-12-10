import { describe, expect, it } from 'vitest';
import authAllowedHosts from './authAllowedHosts';

describe('authAllowedHosts', () => {
  it('allows the site, its workers.dev address and its previews', () => {
    expect(authAllowedHosts({
      siteUrl: 'https://example.com',
      workersDevHost: 'my-site.me.workers.dev',
      includeLocal: false,
    })).toEqual(['example.com', 'my-site.me.workers.dev', '*-my-site.me.workers.dev']);
  });

  it('adds the dev server addresses when asked', () => {
    const hosts = authAllowedHosts({
      siteUrl: 'https://example.com',
      workersDevHost: 'my-site.me.workers.dev',
      includeLocal: true,
    });
    expect(hosts).toContain('localhost:*');
    expect(hosts).toContain('*.localhost:*');
  });

  it('keeps a port in the site address', () => {
    expect(authAllowedHosts({
      siteUrl: 'http://example.com:8080/',
      workersDevHost: 'my-site.me.workers.dev',
      includeLocal: false,
    })[0]).toBe('example.com:8080');
  });

  it('lists a site served at its workers.dev address once', () => {
    expect(authAllowedHosts({
      siteUrl: 'https://my-site.me.workers.dev',
      workersDevHost: 'my-site.me.workers.dev',
      includeLocal: false,
    })).toEqual(['my-site.me.workers.dev', '*-my-site.me.workers.dev']);
  });

  it('works without a site address', () => {
    expect(authAllowedHosts({
      siteUrl: undefined,
      workersDevHost: 'my-site.me.workers.dev',
      includeLocal: false,
    })).toEqual(['my-site.me.workers.dev', '*-my-site.me.workers.dev']);
  });
});
