import React, { useCallback, useMemo, useState } from 'react';
import { BackHandler, Linking, Pressable, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScrollView, RefreshControl } from 'react-native';
import { Avatar, Button, Card, ConfirmDialog, Divider, EmptyState, ErrorState, IconBadge, IconButton, InfoNote, LoadView, Muted, Row, SectionHeader, Skeleton, T } from '../../components/ui';
import { AlertRow, DeviceCard, LogRow, TodayDoseRow, prettyDate } from '../../components/domain';
import { LogoIcon } from '../../brand/Logo';
import { useTheme } from '../../theme/ThemeProvider';
import { radius, space } from '../../theme/tokens';
import { useAlerts, useIsOwner, useSession, useUnreadCount } from '../../store/session';
import { valueOf } from '../../lib/types';
import { adherence, addDays, ageOn, greeting, todayDoses, upcomingAppointments } from '../../lib/logic';
import { auth } from '../../lib/firebase';
import type { TabProps } from '../../navigation/types';

export function HomeScreen({ navigation }: TabProps<'Home'>) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const s = useSession();
  const alerts = useAlerts();
  const unread = useUnreadCount();
  const isOwner = useIsOwner();
  const [exitAsk, setExitAsk] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Back on Home asks before leaving the app
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        setExitAsk(true);
        return true;
      });
      return () => sub.remove();
    }, []),
  );

  const profile = valueOf(s.profile);
  const patient = valueOf(s.patient);
  const logs = valueOf(s.logs) ?? [];
  const now = new Date(s.now);
  const myName = profile?.name || auth.currentUser?.displayName || '';
  const doses = useMemo(() => todayDoses(valueOf(s.medicines) ?? [], logs, now), [s.medicines, s.logs, s.now]); // eslint-disable-line react-hooks/exhaustive-deps
  const week = adherence(logs, addDays(now, -6), now);
  const nextAppt = upcomingAppointments(valueOf(s.appointments) ?? [], now)[0];
  const read = profile?.readAlerts ?? {};

  const refresh = () => {
    setRefreshing(true);
    s.retry();
    setTimeout(() => setRefreshing(false), 800);
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={{ padding: space.l, paddingTop: insets.top + space.s, gap: space.m, paddingBottom: space.xxl }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[c.primary]} tintColor={c.primary} />}
      >
        <Row>
          <LogoIcon size={30} />
          <View style={{ flex: 1 }}>
            <Muted>{greeting(now)}</Muted>
            <T v="h1" numberOfLines={1}>{myName.split(' ')[0] || 'there'}</T>
          </View>
          <IconButton icon="notifications-outline" label={`Alerts, ${unread} unread`} badge={unread} onPress={() => navigation.navigate('Alerts')} />
        </Row>

        {auth.currentUser && !auth.currentUser.emailVerified ? (
          <Pressable onPress={() => navigation.navigate('VerifyEmail')} accessibilityRole="button">
            <InfoNote icon="mail-unread-outline" tone="warn" text="Verify your email so you can recover this account. Tap to continue." />
          </Pressable>
        ) : null}

        {/* Patient profile card */}
        {s.patient.state === 'loading' ? (
          <Skeleton lines={3} />
        ) : s.patient.state === 'error' ? (
          <ErrorState message={s.patient.message} onRetry={s.retry} />
        ) : patient ? (
          <Card tone="primary" onPress={() => navigation.navigate('PatientProfile')} index={0} accessibilityLabel={`Looking after ${patient.name}`}>
            <Row>
              <Avatar name={patient.name} size={58} />
              <View style={{ flex: 1 }}>
                <T v="label" color={c.onPrimary} style={{ opacity: 0.85 }}>LOOKING AFTER</T>
                <T v="h2" color={c.onPrimary}>{patient.name}</T>
                <T v="small" color={c.onPrimary} style={{ opacity: 0.85 }}>
                  {[ageOn(patient.dob, now) != null ? `${ageOn(patient.dob, now)} years` : null, isOwner ? 'You are the owner' : 'You are a caregiver'].filter(Boolean).join(' · ')}
                </T>
              </View>
              <Ionicons name="chevron-forward" size={22} color={c.onPrimary} />
            </Row>
            <View style={{ height: 1, backgroundColor: 'rgba(255,255,255,0.2)', marginVertical: space.m }} />
            <Row style={{ justifyContent: 'space-around' }}>
              <Stat label="This week" value={week.percent == null ? '—' : `${week.percent}%`} />
              <Stat label="Taken" value={String(week.taken)} />
              <Stat label="Missed" value={String(week.missed)} />
            </Row>
          </Card>
        ) : null}

        {patient ? <DeviceCard hasDevice={patient.devices.length > 0} status={valueOf(s.device)} now={s.now} onPress={() => navigation.navigate('Devices')} index={1} /> : null}

        <SectionHeader title="Today's medicines" action="Manage" onAction={() => navigation.navigate('Health')} />
        <LoadView load={s.medicines} onRetry={s.retry}>
          {() =>
            doses.length === 0 ? (
              <Card>
                <EmptyState icon="medkit-outline" title="No reminders yet" body="Add a medicine and the box will ring at that time." action="Add medicine" onAction={() => navigation.navigate('MedicineEdit', {})} />
              </Card>
            ) : (
              <Card index={2}>
                {doses.map((d, i) => (
                  <View key={d.medicine.id}>
                    {i > 0 ? <Divider /> : null}
                    <TodayDoseRow d={d} />
                  </View>
                ))}
              </Card>
            )
          }
        </LoadView>

        <SectionHeader title="Quick actions" />
        <Row gap={space.s}>
          <Quick icon="add-circle-outline" label="Medicine" onPress={() => navigation.navigate('MedicineEdit', {})} />
          <Quick icon="calendar-outline" label="Appointment" onPress={() => navigation.navigate('AppointmentEdit', {})} />
          {isOwner ? (
            <Quick icon="person-add-outline" label="Invite" onPress={() => navigation.navigate('Caregivers')} />
          ) : (
            <Quick icon="time-outline" label="History" onPress={() => navigation.navigate('History')} />
          )}
          <Quick icon="stats-chart-outline" label="Trends" onPress={() => navigation.navigate('Health')} />
        </Row>

        <EmergencyCard onManage={() => navigation.navigate('Contacts')} />

        <SectionHeader title="Upcoming appointment" action="All" onAction={() => navigation.navigate('Appointments')} />
        {nextAppt ? (
          <Card onPress={() => navigation.navigate('AppointmentEdit', { id: nextAppt.id })}>
            <Row>
              <IconBadge icon="calendar" />
              <View style={{ flex: 1 }}>
                <T v="h3">{nextAppt.title}</T>
                <Muted>{[prettyDate(nextAppt.date), nextAppt.time, nextAppt.doctor].filter(Boolean).join(' · ')}</Muted>
              </View>
            </Row>
          </Card>
        ) : (
          <Card>
            <Muted>No upcoming appointments.</Muted>
          </Card>
        )}

        <SectionHeader title="Recent alerts" action={alerts.length ? 'See all' : undefined} onAction={() => navigation.navigate('Alerts')} />
        <Card onPress={alerts.length ? () => navigation.navigate('Alerts') : undefined}>
          {alerts.length === 0 ? (
            <Row>
              <Ionicons name="checkmark-circle" size={22} color={c.success} />
              <Muted>All clear: no alerts in the last 7 days.</Muted>
            </Row>
          ) : (
            alerts.slice(0, 3).map((a, i) => (
              <View key={a.id}>
                {i > 0 ? <Divider /> : null}
                <AlertRow a={a} unread={!read[a.id]} now={s.now} />
              </View>
            ))
          )}
        </Card>

        <SectionHeader title="Recent activity" action="History" onAction={() => navigation.navigate('History')} />
        <LoadView load={s.logs} onRetry={s.retry}>
          {(list) =>
            list.length === 0 ? (
              <Card>
                <Muted>No doses recorded yet. Records appear when the box reports a dose as taken or missed.</Muted>
              </Card>
            ) : (
              <Card>
                {list.slice(0, 4).map((l, i) => (
                  <View key={l.id}>
                    {i > 0 ? <Divider /> : null}
                    <LogRow l={l} />
                  </View>
                ))}
              </Card>
            )
          }
        </LoadView>
      </ScrollView>

      <ConfirmDialog
        visible={exitAsk}
        title="Exit Medico?"
        body="Reminders on the medicine box keep working when the app is closed."
        confirm="Exit"
        onConfirm={() => BackHandler.exitApp()}
        onCancel={() => setExitAsk(false)}
      />
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  const { c } = useTheme();
  return (
    <View style={{ alignItems: 'center' }}>
      <T v="h2" color={c.onPrimary}>{value}</T>
      <T v="small" color={c.onPrimary} style={{ opacity: 0.85 }}>{label}</T>
    </View>
  );
}

function Quick({ icon, label, onPress }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Animated.View entering={FadeInDown.delay(150)} style={{ flex: 1 }}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={({ pressed }) => ({ backgroundColor: pressed ? c.roseStrong : c.rose, borderRadius: radius.m, paddingVertical: space.m, alignItems: 'center', gap: 6 })}
      >
        <Ionicons name={icon} size={24} color={c.primary} />
        <T v="label" color={c.primary} style={{ fontSize: 12 }}>{label}</T>
      </Pressable>
    </Animated.View>
  );
}

function EmergencyCard({ onManage }: { onManage: () => void }) {
  const { c } = useTheme();
  const patient = valueOf(useSession((s) => s.patient));
  const contact = patient?.contacts[0];
  return (
    <Card onPress={contact ? undefined : onManage} style={{ borderLeftWidth: 4, borderLeftColor: c.error }}>
      <Row>
        <IconBadge icon="medical" color={c.error} />
        <View style={{ flex: 1 }}>
          <T v="h3">Emergency contact</T>
          <Muted>{contact ? [contact.name, contact.relation].filter(Boolean).join(' · ') : 'None added yet. Tap to add one.'}</Muted>
        </View>
        {contact ? <Button title="Call" icon="call" variant="danger" onPress={() => Linking.openURL(`tel:${contact.phone}`)} /> : null}
      </Row>
    </Card>
  );
}
