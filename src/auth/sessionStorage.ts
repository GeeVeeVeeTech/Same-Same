/**
 * Where the Supabase session is kept on iOS and Android: the system keychain /
 * keystore, through expo-secure-store. (On web see sessionStorage.web.ts.)
 */
import * as SecureStore from 'expo-secure-store';

import { chunkedStorage, type KeyValueStore } from './chunkedStorage';

export const sessionStorage: KeyValueStore = chunkedStorage({
  getItem: (key) => SecureStore.getItemAsync(key),
  setItem: (key, value) => SecureStore.setItemAsync(key, value),
  removeItem: (key) => SecureStore.deleteItemAsync(key),
});
