import { StyleSheet } from 'react-native';

import type { StreamLike } from '@/services/signSpeakRealtime';

/** Mirrored camera preview on iOS and Android (react-native-webrtc's RTCView). */
export function RealtimePreview({ stream }: { stream: StreamLike }) {
  // Loaded here, not at the top, so the app still starts in a build without the native module.
  // This component is only rendered when webrtcAvailable() is true.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { RTCView } = require('react-native-webrtc') as typeof import('react-native-webrtc');
  const url = (stream as unknown as { toURL(): string }).toURL();
  return <RTCView streamURL={url} mirror objectFit="cover" style={styles.fill} accessibilityLabel="Camera preview" />;
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
