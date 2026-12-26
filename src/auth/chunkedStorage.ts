/**
 * Stores one long string as several short ones.
 *
 * A Supabase session (two JWTs plus the user) is a few thousand characters.
 * expo-secure-store has refused values over about 2048 bytes on some iOS
 * releases, so the session is split across keys:
 *
 *   <key>        "chunks:<n>"   how many parts there are
 *   <key>.0 ...  the parts
 *
 * Pure logic over a small key-value interface, so it is tested without a device.
 */

export interface KeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

/** Characters per part. A JWT is ASCII, but the user object can hold any text: 3 bytes per character is the worst case kept under 2048. */
export const CHUNK_SIZE = 600;

const HEADER = /^chunks:(\d+)$/;

/** Secure store keys may only hold letters, digits, ".", "-" and "_". */
export function safeKey(key: string): string {
  return key.replace(/[^A-Za-z0-9._-]/g, '_');
}

export function splitValue(value: string, size = CHUNK_SIZE): string[] {
  // Split by code point, so a surrogate pair is never cut in half.
  const points = Array.from(value);
  const parts: string[] = [];
  for (let i = 0; i < points.length; i += size) parts.push(points.slice(i, i + size).join(''));
  return parts;
}

export function chunkedStorage(store: KeyValueStore, size = CHUNK_SIZE): KeyValueStore {
  const count = async (key: string): Promise<number> => {
    const match = HEADER.exec((await store.getItem(key)) ?? '');
    return match ? Number(match[1]) : 0;
  };

  return {
    async getItem(rawKey) {
      const key = safeKey(rawKey);
      const header = await store.getItem(key);
      if (header === null) return null;
      const match = HEADER.exec(header);
      if (!match) return header; // A short value written before chunking existed.
      const parts: string[] = [];
      for (let i = 0; i < Number(match[1]); i++) {
        const part = await store.getItem(`${key}.${i}`);
        if (part === null) return null; // A part is missing: treat the value as gone.
        parts.push(part);
      }
      return parts.join('');
    },

    async setItem(rawKey, value) {
      const key = safeKey(rawKey);
      const before = await count(key);
      const parts = splitValue(value, size);
      for (let i = 0; i < parts.length; i++) await store.setItem(`${key}.${i}`, parts[i]);
      // The header goes last: until it is written, readers still see the old value's count.
      await store.setItem(key, `chunks:${parts.length}`);
      for (let i = parts.length; i < before; i++) await store.removeItem(`${key}.${i}`);
    },

    async removeItem(rawKey) {
      const key = safeKey(rawKey);
      const before = await count(key);
      await store.removeItem(key);
      for (let i = 0; i < before; i++) await store.removeItem(`${key}.${i}`);
    },
  };
}
