import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { useSession } from './session';
import { sitePath } from './site';

/** Push notifications (FR-NOT-006): reminders, replies and news of the learner's courses, as chosen on the Account page. */
export type PushState = 'unknown' | 'on' | 'ask' | 'refused' | 'unavailable';
const projectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID;
const possible = Platform.OS !== 'web' && Device.isDevice && !!projectId;

if (Platform.OS !== 'web') {
  // Also while the app is open.
  Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }) });
}

export function usePush(translate: (text: string) => string) {
  const { user, call } = useSession();
  const [state, setState] = useState<PushState>(possible ? 'unknown' : 'unavailable');

  const register = useCallback(async () => {
    try {
      if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('default', { name: translate('Reminders and replies'), importance: Notifications.AndroidImportance.DEFAULT });
      const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
      await call('POST', '/app/devices', { token, platform: Platform.OS });
      setState('on');
    } catch {
      setState('ask'); // no connection, or the phone's own service is not there: the button tries again
    }
  }, [call, translate]);

  useEffect(() => {
    if (!possible || !user) return;
    // Allowed before: tell Qademy this phone's address again, which can change.
    void Notifications.getPermissionsAsync().then((p) => (p.granted ? register() : setState(p.canAskAgain ? 'ask' : 'refused')), () => setState('unavailable'));
  }, [user, register]);

  const turnOn = useCallback(async () => {
    const p = await Notifications.requestPermissionsAsync();
    if (p.granted) await register();
    else setState(p.canAskAgain ? 'ask' : 'refused');
  }, [register]);
  return { state, turnOn };
}

/** Pressing a push notification opens what it is about. */
export function useOpenedPush(ready: boolean) {
  const router = useRouter();
  useEffect(() => {
    if (Platform.OS === 'web' || !ready) return;
    const open = (response: Notifications.NotificationResponse | null) => {
      if (!response) return;
      Notifications.clearLastNotificationResponse();
      const to = sitePath(response.notification.request.content.data?.link as string | null);
      if (to) router.push({ pathname: '/site', params: { to } });
      else router.push('/notifications');
    };
    open(Notifications.getLastNotificationResponse());
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
  }, [ready, router]);
}
