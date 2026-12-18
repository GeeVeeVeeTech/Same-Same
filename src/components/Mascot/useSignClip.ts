import { useEffect, useState } from 'react';

import { getSignAvatarService, type VideoSource } from '@/services';
import { useGameStore } from '@/store/gameStore';

export type SignClip =
  | { status: 'off' }
  | { status: 'loading' }
  | { status: 'ready'; source: VideoSource }
  | { status: 'failed' };

/** The clip of the avatar signing `text`, generated once and then served from cache. */
export function useSignClip(text: string | null | undefined): SignClip {
  const enabled = useGameStore((s) => s.settings.marleySigns);
  const useMock = useGameStore((s) => s.settings.useMockAsl);
  const request = enabled && text ? `${useMock ? 'mock' : 'live'}|${text}` : null;
  // The last finished request. Anything else that is wanted is still loading.
  const [done, setDone] = useState<{ request: string; clip: SignClip } | null>(null);

  useEffect(() => {
    if (!request || !text) return;
    let live = true;
    getSignAvatarService({ useMock })
      .signText(text)
      .then(
        (source): SignClip => ({ status: 'ready', source }),
        (): SignClip => ({ status: 'failed' }),
      )
      .then((clip) => live && setDone({ request, clip }));
    return () => {
      live = false;
    };
  }, [request, text, useMock]);

  if (!request) return { status: 'off' };
  return done?.request === request ? done.clip : { status: 'loading' };
}

/** Warms the cache for texts Marley will sign soon. Two at a time; errors are ignored. */
export function prefetchSigns(texts: readonly string[]): void {
  const { marleySigns, useMockAsl } = useGameStore.getState().settings;
  if (!marleySigns) return;
  const service = getSignAvatarService({ useMock: useMockAsl });
  const queue = [...texts];
  const next = (): Promise<void> => {
    const text = queue.shift();
    if (text === undefined) return Promise.resolve();
    return service
      .signText(text)
      .then(
        () => undefined,
        () => undefined,
      )
      .then(next);
  };
  void next();
  void next();
}
