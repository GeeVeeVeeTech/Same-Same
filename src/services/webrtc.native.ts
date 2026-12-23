/**
 * WebRTC and the camera on iOS and Android: react-native-webrtc.
 *
 * That library is native code, so it is only present in a development build or
 * a store build, not in Expo Go. It is loaded on first use and only when the
 * native module exists; otherwise webrtcAvailable() is false and the app falls
 * back to clip upload.
 */
import { NativeModules } from 'react-native';

import { SignSpeakError } from './signSpeak';
import type { PeerLike, RealtimeDeps, StreamLike } from './signSpeakRealtime';

/** Same request as on web (./webrtc.ts): about 640x480 at 30 fps, front camera, no audio. */
export const CAMERA_CONSTRAINTS = {
  audio: false,
  video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } },
} as const;

export function webrtcAvailable(): boolean {
  return NativeModules.WebRTCModule != null;
}

function lib(): typeof import('react-native-webrtc') {
  if (!webrtcAvailable()) throw new SignSpeakError('not-configured', 'react-native-webrtc is not in this build.');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('react-native-webrtc');
}

export const rtc: RealtimeDeps = {
  createPeerConnection: (config) => new (lib().RTCPeerConnection)(config) as unknown as PeerLike,
};

/** Asks for the front camera (the system shows its permission prompt). No audio. */
export async function openCamera(): Promise<StreamLike> {
  const { mediaDevices } = lib();
  try {
    return (await mediaDevices.getUserMedia(CAMERA_CONSTRAINTS)) as unknown as StreamLike;
  } catch (cause) {
    throw new SignSpeakError('camera', `Camera unavailable: ${String((cause as Error)?.name ?? '')} ${String((cause as Error)?.message ?? cause)}`, { cause });
  }
}

export function stopCamera(stream: StreamLike | null | undefined): void {
  stream?.getTracks().forEach((track) => track.stop());
}
