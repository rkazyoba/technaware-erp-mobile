import { Platform } from 'react-native';
import { registerPushToken } from '../api';
import { EAS_PROJECT_ID } from '../config/appInfo';

function projectId(): string | undefined {
  return EAS_PROJECT_ID;
}

async function notificationsModule() {
  try {
    return await import('expo-notifications');
  } catch {
    return null;
  }
}

export async function registerStaffPush(authToken: string): Promise<string | null> {
  if (!authToken || Platform.OS === 'web') {
    return null;
  }

  const Notifications = await notificationsModule();
  if (!Notifications) {
    return null;
  }

  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('sos', {
      name: 'SOS alerts',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 400, 200, 400],
      sound: 'default',
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    });
  }

  const existing = await Notifications.getPermissionsAsync();
  let status = existing.status;
  if (status !== 'granted') {
    const asked = await Notifications.requestPermissionsAsync();
    status = asked.status;
  }
  if (status !== 'granted') {
    return null;
  }

  const token = (
    await Notifications.getExpoPushTokenAsync({
      projectId: projectId(),
    })
  ).data;

  if (!token) {
    return null;
  }

  await registerPushToken(authToken, {
    token,
    platform: Platform.OS,
    app: 'staff',
  });

  return token;
}
