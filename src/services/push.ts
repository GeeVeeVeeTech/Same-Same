/**
 * Push notifications, app side: asks for permission, gives this phone's Expo
 * push token to the server, and reads the screen a tapped notification names.
 * What is sent, and when, is the server's business (src/server/push.ts).
 *
 * expo-notifications is loaded only when it is needed, inside a try: a build
 * made before the library was added has no native code for it, and web has no
 * push tokens at all. In both, everything here quietly does nothing.
 */
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { apiCall } from './api';

/** Must match PUSH_CHANNEL in src/server/push.ts: Android drops a message sent on a channel the app never made. */
export const MATCH_CHANNEL = 'matches';

/** The match screen a notification opens, or null when its data names anything else. */
export function matchUrlFrom(data: unknown): `/match?id=${string}` | null {
  const url = typeof data === 'object' && data !== null ? (data as { url?: unknown }).url : null;
  return typeof url === 'string' && /^\/match\?id=[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(url)
    ? (url as `/match?id=${string}`)
    : null;
}

type Notifications = typeof import('expo-notifications');

/** The library, or null where notifications cannot work. */
export async function loadNotifications(): Promise<Notifications | null> {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return null;
  try {
    return await import('expo-notifications');
  } catch {
    return null;
  }
}

/** The token this phone last gave the server, so sign-out can take it back. */
let registered: string | null = null;

/**
 * Turns match notifications on for the signed-in player on this phone.
 * `ask`: show the system's permission question if it has not been answered yet.
 * Without it, this only refreshes the token where permission was already given.
 */
export async function enableMatchNotifications({ ask }: { ask: boolean }): Promise<'on' | 'off' | 'unavailable'> {
  const Notifications = await loadNotifications();
  if (!Notifications) return 'unavailable';
  try {
    // Android 13 and later only ask for permission once a channel exists.
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(MATCH_CHANNEL, { name: 'Matches', importance: Notifications.AndroidImportance.DEFAULT });
    }
    let permission = await Notifications.getPermissionsAsync();
    if (!permission.granted && ask && permission.canAskAgain) permission = await Notifications.requestPermissionsAsync();
    if (!permission.granted) return 'off';
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (typeof projectId !== 'string') return 'unavailable';
    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    const saved = await apiCall('/api/push/register', { method: 'POST', body: { token, platform: Platform.OS } });
    if (!saved.ok) return 'off';
    registered = token;
    return 'on';
  } catch {
    // No push credentials in this build, a simulator without them, or no network.
    return 'unavailable';
  }
}

/** Before sign-out: this phone stops getting the player's notifications. */
export async function disableMatchNotifications(): Promise<void> {
  const token = registered;
  registered = null;
  if (token) await apiCall('/api/push/unregister', { method: 'POST', body: { token } });
}
