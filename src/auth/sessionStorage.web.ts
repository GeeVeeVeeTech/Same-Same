/**
 * Where the Supabase session is kept on web: localStorage. During server
 * rendering there is no localStorage, and nothing is stored.
 */
import type { KeyValueStore } from './chunkedStorage';

const local = (): Storage | null => (typeof window !== 'undefined' && window.localStorage ? window.localStorage : null);

export const sessionStorage: KeyValueStore = {
  getItem: async (key) => local()?.getItem(key) ?? null,
  setItem: async (key, value) => {
    local()?.setItem(key, value);
  },
  removeItem: async (key) => {
    local()?.removeItem(key);
  },
};
