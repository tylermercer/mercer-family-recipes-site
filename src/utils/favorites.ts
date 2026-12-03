import {
  FAVORITES_ID,
  getCollection,
  isInCollection,
  setInCollection,
  type CollectionStorage,
} from '@utils/collections';

/**
 * Favorite recipes: the built-in Favorites collection (see collections.ts), kept per browser in
 * localStorage. Ids are in the order they were favorited, most recent last.
 */

/** The favorited recipe ids. Missing, unreadable, or malformed storage reads as none. */
export function getFavorites(storage: CollectionStorage = localStorage): string[] {
  return getCollection(FAVORITES_ID, storage)?.recipeIds ?? [];
}

export function isFavorite(id: string, storage: CollectionStorage = localStorage): boolean {
  return isInCollection(FAVORITES_ID, id, storage);
}

/**
 * Adds or removes a recipe from the favorites and returns whether it's now a favorite. Returns
 * the previous state if storage can't be written (private browsing, quota), so the UI doesn't
 * claim a change that wasn't saved.
 */
export function setFavorite(id: string, favorite: boolean, storage: CollectionStorage = localStorage): boolean {
  return setInCollection(FAVORITES_ID, id, favorite, storage);
}

/**
 * Moves favorites to the front, keeping the existing order within each group. Takes items with a
 * recipe id and returns a new array.
 */
export function favoritesFirst<T>(items: readonly T[], idOf: (item: T) => string, favorites: Iterable<string>): T[] {
  const favoriteIds = new Set(favorites);
  return [
    ...items.filter((item) => favoriteIds.has(idOf(item))),
    ...items.filter((item) => !favoriteIds.has(idOf(item))),
  ];
}
