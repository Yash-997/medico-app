// Local notifications only. Push (Firebase Cloud Messaging) is not configured in this project:
// it needs a Cloud Function on Firebase's paid Blaze plan to send pushes when the app is closed.
import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { appointmentTime } from './logic';
import type { Alert, Appointment } from './types';

const CHANNEL = 'alerts';
const SHOWN = 'medico.notified';
const SCHEDULED = 'medico.apptReminders';
export const REMINDER_LEAD_MS = 60 * 60 * 1000;

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

export async function setupNotifications(): Promise<boolean> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Medicine alerts',
      description: 'Missed doses, medicine box problems and appointment reminders',
      importance: Notifications.AndroidImportance.HIGH,
      lightColor: '#8F3D5A',
    });
  }
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

export const notificationsAllowed = async () => (await Notifications.getPermissionsAsync()).granted;

/** Shows each alert once as a phone notification (while the app is running). */
export async function notifyNewAlerts(alerts: Alert[], read: Record<string, true>, patientName: string) {
  if (!(await notificationsAllowed())) return;
  const shown = new Set<string>(JSON.parse((await AsyncStorage.getItem(SHOWN)) ?? '[]'));
  let changed = false;
  for (const a of alerts) {
    if (a.kind === 'appointment' || shown.has(a.id) || read[a.id]) continue;
    if (Date.now() - a.time > 24 * 3_600_000) {
      shown.add(a.id); // don't announce old history on first launch
      changed = true;
      continue;
    }
    await Notifications.scheduleNotificationAsync({
      content: { title: `${patientName}: ${a.title}`, body: a.body, data: { screen: 'Alerts' } },
      trigger: null,
    });
    shown.add(a.id);
    changed = true;
  }
  if (changed) await AsyncStorage.setItem(SHOWN, JSON.stringify([...shown].slice(-300)));
}

/** Keeps one reminder, an hour before, for each upcoming appointment. */
export async function syncAppointmentReminders(appts: Appointment[], patientName: string, enabled: boolean) {
  const map: Record<string, { key: string; id: string }> = JSON.parse((await AsyncStorage.getItem(SCHEDULED)) ?? '{}');
  const wanted = new Map<string, Appointment>();
  if (enabled && (await notificationsAllowed())) {
    for (const a of appts) {
      const at = appointmentTime(a);
      if (at && at.getTime() - REMINDER_LEAD_MS > Date.now()) wanted.set(a.id, a);
    }
  }
  for (const [apptId, s] of Object.entries(map)) {
    const a = wanted.get(apptId);
    if (!a || s.key !== `${a.date} ${a.time} ${a.title}`) {
      await Notifications.cancelScheduledNotificationAsync(s.id).catch(() => {});
      delete map[apptId];
    }
  }
  for (const [apptId, a] of wanted) {
    if (map[apptId]) continue;
    const at = appointmentTime(a)!;
    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title: `Appointment in 1 hour: ${a.title}`,
        body: [patientName, a.doctor, a.place].filter(Boolean).join(' · '),
        data: { screen: 'Appointments' },
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(at.getTime() - REMINDER_LEAD_MS), channelId: CHANNEL },
    });
    map[apptId] = { key: `${a.date} ${a.time} ${a.title}`, id };
  }
  await AsyncStorage.setItem(SCHEDULED, JSON.stringify(map));
}

export async function clearAllNotifications() {
  await Notifications.cancelAllScheduledNotificationsAsync().catch(() => {});
  await AsyncStorage.multiRemove([SHOWN, SCHEDULED]);
}
