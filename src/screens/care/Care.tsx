import React, { useState } from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button, Card, ConfirmDialog, EmptyState, Field, IconBadge, IconButton, InfoNote, ListRow, LoadView, MenuGroup, Muted, Pill, Row, Screen, SectionHeader, Segmented, T } from '../../components/ui';
import { DateField, TimeField } from '../../components/domain';
import { useTheme } from '../../theme/ThemeProvider';
import { radius, space } from '../../theme/tokens';
import { useSession } from '../../store/session';
import { Appointment, valueOf } from '../../lib/types';
import { isoDate, parseDate } from '../../lib/logic';
import * as repo from '../../lib/repo';
import { useAction } from '../../lib/useAction';
import type { MainProps, ServiceKey, TabProps } from '../../navigation/types';

/**
 * Services that need a backend this project doesn't have. Each states what's missing instead of
 * showing invented doctors or results. Integration point: replace the screen with a call to the
 * service's API once one is chosen.
 */
const SERVICES: Record<ServiceKey, { title: string; icon: React.ComponentProps<typeof Ionicons>['name']; needs: string; body: string; integration: string }> = {
  doctors: {
    title: 'Find a doctor',
    icon: 'search-outline',
    needs: 'A verified doctor directory API',
    body: 'Searching doctors and viewing their profiles needs a verified directory with specialities, clinics and availability. Medico is not connected to one, and listing made-up doctors would be unsafe.',
    integration: 'GET /doctors?near={lat,lng}&speciality={s} → [{ id, name, speciality, clinic, phone }]',
  },
  booking: {
    title: 'Book online',
    icon: 'calendar-number-outline',
    needs: 'A clinic or hospital booking system',
    body: 'Booking a slot needs a system that holds real availability and confirms bookings. Until one is connected, add appointments you booked by phone with "Add appointment"; everyone in the care team sees them and gets a reminder.',
    integration: 'GET /doctors/{id}/slots and POST /bookings { slotId, patientId }',
  },
  records: {
    title: 'Medical documents',
    icon: 'document-text-outline',
    needs: 'Firebase Storage with access rules, or a health-records provider',
    body: 'Uploading reports and prescriptions needs secure file storage with consent and access rules. It is not set up in this project. Conditions, allergies and notes can be kept in Medical records.',
    integration: 'Firebase Storage path records/{patientId}/{file} with rules matching patients/{patientId}',
  },
  symptoms: {
    title: 'Symptom check',
    icon: 'pulse-outline',
    needs: 'A clinically validated symptom-assessment service',
    body: 'Medico does not offer a symptom checker. Any symptom assessment is for information only and is never a medical diagnosis. If you feel unwell, contact a doctor. In an emergency, call 112 or your local emergency number.',
    integration: 'POST /triage { answers } → { advice, urgency } from a certified provider',
  },
};

export function AppointmentsScreen({ navigation }: TabProps<'Appointments'>) {
  const { c } = useTheme();
  const s = useSession();
  const [view, setView] = useState<'upcoming' | 'past'>('upcoming');
  const today = isoDate(new Date(s.now));

  return (
    <Screen title="Appointments" large onRefresh={s.retry} refreshing={false} right={<IconButton icon="add-circle" label="Add appointment" color={c.primary} onPress={() => navigation.navigate('AppointmentEdit', {})} />}>
      <Muted>Doctor visits for this person, shared with the whole care team. You get a reminder an hour before.</Muted>
      <Segmented options={[{ value: 'upcoming', label: 'Upcoming' }, { value: 'past', label: 'History' }]} value={view} onChange={setView} />
      <LoadView load={s.appointments} onRetry={s.retry}>
        {(all) => {
          const list = view === 'upcoming' ? all.filter((a) => a.date >= today) : all.filter((a) => a.date < today).reverse();
          return list.length === 0 ? (
            <Card>
              <EmptyState
                icon="calendar-clear-outline"
                title={view === 'upcoming' ? 'No upcoming appointments' : 'No past appointments'}
                body="Add visits you've booked so everyone can see them."
                action={view === 'upcoming' ? 'Add appointment' : undefined}
                onAction={() => navigation.navigate('AppointmentEdit', {})}
              />
            </Card>
          ) : (
            <>
              {list.map((a, i) => (
                <AppointmentCard key={a.id} a={a} index={i} onPress={() => navigation.navigate('AppointmentEdit', { id: a.id })} />
              ))}
            </>
          );
        }}
      </LoadView>

      <SectionHeader title="Medical services" />
      <MenuGroup>
        <ListRow icon="folder-open-outline" title="Medical records" subtitle="Conditions, allergies and notes" onPress={() => navigation.navigate('MedicalRecords')} />
        <ListRow icon="medkit-outline" title="Medication reminders" subtitle="Managed in Health" onPress={() => navigation.navigate('Tabs', { screen: 'Health' })} />
        {(Object.keys(SERVICES) as ServiceKey[]).map((k) => (
          <ListRow key={k} icon={SERVICES[k].icon} color={c.primaryLight} title={SERVICES[k].title} subtitle="Not connected yet" onPress={() => navigation.navigate('Service', { key: k })} />
        ))}
      </MenuGroup>
    </Screen>
  );
}

function AppointmentCard({ a, onPress, index }: { a: Appointment; onPress: () => void; index: number }) {
  const { c } = useTheme();
  const d = parseDate(a.date);
  return (
    <Card onPress={onPress} index={index}>
      <Row>
        <View style={{ width: 60, borderRadius: radius.m, backgroundColor: c.rose, alignItems: 'center', paddingVertical: space.s }}>
          <T v="label" color={c.primary}>{d?.toLocaleDateString(undefined, { month: 'short' }).toUpperCase() ?? ''}</T>
          <T v="h1" color={c.primary}>{d?.getDate() ?? '?'}</T>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <T v="h3">{a.title}</T>
          <Muted>{[a.time, a.doctor].filter(Boolean).join(' · ') || 'No time set'}</Muted>
          {a.place ? <Muted>{a.place}</Muted> : null}
        </View>
        <Ionicons name="chevron-forward" size={20} color={c.textMuted} />
      </Row>
    </Card>
  );
}

export function AppointmentEditScreen({ navigation, route }: MainProps<'AppointmentEdit'>) {
  const { c } = useTheme();
  const s = useSession();
  const id = route.params?.id;
  const existing = valueOf(s.appointments)?.find((a) => a.id === id);
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const [a, setA] = useState<Appointment>(existing ?? { id: '', title: '', doctor: '', place: '', date: isoDate(tomorrow), time: '10:00', notes: '' });
  const [titleError, setTitleError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { run, busy } = useAction();

  if (id && !existing) {
    return (
      <Screen title="Appointment" onBack={navigation.goBack}>
        <LoadView load={s.appointments} onRetry={s.retry}>
          {() => <EmptyState icon="calendar-outline" title="Appointment not found" body="It may have been deleted." action="Back" onAction={navigation.goBack} />}
        </LoadView>
      </Screen>
    );
  }

  const save = () => {
    const err = a.title.trim() ? null : 'Enter what the appointment is for';
    setTitleError(err);
    if (err || !s.patientId) return;
    const pid = s.patientId;
    run(() => repo.saveAppointment(pid, a), { success: 'Appointment saved', onDone: navigation.goBack });
  };

  return (
    <Screen
      title={id ? 'Appointment' : 'Add appointment'}
      onBack={navigation.goBack}
      right={id ? <IconButton icon="trash-outline" label="Delete appointment" color={c.error} onPress={() => setConfirmDelete(true)} /> : null}
      footer={<Button title="Save" onPress={save} loading={busy} />}
    >
      <Field label="What is it for?" icon="clipboard-outline" value={a.title} onChangeText={(t) => setA({ ...a, title: t })} error={titleError} placeholder="e.g. Diabetes check-up" />
      <Row gap={space.s} style={{ alignItems: 'flex-start' }}>
        <DateField label="Date" value={a.date} onChange={(d) => setA({ ...a, date: d })} />
        <TimeField label="Time" value={a.time} onChange={(t) => setA({ ...a, time: t })} />
      </Row>
      <Field label="Doctor (optional)" icon="person-outline" value={a.doctor} onChangeText={(t) => setA({ ...a, doctor: t })} />
      <Field label="Clinic or hospital (optional)" icon="business-outline" value={a.place} onChangeText={(t) => setA({ ...a, place: t })} />
      <Field label="Notes (optional)" icon="create-outline" value={a.notes} onChangeText={(t) => setA({ ...a, notes: t })} multiline placeholder="Reports to carry, questions to ask" />
      <ConfirmDialog
        visible={confirmDelete}
        title="Delete this appointment?"
        body="It will be removed for everyone in the care team, along with its reminder."
        confirm="Delete"
        destructive
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          setConfirmDelete(false);
          if (s.patientId && id) {
            const pid = s.patientId;
            run(() => repo.deleteAppointment(pid, id), { success: 'Appointment deleted', onDone: navigation.goBack });
          }
        }}
      />
    </Screen>
  );
}

export function ServiceScreen({ navigation, route }: MainProps<'Service'>) {
  const { c } = useTheme();
  const svc = SERVICES[route.params.key];
  return (
    <Screen title={svc.title} onBack={navigation.goBack}>
      <View style={{ alignItems: 'center', gap: space.s, paddingVertical: space.l }}>
        <IconBadge icon={svc.icon} size={72} />
        <Pill label="Not connected yet" tone="neutral" />
      </View>
      <T>{svc.body}</T>
      {route.params.key === 'symptoms' ? <InfoNote tone="bad" icon="warning-outline" text="Information only. Not a medical diagnosis." /> : null}
      <Card tone="rose">
        <T v="h3">Needed to turn this on</T>
        <T style={{ marginTop: 4 }}>{svc.needs}</T>
        <T v="label" color={c.textMuted} style={{ marginTop: space.m }}>INTEGRATION POINT</T>
        <T v="small" style={{ fontFamily: 'monospace', marginTop: 4 }}>{svc.integration}</T>
      </Card>
      {route.params.key === 'booking' ? <Button title="Add an appointment" onPress={() => navigation.replace('AppointmentEdit', {})} /> : null}
      {route.params.key === 'records' ? <Button title="Open medical records" onPress={() => navigation.replace('MedicalRecords')} /> : null}
    </Screen>
  );
}

/** Medical history kept by the family: conditions, allergies and notes. */
export function MedicalRecordsScreen({ navigation }: MainProps<'MedicalRecords'>) {
  const s = useSession();
  return (
    <Screen title="Medical records" onBack={navigation.goBack}>
      <LoadView load={s.patient} onRetry={s.retry}>
        {(p) => <RecordsForm key={p.id} pid={p.id} initial={{ conditions: p.conditions, allergies: p.allergies, notes: p.notes }} />}
      </LoadView>
    </Screen>
  );
}

function RecordsForm({ pid, initial }: { pid: string; initial: { conditions: string; allergies: string; notes: string } }) {
  const [f, setF] = useState(initial);
  const { run, busy } = useAction();
  const dirty = JSON.stringify(f) !== JSON.stringify(initial);
  return (
    <>
      <Muted>Written by the care team for reference. Medico stores it as written and doesn't interpret it.</Muted>
      <Field label="Conditions" icon="fitness-outline" multiline value={f.conditions} onChangeText={(t) => setF({ ...f, conditions: t })} placeholder="e.g. Type 2 diabetes, high blood pressure" />
      <Field label="Allergies" icon="warning-outline" multiline value={f.allergies} onChangeText={(t) => setF({ ...f, allergies: t })} placeholder="e.g. Penicillin" />
      <Field label="Other notes" icon="document-text-outline" multiline value={f.notes} onChangeText={(t) => setF({ ...f, notes: t })} />
      <Button title="Save records" onPress={() => run(() => repo.updatePatient(pid, f), { success: 'Medical records saved' })} loading={busy} disabled={!dirty} />
      <InfoNote text="Uploading documents (reports, prescriptions) needs Firebase Storage, which isn't set up in this project." />
    </>
  );
}
