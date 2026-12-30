import { useRouter } from 'expo-router';
import { useEffect } from 'react';

import { loadNotifications, matchUrlFrom } from '@/services/push';

/**
 * Opens the match a tapped notification is about, whether the tap woke the app
 * or found it running, and lets a notification show while the app is open.
 * Call once, from the root layout.
 */
export function useMatchNotifications(): void {
  const router = useRouter();
  useEffect(() => {
    let alive = true;
    let stop: (() => void) | undefined;
    void loadNotifications().then(async (Notifications) => {
      if (!Notifications || !alive) return;
      try {
        Notifications.setNotificationHandler({
          handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
        });
        const open = (data: unknown) => {
          const url = matchUrlFrom(data);
          if (url) router.push(url);
        };
        const subscription = Notifications.addNotificationResponseReceivedListener((response) => open(response.notification.request.content.data));
        stop = () => subscription.remove();
        if (!alive) return stop();
        // The tap that started the app came before the listener was there.
        const last = await Notifications.getLastNotificationResponseAsync();
        if (last && alive) {
          open(last.notification.request.content.data);
          await Notifications.clearLastNotificationResponseAsync();
        }
      } catch {
        // A build without the library's native code: no notifications, nothing to open.
      }
    });
    return () => {
      alive = false;
      stop?.();
    };
  }, [router]);
}
