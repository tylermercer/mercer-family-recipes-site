import { describe, it, expect, vi } from 'vitest';
import { COLLECTIONS_KEY, FAVORITES_ID, LEGACY_FAVORITES_KEY, getCollection } from '@utils/collections';
import { favoritesFirst, getFavorites, isFavorite, setFavorite } from '@utils/favorites';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
}

function withFavorites(raw: string) {
  return memoryStorage({ [COLLECTIONS_KEY]: `{"collections":[{"id":"${FAVORITES_ID}","name":"Favorites","recipeIds":${raw}}]}` });
}

describe('getFavorites', () => {
  it('reads the Favorites collection', () => {
    expect(getFavorites(withFavorites('["a","b"]'))).toEqual(['a', 'b']);
  });

  it('reads favorites saved before collections existed', () => {
    expect(getFavorites(memoryStorage({ [LEGACY_FAVORITES_KEY]: '["a","b"]' }))).toEqual(['a', 'b']);
  });

  it.each([
    ['nothing stored', {}],
    ['invalid JSON', { [COLLECTIONS_KEY]: '{nope' }],
    ['a non-array legacy value', { [LEGACY_FAVORITES_KEY]: '{"a":1}' }],
  ])('reads %s as no favorites', (_, initial) => {
    expect(getFavorites(memoryStorage(initial))).toEqual([]);
  });

  it('drops non-string entries and duplicates', () => {
    expect(getFavorites(withFavorites('["a",1,null,"a","b"]'))).toEqual(['a', 'b']);
  });

  it('reads as none when storage throws', () => {
    const storage = {
      getItem: vi.fn(() => {
        throw new Error('blocked');
      }),
      setItem: vi.fn(),
      removeItem: vi.fn(),
    };
    expect(getFavorites(storage)).toEqual([]);
  });
});

describe('setFavorite / isFavorite', () => {
  it('adds and removes a favorite in the Favorites collection', () => {
    const storage = memoryStorage();
    expect(setFavorite('pie', true, storage)).toBe(true);
    expect(isFavorite('pie', storage)).toBe(true);
    expect(getCollection(FAVORITES_ID, storage)?.recipeIds).toEqual(['pie']);
    expect(setFavorite('pie', false, storage)).toBe(false);
    expect(isFavorite('pie', storage)).toBe(false);
  });

  it('does not duplicate an existing favorite, and moves it to the end', () => {
    const storage = withFavorites('["pie","cake"]');
    setFavorite('pie', true, storage);
    expect(getFavorites(storage)).toEqual(['cake', 'pie']);
  });

  it('keeps legacy favorites when adding a new one', () => {
    const storage = memoryStorage({ [LEGACY_FAVORITES_KEY]: '["cake"]' });
    setFavorite('pie', true, storage);
    expect(getFavorites(storage)).toEqual(['cake', 'pie']);
  });

  it('reports the unchanged state when storage cannot be written', () => {
    const storage = {
      ...withFavorites('["pie"]'),
      setItem: vi.fn(() => {
        throw new Error('quota');
      }),
    };
    expect(setFavorite('cake', true, storage)).toBe(false);
    expect(setFavorite('pie', false, storage)).toBe(true);
  });
});

describe('favoritesFirst', () => {
  const recipes = ['apple', 'banana', 'cherry', 'date'].map((id) => ({ id }));
  const idOf = (r: { id: string }) => r.id;

  it('moves favorites to the front, keeping each group in order', () => {
    expect(favoritesFirst(recipes, idOf, ['date', 'banana']).map(idOf)).toEqual(['banana', 'date', 'apple', 'cherry']);
  });

  it('ignores favorites that are not in the list', () => {
    expect(favoritesFirst(recipes, idOf, ['gone']).map(idOf)).toEqual(['apple', 'banana', 'cherry', 'date']);
  });

  it('does not change the input array', () => {
    const copy = [...recipes];
    favoritesFirst(recipes, idOf, ['date']);
    expect(recipes).toEqual(copy);
  });
});
