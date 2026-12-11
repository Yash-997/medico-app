import { useEffect } from 'react';
import * as Notifications from 'expo-notifications';
import { useNavigation } from '@react-navigation/native';
import { useAlerts, useSession } from '../store/session';
import { valueOf } from '../lib/types';
import { notifyNewAlerts, setupNotifications, syncAppointmentReminders } from '../lib/notify';

/** Keeps phone notifications in step with the live data while the app runs. */
export function NotificationSync() {
  const navigation = useNavigation();
  const alerts = useAlerts();
  const profile = useSession((s) => s.profile);
  const patient = useSession((s) => s.patient);
  const appts = useSession((s) => s.appointments);
  const prefs = useSession((s) => s.alertPrefs);
  const name = valueOf(patient)?.name ?? '';

  useEffect(() => {
    setupNotifications().catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener((r) => {
      const screen = r.notification.request.content.data?.screen;
      if (screen === 'Alerts') navigation.navigate('Alerts');
      if (screen === 'Appointments') navigation.navigate('Tabs', { screen: 'Appointments' });
    });
    return () => sub.remove();
  }, [navigation]);

  useEffect(() => {
    if (!name) return;
    notifyNewAlerts(alerts, valueOf(profile)?.readAlerts ?? {}, name).catch(() => {});
  }, [alerts, profile, name]);

  useEffect(() => {
    const list = valueOf(appts);
    if (list && name) syncAppointmentReminders(list, name, prefs.appointments).catch(() => {});
  }, [appts, name, prefs.appointments]);

  return null;
}
