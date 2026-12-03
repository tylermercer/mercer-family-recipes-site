/**
 * Asks the browser to keep this site's storage (and so the user's favorites and lists) instead of
 * clearing it when space runs low, or after a stretch without visits (Safari's seven-day rule).
 * Firefox asks the user; Chrome and Safari decide on their own, from how the site is used (for
 * example, whether it's installed). Browsers without the Storage API skip it.
 *
 * Call it from the click that saves something, since a prompt makes sense to the user then.
 */

type StorageManagerLike = Partial<Pick<StorageManager, 'persist' | 'persisted'>>;

/** Resolves to whether storage is persistent afterward. Never rejects. */
export async function requestPersistentStorage(
  manager: StorageManagerLike | undefined = typeof navigator === 'undefined' ? undefined : navigator.storage,
): Promise<boolean> {
  if (!manager || typeof manager.persist !== 'function') return false;
  try {
    if (typeof manager.persisted === 'function' && (await manager.persisted())) return true;
    return await manager.persist();
  } catch {
    return false;
  }
}
