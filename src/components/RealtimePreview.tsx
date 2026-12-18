import { createElement, useCallback } from 'react';

import type { StreamLike } from '@/services/signSpeakRealtime';

/** Mirrored camera preview on web. The native version is ./RealtimePreview.native.tsx. */
export function RealtimePreview({ stream }: { stream: StreamLike }) {
  const attach = useCallback(
    (video: HTMLVideoElement | null) => {
      if (!video) return;
      video.srcObject = stream as unknown as MediaStream;
      return () => {
        video.srcObject = null;
      };
    },
    [stream],
  );
  return createElement('video', {
    ref: attach,
    autoPlay: true,
    muted: true,
    playsInline: true,
    'aria-label': 'Camera preview',
    style: { width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)' },
  });
}
