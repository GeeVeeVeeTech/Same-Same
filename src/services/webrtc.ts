/**
 * WebRTC and the camera on web: the browser's own implementation.
 * The native version is ./webrtc.native.ts (react-native-webrtc).
 * Nothing here runs at import time, so server rendering can load this file.
 */
import { SignSpeakError } from './signSpeak';
import type { PeerLike, RealtimeDeps, StreamLike } from './signSpeakRealtime';

/**
 * Sign-Speak's FAQ: send about 640x480, not 1080p. Recognition is several times
 * faster and accuracy holds up. `ideal` lets a camera that cannot do it pick its nearest size.
 */
export const CAMERA_CONSTRAINTS = {
  audio: false,
  video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } },
} as const;

export function webrtcAvailable(): boolean {
  return (
    typeof RTCPeerConnection !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getUserMedia === 'function'
  );
}

export const rtc: RealtimeDeps = {
  createPeerConnection: (config) => new RTCPeerConnection(config) as unknown as PeerLike,
};

/** Asks for the front camera (the browser shows its permission prompt). No audio. */
export async function openCamera(): Promise<StreamLike> {
  try {
    return await navigator.mediaDevices.getUserMedia(CAMERA_CONSTRAINTS);
  } catch (cause) {
    throw new SignSpeakError('camera', `Camera unavailable: ${String((cause as Error)?.name ?? '')} ${String((cause as Error)?.message ?? cause)}`, { cause });
  }
}

export function stopCamera(stream: StreamLike | null | undefined): void {
  stream?.getTracks().forEach((track) => track.stop());
}
