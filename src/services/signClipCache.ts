import { Platform } from 'react-native';

import type { SignAvatarService, VideoSource } from './signSpeakAvatar';

/** Persistent storage for generated clips, keyed by text. */
export interface ClipStore {
  get(key: string): Promise<string | null>;
  /** Downloads `remoteUrl` and returns the local URI. */
  save(key: string, remoteUrl: string): Promise<string>;
}

/** What Marley signs for "Animals" and " animals " is the same clip. */
export function clipKey(text: string): string {
  return text.replace(/\s+/g, ' ').trim().toLowerCase();
}

/** FNV-1a, as hex. Turns any text into a safe file name. */
export function hashKey(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0') + text.length.toString(16);
}

/**
 * Wraps an avatar service so each text is generated once: repeat requests share
 * the in-flight promise, and finished clips are kept in `store` across launches.
 * Failures are not cached, so a later request tries again.
 */
export function withClipCache(service: SignAvatarService, store?: ClipStore | null): SignAvatarService {
  const memory = new Map<string, Promise<VideoSource>>();

  return {
    kind: service.kind,
    signText(text, options) {
      const key = clipKey(text);
      const hit = memory.get(key);
      if (hit) return hit;

      const pending = (async (): Promise<VideoSource> => {
        const local = store ? await store.get(key).catch(() => null) : null;
        if (local) return { uri: local, mimeType: 'video/mp4' };
        const source = await service.signText(text, options);
        if (store && /^https?:/i.test(source.uri)) {
          // The download URL is short-lived; keep the bytes. If saving fails, play the URL once.
          const saved = await store.save(key, source.uri).catch(() => null);
          if (saved) return { ...source, uri: saved };
        }
        return source;
      })();

      memory.set(key, pending);
      pending.catch(() => memory.delete(key));
      return pending;
    },
  };
}

/** Clips on disk under the app's cache directory. `namespace` separates avatars/models. */
export function createFileClipStore(namespace: string): ClipStore | null {
  if (Platform.OS === 'web') return null;
  const load = async () => {
    const { Directory, File, Paths } = await import('expo-file-system');
    const dir = new Directory(Paths.cache, 'marley-signs');
    const fileFor = (key: string) => new File(dir, `${hashKey(`${namespace}|${key}`)}.mp4`);
    return { Directory, File, dir, fileFor };
  };
  return {
    async get(key) {
      const { fileFor } = await load();
      const file = fileFor(key);
      return file.exists ? file.uri : null;
    },
    async save(key, remoteUrl) {
      const { File, dir, fileFor } = await load();
      if (!dir.exists) dir.create({ intermediates: true });
      const target = fileFor(key);
      if (target.exists) target.delete();
      const file = await File.downloadFileAsync(remoteUrl, target);
      return file.uri;
    },
  };
}
