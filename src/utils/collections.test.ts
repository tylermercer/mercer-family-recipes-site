import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  COLLECTIONS_KEY,
  FAVORITES_ID,
  FAVORITES_NAME,
  LEGACY_FAVORITES_KEY,
  MAX_NAME_LENGTH,
  createCollection,
  deleteCollection,
  getCollection,
  getCollections,
  getCustomCollections,
  isInCollection,
  normalizeCollectionName,
  renameCollection,
  renameProblem,
  setInCollection,
} from '@utils/collections';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
}

function stored(collections: unknown[]) {
  return { [COLLECTIONS_KEY]: JSON.stringify({ version: 1, collections }) };
}

function throwingStorage(initial: Record<string, string> = {}) {
  const storage = memoryStorage(initial);
  return {
    ...storage,
    setItem: vi.fn(() => {
      throw new Error('quota');
    }),
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('getCollections', () => {
  it('is just an empty Favorites when nothing is stored', () => {
    expect(getCollections(memoryStorage())).toEqual([{ id: FAVORITES_ID, name: FAVORITES_NAME, recipeIds: [] }]);
  });

  it('reads stored collections with Favorites first', () => {
    const storage = memoryStorage(
      stored([
        { id: 'list-a', name: 'Weeknight', recipeIds: ['pie'] },
        { id: FAVORITES_ID, name: FAVORITES_NAME, recipeIds: ['cake'] },
      ]),
    );
    expect(getCollections(storage)).toEqual([
      { id: FAVORITES_ID, name: FAVORITES_NAME, recipeIds: ['cake'] },
      { id: 'list-a', name: 'Weeknight', recipeIds: ['pie'] },
    ]);
  });

  it('adds Favorites when the stored data lacks it', () => {
    const storage = memoryStorage(stored([{ id: 'list-a', name: 'Weeknight', recipeIds: [] }]));
    expect(getCollections(storage).map((c) => c.id)).toEqual([FAVORITES_ID, 'list-a']);
  });

  it('migrates favorites saved before collections existed', () => {
    const storage = memoryStorage({ [LEGACY_FAVORITES_KEY]: '["pie","cake"]' });
    expect(getCollections(storage)).toEqual([{ id: FAVORITES_ID, name: FAVORITES_NAME, recipeIds: ['pie', 'cake'] }]);
  });

  it('ignores the legacy key once the new one exists', () => {
    const storage = memoryStorage({ ...stored([]), [LEGACY_FAVORITES_KEY]: '["pie"]' });
    expect(getCollections(storage)[0].recipeIds).toEqual([]);
  });

  it.each([
    ['invalid JSON', '{nope'],
    ['a non-object', '42'],
    ['collections that are not an array', '{"collections":{}}'],
  ])('reads %s as an empty Favorites', (_, raw) => {
    const storage = memoryStorage({ [COLLECTIONS_KEY]: raw });
    expect(getCollections(storage)).toEqual([{ id: FAVORITES_ID, name: FAVORITES_NAME, recipeIds: [] }]);
  });

  it('reads an unparseable legacy key as no favorites', () => {
    expect(getCollections(memoryStorage({ [LEGACY_FAVORITES_KEY]: '{nope' }))[0].recipeIds).toEqual([]);
  });

  it('drops malformed collections, duplicate ids, and non-string or duplicate recipe ids', () => {
    const storage = memoryStorage(
      stored([
        null,
        'list',
        { id: '', name: 'Empty id', recipeIds: [] },
        { id: 'list-a', name: 7, recipeIds: [] },
        { id: 'list-b', name: 'Soups', recipeIds: ['a', 1, null, 'a', 'b'] },
        { id: 'list-b', name: 'Soups again', recipeIds: [] },
        { id: 'list-c', name: 'No ids' },
      ]),
    );
    expect(getCustomCollections(storage)).toEqual([
      { id: 'list-b', name: 'Soups', recipeIds: ['a', 'b'] },
      { id: 'list-c', name: 'No ids', recipeIds: [] },
    ]);
  });

  it('always names the Favorites collection Favorites', () => {
    const storage = memoryStorage(stored([{ id: FAVORITES_ID, name: 'Renamed', recipeIds: [] }]));
    expect(getCollection(FAVORITES_ID, storage)?.name).toBe(FAVORITES_NAME);
  });

  it('reads as an empty Favorites when storage throws', () => {
    const storage = {
      getItem: vi.fn(() => {
        throw new Error('blocked');
      }),
      setItem: vi.fn(),
      removeItem: vi.fn(),
    };
    expect(getCollections(storage)).toEqual([{ id: FAVORITES_ID, name: FAVORITES_NAME, recipeIds: [] }]);
  });
});

describe('getCustomCollections / getCollection', () => {
  const storage = () =>
    memoryStorage(
      stored([
        { id: FAVORITES_ID, name: FAVORITES_NAME, recipeIds: ['pie'] },
        { id: 'list-a', name: 'Weeknight', recipeIds: [] },
      ]),
    );

  it('leaves Favorites out of the custom collections', () => {
    expect(getCustomCollections(storage()).map((c) => c.id)).toEqual(['list-a']);
  });

  it('finds a collection by id, or undefined', () => {
    expect(getCollection('list-a', storage())?.name).toBe('Weeknight');
    expect(getCollection('missing', storage())).toBeUndefined();
  });
});

describe('setInCollection / isInCollection', () => {
  it('adds and removes a recipe', () => {
    const storage = memoryStorage(stored([{ id: 'list-a', name: 'Weeknight', recipeIds: [] }]));
    expect(setInCollection('list-a', 'pie', true, storage)).toBe(true);
    expect(isInCollection('list-a', 'pie', storage)).toBe(true);
    expect(setInCollection('list-a', 'pie', false, storage)).toBe(false);
    expect(isInCollection('list-a', 'pie', storage)).toBe(false);
  });

  it('moves a recipe that is already there to the end, without duplicating it', () => {
    const storage = memoryStorage(stored([{ id: 'list-a', name: 'Weeknight', recipeIds: ['pie', 'cake'] }]));
    setInCollection('list-a', 'pie', true, storage);
    expect(getCollection('list-a', storage)?.recipeIds).toEqual(['cake', 'pie']);
  });

  it('leaves the other collections alone', () => {
    const storage = memoryStorage(
      stored([
        { id: FAVORITES_ID, name: FAVORITES_NAME, recipeIds: ['cake'] },
        { id: 'list-a', name: 'Weeknight', recipeIds: [] },
      ]),
    );
    setInCollection('list-a', 'pie', true, storage);
    expect(getCollection(FAVORITES_ID, storage)?.recipeIds).toEqual(['cake']);
  });

  it('works on Favorites when nothing has been stored yet', () => {
    const storage = memoryStorage();
    expect(setInCollection(FAVORITES_ID, 'pie', true, storage)).toBe(true);
    expect(JSON.parse(storage.data.get(COLLECTIONS_KEY)!)).toEqual({
      version: 1,
      collections: [{ id: FAVORITES_ID, name: FAVORITES_NAME, recipeIds: ['pie'] }],
    });
  });

  it('removes the legacy favorites key once the migrated data is saved', () => {
    const storage = memoryStorage({ [LEGACY_FAVORITES_KEY]: '["cake"]' });
    setInCollection(FAVORITES_ID, 'pie', true, storage);
    expect(storage.data.has(LEGACY_FAVORITES_KEY)).toBe(false);
    expect(getCollection(FAVORITES_ID, storage)?.recipeIds).toEqual(['cake', 'pie']);
  });

  it('still saves when the legacy key cannot be removed', () => {
    const storage = {
      ...memoryStorage(),
      removeItem: vi.fn(() => {
        throw new Error('blocked');
      }),
    };
    expect(setInCollection(FAVORITES_ID, 'pie', true, storage)).toBe(true);
    expect(isInCollection(FAVORITES_ID, 'pie', storage)).toBe(true);
  });

  it('reports the unchanged state when storage cannot be written', () => {
    const storage = throwingStorage(stored([{ id: 'list-a', name: 'Weeknight', recipeIds: ['pie'] }]));
    expect(setInCollection('list-a', 'cake', true, storage)).toBe(false);
    expect(setInCollection('list-a', 'pie', false, storage)).toBe(true);
  });

  it('does nothing for a collection that does not exist', () => {
    const storage = memoryStorage();
    expect(setInCollection('missing', 'pie', true, storage)).toBe(false);
    expect(storage.data.size).toBe(0);
    expect(isInCollection('missing', 'pie', storage)).toBe(false);
  });
});

describe('normalizeCollectionName', () => {
  it('trims and collapses whitespace', () => {
    expect(normalizeCollectionName('  Sunday \n  dinners ')).toBe('Sunday dinners');
  });

  it('caps the length, by character', () => {
    const name = '🥧'.repeat(MAX_NAME_LENGTH + 5);
    expect([...normalizeCollectionName(name)]).toHaveLength(MAX_NAME_LENGTH);
  });

  it('does not leave trailing space after capping', () => {
    const name = `${'a'.repeat(MAX_NAME_LENGTH - 1)} b`;
    expect(normalizeCollectionName(name)).toBe('a'.repeat(MAX_NAME_LENGTH - 1));
  });
});

describe('createCollection', () => {
  it('creates an empty, named collection after the existing ones', () => {
    const storage = memoryStorage();
    const created = createCollection('  Weeknight  ', storage);
    expect(created).toMatchObject({ name: 'Weeknight', recipeIds: [] });
    expect(created?.id).toMatch(/^list-/);
    expect(getCollections(storage).map((c) => c.name)).toEqual([FAVORITES_NAME, 'Weeknight']);
  });

  it('gives each collection its own id', () => {
    const storage = memoryStorage();
    vi.spyOn(Date, 'now').mockReturnValue(0);
    vi.spyOn(Math, 'random').mockReturnValueOnce(0.5).mockReturnValueOnce(0.5).mockReturnValue(0.25);
    const a = createCollection('A', storage);
    const b = createCollection('B', storage);
    expect(a?.id).not.toBe(b?.id);
  });

  it('returns the existing collection for a name already in use, ignoring case', () => {
    const storage = memoryStorage();
    const first = createCollection('Weeknight', storage);
    expect(createCollection('weeknight', storage)).toEqual(first);
    expect(getCustomCollections(storage)).toHaveLength(1);
  });

  it('returns Favorites for the name Favorites', () => {
    expect(createCollection('favorites', memoryStorage())?.id).toBe(FAVORITES_ID);
  });

  it('rejects a blank name', () => {
    const storage = memoryStorage();
    expect(createCollection('   ', storage)).toBeNull();
    expect(storage.data.size).toBe(0);
  });

  it('returns null when storage cannot be written', () => {
    expect(createCollection('Weeknight', throwingStorage())).toBeNull();
  });
});

describe('deleteCollection', () => {
  it('deletes a custom collection', () => {
    const storage = memoryStorage(stored([{ id: 'list-a', name: 'Weeknight', recipeIds: ['pie'] }]));
    expect(deleteCollection('list-a', storage)).toBe(true);
    expect(getCustomCollections(storage)).toEqual([]);
  });

  it('never deletes Favorites', () => {
    const storage = memoryStorage(stored([{ id: FAVORITES_ID, name: FAVORITES_NAME, recipeIds: ['pie'] }]));
    expect(deleteCollection(FAVORITES_ID, storage)).toBe(false);
    expect(getCollection(FAVORITES_ID, storage)?.recipeIds).toEqual(['pie']);
  });

  it('returns false for a collection that does not exist', () => {
    expect(deleteCollection('missing', memoryStorage())).toBe(false);
  });

  it('returns false when storage cannot be written', () => {
    const storage = throwingStorage(stored([{ id: 'list-a', name: 'Weeknight', recipeIds: [] }]));
    expect(deleteCollection('list-a', storage)).toBe(false);
  });
});

describe('renameProblem / renameCollection', () => {
  const storage = () =>
    memoryStorage(
      stored([
        { id: FAVORITES_ID, name: FAVORITES_NAME, recipeIds: ['cake'] },
        { id: 'list-a', name: 'Weeknight', recipeIds: ['pie'] },
        { id: 'list-b', name: 'Soups', recipeIds: [] },
      ]),
    );

  it('renames a collection, normalizing the name and keeping its recipes and place', () => {
    const s = storage();
    expect(renameProblem('list-a', '  Quick   dinners ', s)).toBeNull();
    expect(renameCollection('list-a', '  Quick   dinners ', s)).toEqual({
      collection: { id: 'list-a', name: 'Quick dinners', recipeIds: ['pie'] },
    });
    expect(getCollections(s).map((c) => c.name)).toEqual([FAVORITES_NAME, 'Quick dinners', 'Soups']);
  });

  it("allows changing only the case of a collection's own name", () => {
    const s = storage();
    expect(renameCollection('list-a', 'WEEKNIGHT', s)).toMatchObject({ collection: { name: 'WEEKNIGHT' } });
  });

  it.each([
    ['blank', 'list-a', '   '],
    ['taken', 'list-a', 'soups'],
    ['taken', 'list-a', 'Favorites'],
    ['missing', 'list-z', 'Anything'],
    ['favorites', FAVORITES_ID, 'Loved'],
  ])('refuses with "%s" (%s, %j)', (problem, id, name) => {
    const s = storage();
    const before = s.data.get(COLLECTIONS_KEY);
    expect(renameProblem(id, name, s)).toBe(problem);
    expect(renameCollection(id, name, s)).toEqual({ problem });
    expect(s.data.get(COLLECTIONS_KEY)).toBe(before);
  });

  it('reports storage that cannot be written', () => {
    const s = throwingStorage(stored([{ id: 'list-a', name: 'Weeknight', recipeIds: [] }]));
    expect(renameCollection('list-a', 'Quick', s)).toEqual({ problem: 'storage' });
  });
});
