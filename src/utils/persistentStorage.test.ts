import { describe, it, expect, vi } from 'vitest';
import { requestPersistentStorage } from '@utils/persistentStorage';

describe('requestPersistentStorage', () => {
  it('returns false without the Storage API', async () => {
    expect(await requestPersistentStorage(undefined)).toBe(false);
    expect(await requestPersistentStorage({})).toBe(false);
  });

  it('does not ask again when storage is already persistent', async () => {
    const persist = vi.fn(async () => true);
    expect(await requestPersistentStorage({ persisted: async () => true, persist })).toBe(true);
    expect(persist).not.toHaveBeenCalled();
  });

  it.each([true, false])('asks when not yet persistent, and returns the answer (%s)', async (granted) => {
    const persist = vi.fn(async () => granted);
    expect(await requestPersistentStorage({ persisted: async () => false, persist })).toBe(granted);
    expect(persist).toHaveBeenCalledOnce();
  });

  it('asks when persisted() is missing', async () => {
    const persist = vi.fn(async () => true);
    expect(await requestPersistentStorage({ persist })).toBe(true);
  });

  it('returns false when the browser rejects', async () => {
    const persist = vi.fn(async () => {
      throw new Error('denied');
    });
    expect(await requestPersistentStorage({ persisted: async () => false, persist })).toBe(false);
  });

  it('uses navigator.storage by default', async () => {
    const persist = vi.fn(async () => true);
    vi.stubGlobal('navigator', { storage: { persisted: async () => false, persist } });
    try {
      expect(await requestPersistentStorage()).toBe(true);
      expect(persist).toHaveBeenCalledOnce();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
