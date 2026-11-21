import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * Push notifications for coach messages. Nothing here asks for permission unless the parent chose to turn
 * notifications on; if they already allowed it, the device is registered quietly. The notification itself only says
 * that the coach wrote: the message stays in the chat.
 */
const TOKEN_KEY = 'raise-safe-push-token';

// Show a banner while the app is open; no sound, no badge.
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

export type PushRegistration =
  | { status: 'registered'; token: string }
  | { status: 'denied' }
  /** No token could be made: Expo Go, no network, or the device cannot receive push. */
  | { status: 'unavailable' };

const allowed = (settings: Notifications.NotificationPermissionsStatus) => settings.granted || settings.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;

export async function pushAllowed(): Promise<boolean> {
  try { return allowed(await Notifications.getPermissionsAsync()); } catch { return false; }
}

/** Asks for permission only when `ask` is true. Returns the device token when everything is in place. */
export async function registerForPush(ask: boolean): Promise<PushRegistration> {
  try {
    if (Platform.OS === 'android') {
      // Android 13 and later need the channel to exist before a token is requested.
      await Notifications.setNotificationChannelAsync('default', { name: 'default', importance: Notifications.AndroidImportance.DEFAULT });
    }
    let settings = await Notifications.getPermissionsAsync();
    if (!allowed(settings) && ask) settings = await Notifications.requestPermissionsAsync();
    if (!allowed(settings)) return { status: 'denied' };
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    const { data } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    await SecureStore.setItemAsync(TOKEN_KEY, data).catch(() => undefined);
    return { status: 'registered', token: data };
  } catch {
    return { status: 'unavailable' };
  }
}

export async function savedPushToken(): Promise<string | null> {
  try { return await SecureStore.getItemAsync(TOKEN_KEY); } catch { return null; }
}

export async function forgetPushToken(): Promise<void> {
  try { await SecureStore.deleteItemAsync(TOKEN_KEY); } catch { /* nothing to forget */ }
}

/** The child a tapped notification is about, if any. */
export function childOf(response: Notifications.NotificationResponse | null | undefined): string | null {
  const data = response?.notification.request.content.data as { childId?: unknown } | undefined;
  return typeof data?.childId === 'string' ? data.childId : null;
}

export const onNotificationTapped = (listener: (response: Notifications.NotificationResponse) => void) => Notifications.addNotificationResponseReceivedListener(listener);
export const onNotificationReceived = (listener: () => void) => Notifications.addNotificationReceivedListener(listener);
export const lastNotificationTap = () => Notifications.getLastNotificationResponseAsync();
