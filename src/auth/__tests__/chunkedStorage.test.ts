import { CHUNK_SIZE, chunkedStorage, safeKey, splitValue, type KeyValueStore } from '../chunkedStorage';

function memory() {
  const data = new Map<string, string>();
  const store: KeyValueStore = {
    getItem: async (key) => data.get(key) ?? null,
    setItem: async (key, value) => {
      data.set(key, value);
    },
    removeItem: async (key) => {
      data.delete(key);
    },
  };
  return { data, store };
}

describe('chunked session storage', () => {
  it('round-trips a value longer than one part', async () => {
    const { data, store } = memory();
    const storage = chunkedStorage(store, 10);
    const value = 'x'.repeat(95);
    await storage.setItem('session', value);
    expect(await storage.getItem('session')).toBe(value);
    expect(data.get('session')).toBe('chunks:10');
    expect([...data.values()].every((part) => part.length <= 10)).toBe(true);
  });

  it('keeps every stored part under the secure store size limit by default', async () => {
    const { data, store } = memory();
    // Worst case: every character takes 3 bytes in UTF-8.
    await chunkedStorage(store).setItem('session', '\u20ac'.repeat(5000));
    for (const part of data.values()) expect(new TextEncoder().encode(part).length).toBeLessThanOrEqual(2048);
    expect(CHUNK_SIZE * 3).toBeLessThanOrEqual(2048);
  });

  it('removes parts left over from a longer earlier value', async () => {
    const { data, store } = memory();
    const storage = chunkedStorage(store, 10);
    await storage.setItem('session', 'a'.repeat(45));
    await storage.setItem('session', 'b'.repeat(12));
    expect(await storage.getItem('session')).toBe('b'.repeat(12));
    expect([...data.keys()].sort()).toEqual(['session', 'session.0', 'session.1']);
  });

  it('removes the header and every part', async () => {
    const { data, store } = memory();
    const storage = chunkedStorage(store, 10);
    await storage.setItem('session', 'a'.repeat(45));
    await storage.removeItem('session');
    expect(data.size).toBe(0);
    expect(await storage.getItem('session')).toBeNull();
  });

  it('returns null for a missing key and for a value with a part missing', async () => {
    const { data, store } = memory();
    const storage = chunkedStorage(store, 10);
    expect(await storage.getItem('nothing')).toBeNull();
    await storage.setItem('session', 'a'.repeat(25));
    data.delete('session.1');
    expect(await storage.getItem('session')).toBeNull();
  });

  it('stores an empty string and reads it back', async () => {
    const storage = chunkedStorage(memory().store, 10);
    await storage.setItem('session', '');
    expect(await storage.getItem('session')).toBe('');
  });

  it('never cuts a surrogate pair in half', () => {
    const parts = splitValue('a\u{1F600}b\u{1F600}', 2);
    expect(parts).toEqual(['a\u{1F600}', 'b\u{1F600}']);
    expect(parts.join('')).toBe('a\u{1F600}b\u{1F600}');
  });

  it('makes keys the secure store accepts', async () => {
    expect(safeKey('sb-acvnyehtdeadaenwkmfy-auth-token')).toBe('sb-acvnyehtdeadaenwkmfy-auth-token');
    expect(safeKey('a key/with:odd chars')).toBe('a_key_with_odd_chars');
    const { data, store } = memory();
    await chunkedStorage(store, 10).setItem('a:b', 'v');
    expect([...data.keys()].sort()).toEqual(['a_b', 'a_b.0']);
  });
});
