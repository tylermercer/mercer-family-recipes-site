/**
 * Named recipe collections ("lists"), kept per browser in localStorage (there are no accounts).
 * Favorites is one of them: a built-in collection that always exists and can't be deleted. The
 * rest are made by the user.
 *
 * Stored under COLLECTIONS_KEY as `{ "version": 1, "collections": [{ id, name, recipeIds }] }`,
 * with each collection's recipe ids (slugs) in the order they were added, most recent last.
 * Favorites saved before collections existed (a bare array under LEGACY_FAVORITES_KEY) are read
 * into the Favorites collection, and the old key is removed on the next save.
 */
export const COLLECTIONS_KEY = 'recipe-collections';
export const LEGACY_FAVORITES_KEY = 'favorite-recipes';
export const FAVORITES_ID = 'favorites';
export const FAVORITES_NAME = 'Favorites';
/** Longest allowed collection name, in characters. */
export const MAX_NAME_LENGTH = 60;

export interface Collection {
  id: string;
  name: string;
  recipeIds: string[];
}

export type CollectionStorage = Pick<globalThis.Storage, 'getItem' | 'setItem' | 'removeItem'>;

function emptyFavorites(): Collection {
  return { id: FAVORITES_ID, name: FAVORITES_NAME, recipeIds: [] };
}

function stringIds(value: unknown): string[] {
  return Array.isArray(value) ? [...new Set(value.filter((id): id is string => typeof id === 'string'))] : [];
}

function parseCollection(value: unknown): Collection | null {
  if (!value || typeof value !== 'object') return null;
  const { id, name, recipeIds } = value as Record<string, unknown>;
  if (typeof id !== 'string' || !id || typeof name !== 'string') return null;
  return { id, name: id === FAVORITES_ID ? FAVORITES_NAME : name, recipeIds: stringIds(recipeIds) };
}

/**
 * Every collection, Favorites first and the user's own after it in the order they were made.
 * Missing, unreadable, or malformed storage reads as just an empty Favorites.
 */
export function getCollections(storage: CollectionStorage = localStorage): Collection[] {
  let favorites = emptyFavorites();
  const custom: Collection[] = [];
  try {
    const raw = storage.getItem(COLLECTIONS_KEY);
    if (raw === null) {
      favorites.recipeIds = stringIds(JSON.parse(storage.getItem(LEGACY_FAVORITES_KEY) ?? '[]'));
    } else {
      const parsed: unknown = JSON.parse(raw);
      const list = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>).collections : undefined;
      const seen = new Set<string>();
      for (const item of Array.isArray(list) ? list : []) {
        const collection = parseCollection(item);
        if (!collection || seen.has(collection.id)) continue;
        seen.add(collection.id);
        if (collection.id === FAVORITES_ID) favorites = collection;
        else custom.push(collection);
      }
    }
  } catch {
    // Fall through with what was read so far.
  }
  return [favorites, ...custom];
}

/** The user's own collections, without Favorites. */
export function getCustomCollections(storage: CollectionStorage = localStorage): Collection[] {
  return getCollections(storage).filter((collection) => collection.id !== FAVORITES_ID);
}

export function getCollection(id: string, storage: CollectionStorage = localStorage): Collection | undefined {
  return getCollections(storage).find((collection) => collection.id === id);
}

/** Writes the collections back. Returns false if storage can't be written (private browsing, quota). */
function saveCollections(collections: Collection[], storage: CollectionStorage): boolean {
  try {
    storage.setItem(COLLECTIONS_KEY, JSON.stringify({ version: 1, collections }));
  } catch {
    return false;
  }
  try {
    storage.removeItem(LEGACY_FAVORITES_KEY);
  } catch {
    // Harmless: the new key takes precedence once it exists.
  }
  return true;
}

export function isInCollection(collectionId: string, recipeId: string, storage: CollectionStorage = localStorage): boolean {
  return getCollection(collectionId, storage)?.recipeIds.includes(recipeId) ?? false;
}

/**
 * Adds a recipe to a collection (moving it to the end if it's already there) or removes it, and
 * returns whether it's now in the collection. Returns the previous state if storage can't be
 * written or the collection doesn't exist, so the UI doesn't claim a change that wasn't saved.
 */
export function setInCollection(
  collectionId: string,
  recipeId: string,
  included: boolean,
  storage: CollectionStorage = localStorage,
): boolean {
  const collections = getCollections(storage);
  const target = collections.find((collection) => collection.id === collectionId);
  if (!target) return false;
  const wasIncluded = target.recipeIds.includes(recipeId);
  const without = target.recipeIds.filter((id) => id !== recipeId);
  target.recipeIds = included ? [...without, recipeId] : without;
  return saveCollections(collections, storage) ? included : wasIncluded;
}

/** Trims a name and collapses inner whitespace, capped at MAX_NAME_LENGTH characters. */
export function normalizeCollectionName(name: string): string {
  return [...name.trim().replace(/\s+/g, ' ')].slice(0, MAX_NAME_LENGTH).join('').trim();
}

function newCollectionId(existing: ReadonlySet<string>): string {
  let id: string;
  do {
    id = `list-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  } while (existing.has(id));
  return id;
}

/**
 * Makes a collection with the given name and returns it. If one already has that name (ignoring
 * case), returns that one instead of making a duplicate. Returns null for a blank name or if
 * storage can't be written.
 */
export function createCollection(name: string, storage: CollectionStorage = localStorage): Collection | null {
  const normalized = normalizeCollectionName(name);
  if (!normalized) return null;
  const collections = getCollections(storage);
  const existing = collections.find((c) => c.name.toLocaleLowerCase() === normalized.toLocaleLowerCase());
  if (existing) return existing;
  const collection: Collection = {
    id: newCollectionId(new Set(collections.map((c) => c.id))),
    name: normalized,
    recipeIds: [],
  };
  return saveCollections([...collections, collection], storage) ? collection : null;
}

export type RenameProblem = 'blank' | 'taken' | 'missing' | 'favorites' | 'storage';

/**
 * Why a collection couldn't be given this name, or null if it can. Checks the name as it will be
 * saved (see normalizeCollectionName). A name is taken if another collection has it, ignoring case;
 * changing only the case of a collection's own name is fine. Favorites keeps its name.
 */
export function renameProblem(
  id: string,
  name: string,
  storage: CollectionStorage = localStorage,
): Exclude<RenameProblem, 'storage'> | null {
  if (id === FAVORITES_ID) return 'favorites';
  const normalized = normalizeCollectionName(name);
  if (!normalized) return 'blank';
  const collections = getCollections(storage);
  if (!collections.some((c) => c.id === id)) return 'missing';
  const lower = normalized.toLocaleLowerCase();
  return collections.some((c) => c.id !== id && c.name.toLocaleLowerCase() === lower) ? 'taken' : null;
}

/**
 * Renames one of the user's collections. Returns the renamed collection, or the reason it wasn't
 * renamed (see renameProblem; 'storage' if storage can't be written).
 */
export function renameCollection(
  id: string,
  name: string,
  storage: CollectionStorage = localStorage,
): { collection: Collection } | { problem: RenameProblem } {
  const problem = renameProblem(id, name, storage);
  if (problem) return { problem };
  const collections = getCollections(storage);
  const target = collections.find((c) => c.id === id)!;
  target.name = normalizeCollectionName(name);
  return saveCollections(collections, storage) ? { collection: target } : { problem: 'storage' };
}

/** Deletes one of the user's collections. Favorites can't be deleted. Returns whether it was deleted. */
export function deleteCollection(id: string, storage: CollectionStorage = localStorage): boolean {
  if (id === FAVORITES_ID) return false;
  const collections = getCollections(storage);
  const remaining = collections.filter((collection) => collection.id !== id);
  if (remaining.length === collections.length) return false;
  return saveCollections(remaining, storage);
}
