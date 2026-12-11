import { useEffect, useState } from 'react';
import { Linking, Share, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import {
  Avatar, BottomSheet, Button, Card, ConfirmDialog, EmptyState, Field, IconButton, InfoNote, ListRow, LoadView, MenuGroup, Muted, Pill, Row, Screen, SectionHeader, T, useToast,
} from '../../components/ui';
import { DateField, DeviceCard, relative } from '../../components/domain';
import { useTheme } from '../../theme/ThemeProvider';
import { space } from '../../theme/tokens';
import { useIsOwner, useSession } from '../../store/session';
import { Caregiver, EmergencyContact, Invite, PairedDevice, valueOf } from '../../lib/types';
import { ageOn, signalWord, validate } from '../../lib/logic';
import * as repo from '../../lib/repo';
import { useAction } from '../../lib/useAction';
import { auth } from '../../lib/firebase';
import type { MainProps, TabProps } from '../../navigation/types';

// ---------- account tab ----------

export function AccountScreen({ navigation }: TabProps<'Account'>) {
  const { c } = useTheme();
  const s = useSession();
  const isOwner = useIsOwner();
  const toast = useToast();
  const [logout, setLogout] = useState(false);
  const [switching, setSwitching] = useState(false);
  const me = valueOf(s.profile);
  const myName = me?.name || auth.currentUser?.displayName || '';
  const patientIds = Object.keys(me?.patients ?? {}).sort();

  return (
    <Screen title="Account" large>
      <Card onPress={() => navigation.navigate('MyProfile')} accessibilityLabel="Edit my profile">
        <Row>
          <Avatar name={myName} size={64} />
          <View style={{ flex: 1, gap: 2 }}>
            <T v="h2">{myName || 'Your name'}</T>
            <Muted>{auth.currentUser?.email ?? ''}</Muted>
            {me?.phone ? <Muted>{me.phone}</Muted> : null}
            <Row gap={space.xs}>
              <Pill label={me?.role === 'patient' ? 'Patient account' : 'Caregiver account'} tone="brand" />
              {!auth.currentUser?.emailVerified ? <Pill label="Email not verified" tone="warn" /> : null}
            </Row>
          </View>
          <Ionicons name="create-outline" size={22} color={c.primary} />
        </Row>
      </Card>

      <SectionHeader title="Person you look after" />
      <LoadView load={s.patient} onRetry={s.retry}>
        {(p) => (
          <MenuGroup>
            <ListRow icon="person-outline" title={p.name} subtitle={`${isOwner ? 'Owner' : 'Caregiver'} · profile and details`} onPress={() => navigation.navigate('PatientProfile')} />
            <ListRow
              icon="finger-print-outline"
              title="Patient ID"
              subtitle={p.id}
              right={<IconButton icon="copy-outline" label="Copy patient ID" onPress={() => Clipboard.setStringAsync(p.id).then(() => toast('Patient ID copied'))} />}
            />
            {patientIds.length > 1 ? <ListRow icon="swap-horizontal-outline" title="Switch person" subtitle={`${patientIds.length} profiles`} onPress={() => setSwitching(true)} /> : null}
            <ListRow icon="person-add-outline" title="Add or join another person" onPress={() => navigation.navigate('AddPerson')} />
          </MenuGroup>
        )}
      </LoadView>

      <SectionHeader title="Care team and devices" />
      <MenuGroup>
        <ListRow icon="people-outline" title="Caregivers" subtitle={isOwner ? 'Invite or remove family members' : 'See who else is caring'} onPress={() => navigation.navigate('Caregivers')} />
        <ListRow icon="medical-outline" color={c.error} title="Emergency contacts" onPress={() => navigation.navigate('Contacts')} />
        <ListRow icon="hardware-chip-outline" title="Medicine box" subtitle="Pairing, status and connection" onPress={() => navigation.navigate('Devices')} />
        <ListRow icon="folder-open-outline" title="Medical records" onPress={() => navigation.navigate('MedicalRecords')} />
        <ListRow icon="notifications-outline" title="Notifications" onPress={() => navigation.navigate('Alerts')} />
      </MenuGroup>

      <SectionHeader title="App" />
      <MenuGroup>
        <ListRow icon="settings-outline" title="Settings" onPress={() => navigation.navigate('Settings')} />
        <ListRow icon="shield-checkmark-outline" title="Account security" onPress={() => navigation.navigate('Security')} />
        <ListRow icon="lock-closed-outline" title="Privacy" onPress={() => navigation.navigate('Privacy')} />
        <ListRow icon="help-buoy-outline" title="Help and support" onPress={() => navigation.navigate('Help')} />
        <ListRow icon="information-circle-outline" title="About Medico" onPress={() => navigation.navigate('About')} />
        <ListRow icon="log-out-outline" title="Log out" danger onPress={() => setLogout(true)} />
      </MenuGroup>

      <LogoutDialog visible={logout} onClose={() => setLogout(false)} />
      <BottomSheet visible={switching} onClose={() => setSwitching(false)} title="Switch person">
        {patientIds.map((id) => (
          <PatientOption key={id} id={id} selected={id === s.patientId} onPress={() => { s.selectPatient(id); setSwitching(false); }} />
        ))}
      </BottomSheet>
    </Screen>
  );
}

function PatientOption({ id, selected, onPress }: { id: string; selected: boolean; onPress: () => void }) {
  const { c } = useTheme();
  const [name, setName] = useState('Loading…');
  useEffect(() => {
    repo.readPatientName(id).then(setName).catch(() => setName('No access'));
  }, [id]);
  return <ListRow icon="person-outline" title={name} onPress={onPress} right={<Ionicons name={selected ? 'radio-button-on' : 'radio-button-off'} size={22} color={c.primary} />} />;
}

export function LogoutDialog({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const signOut = useSession((s) => s.signOut);
  return (
    <ConfirmDialog
      visible={visible}
      title="Log out?"
      body="You'll need your email and password to sign in again. Reminders on the medicine box keep working."
      confirm="Log out"
      destructive
      onCancel={onClose}
      onConfirm={() => {
        onClose();
        signOut();
      }}
    />
  );
}

/** Shown when the owner removed this caregiver's access, or the profile was deleted. */
export function AccessRemovedScreen() {
  const s = useSession();
  const { run, busy } = useAction();
  const [logout, setLogout] = useState(false);
  return (
    <Screen>
      <View style={{ height: 60 }} />
      <EmptyState icon="lock-closed-outline" title="Access was removed" body="The owner of this profile removed your access, or the profile was deleted. You can remove it from your list." />
      <Button
        title="Remove from my list"
        loading={busy}
        onPress={() => s.user && s.patientId && run(() => repo.leavePatient(s.user!.uid, s.patientId!, false), { success: 'Removed' })}
      />
      <Button title="Log out" variant="ghost" onPress={() => setLogout(true)} />
      <LogoutDialog visible={logout} onClose={() => setLogout(false)} />
    </Screen>
  );
}

// ---------- my profile ----------

export function MyProfileScreen({ navigation }: MainProps<'MyProfile'>) {
  const s = useSession();
  const me = valueOf(s.profile);
  const [name, setName] = useState(me?.name || auth.currentUser?.displayName || '');
  const [phone, setPhone] = useState(me?.phone ?? '');
  const [dob, setDob] = useState(me?.dob ?? '');
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const { run, busy } = useAction();

  const save = () => {
    const e = { name: validate.name(name), phone: validate.phone(phone), dob: validate.pastDate(dob, new Date()) };
    setErrors(e);
    if (Object.values(e).some(Boolean) || !s.user) return;
    const uid = s.user.uid;
    run(() => repo.updateMyProfile(uid, { name, phone, dob }), { success: 'Profile saved', onDone: navigation.goBack });
  };

  return (
    <Screen title="My profile" onBack={navigation.goBack} footer={<Button title="Save" onPress={save} loading={busy} />}>
      <View style={{ alignItems: 'center', gap: space.s }}>
        <Avatar name={name} size={96} />
        <Muted style={{ textAlign: 'center' }}>Your picture shows your initials. Photo upload needs Firebase Storage, which isn't set up in this project.</Muted>
      </View>
      <Field label="Full name" icon="person-outline" value={name} onChangeText={setName} error={errors.name} />
      <Field label="Email" icon="mail-outline" value={auth.currentUser?.email ?? ''} editable={false} helper="Your sign-in email can't be changed here." />
      <Field label="Phone" icon="call-outline" value={phone} onChangeText={setPhone} error={errors.phone} keyboardType="phone-pad" />
      <DateField label="Date of birth" value={dob} onChange={setDob} max={new Date()} optional />
      {errors.dob ? <T v="small" color="#C94F60">{errors.dob}</T> : null}
    </Screen>
  );
}

// ---------- patient profile ----------

export function PatientProfileScreen({ navigation }: MainProps<'PatientProfile'>) {
  const s = useSession();
  return (
    <Screen title="Patient profile" onBack={navigation.goBack}>
      <LoadView load={s.patient} onRetry={s.retry}>
        {(p) => <PatientForm key={p.id} pid={p.id} initial={{ name: p.name, dob: p.dob, phone: p.phone }} onRecords={() => navigation.navigate('MedicalRecords')} />}
      </LoadView>
    </Screen>
  );
}

function PatientForm({ pid, initial, onRecords }: { pid: string; initial: { name: string; dob: string; phone: string }; onRecords: () => void }) {
  const [f, setF] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const { run, busy } = useAction();
  const age = ageOn(f.dob, new Date());
  const save = () => {
    const e = { name: validate.name(f.name), phone: validate.phone(f.phone), dob: validate.pastDate(f.dob, new Date()) };
    setErrors(e);
    if (Object.values(e).some(Boolean)) return;
    run(() => repo.updatePatient(pid, f), { success: 'Profile saved' });
  };
  return (
    <>
      <View style={{ alignItems: 'center', gap: space.s }}>
        <Avatar name={f.name} size={88} />
        <T v="h2">{f.name}</T>
        {age != null ? <Muted>{`${age} years`}</Muted> : null}
      </View>
      <Field label="Full name" icon="person-outline" value={f.name} onChangeText={(t) => setF({ ...f, name: t })} error={errors.name} />
      <DateField label="Date of birth" value={f.dob} onChange={(d) => setF({ ...f, dob: d })} max={new Date()} optional />
      <Field label="Phone" icon="call-outline" value={f.phone} onChangeText={(t) => setF({ ...f, phone: t })} error={errors.phone} keyboardType="phone-pad" />
      <Button title="Save" onPress={save} loading={busy} />
      <MenuGroup>
        <ListRow icon="folder-open-outline" title="Medical history and records" subtitle="Conditions, allergies, notes" onPress={onRecords} />
      </MenuGroup>
    </>
  );
}

// ---------- caregivers ----------

export function CaregiversScreen({ navigation }: MainProps<'Caregivers'>) {
  const { c } = useTheme();
  const s = useSession();
  const isOwner = useIsOwner();
  const toast = useToast();
  const { run, busy } = useAction();
  const [invite, setInvite] = useState<Invite | null>(null);
  const [removing, setRemoving] = useState<Caregiver | null>(null);
  const [leaving, setLeaving] = useState(false);
  const uid = s.user?.uid;
  const usedCodes = new Set((valueOf(s.patient)?.caregivers ?? []).map((cg) => cg.code));
  const invites = (valueOf(s.profile)?.invites ?? []).filter((i) => i.patientId === s.patientId && i.expiresAt > s.now && !usedCodes.has(i.code));

  const share = (code: string, name: string) =>
    Share.share({ message: `Join me on Medico to help with ${name}'s medicine reminders. Install Medico, create a caregiver account, choose "Join with an invite code" and enter: ${code}` });

  return (
    <Screen title="Caregivers" onBack={navigation.goBack}>
      <LoadView load={s.patient} onRetry={s.retry}>
        {(p) => (
          <>
            <Muted>{`Everyone here can see ${p.name}'s medicines, dose history and appointments, and edit medicines.`}</Muted>
            <MenuGroup>
              <ListRow icon="star-outline" title={p.owner === uid ? 'You (owner)' : 'Owner'} subtitle="Pairs devices and manages the care team" right={<Pill label="Owner" tone="brand" />} />
              {p.caregivers.map((cg) => (
                <ListRow
                  key={cg.uid}
                  icon="person-outline"
                  title={cg.uid === uid ? `${cg.name} (you)` : cg.name}
                  subtitle={[cg.email, cg.joinedAt ? `joined ${relative(cg.joinedAt, s.now)}` : ''].filter(Boolean).join(' · ')}
                  right={isOwner ? <IconButton icon="person-remove-outline" label={`Remove ${cg.name}`} color={c.error} onPress={() => setRemoving(cg)} /> : <Pill label="Active" tone="good" />}
                />
              ))}
            </MenuGroup>
            {p.caregivers.length === 0 ? <Muted>No caregivers yet.</Muted> : null}

            {isOwner ? (
              <>
                <SectionHeader title="Invite a family member" />
                <Muted>Create a code and send it. They sign up as a caregiver and choose "Join with an invite code". Each code works once, within 24 hours.</Muted>
                <Button
                  title="Create invite code"
                  icon="key-outline"
                  loading={busy}
                  onPress={() => uid && run(() => repo.createInvite(uid, p.id), { onDone: setInvite })}
                />
                {invites.map((i) => (
                  <Card key={i.code}>
                    <Row>
                      <View style={{ flex: 1 }}>
                        <T v="h2" style={{ letterSpacing: 3, fontFamily: 'monospace' }}>{`${i.code.slice(0, 4)} ${i.code.slice(4)}`}</T>
                        <Muted>{`Expires ${relative(i.expiresAt, s.now)}`}</Muted>
                      </View>
                      <IconButton icon="share-social-outline" label="Share code" onPress={() => share(i.code, p.name)} />
                      <IconButton icon="close-circle-outline" label="Revoke code" color={c.error} onPress={() => uid && run(() => repo.revokeInvite(uid, i.code), { success: 'Code revoked' })} />
                    </Row>
                  </Card>
                ))}
              </>
            ) : (
              <Button title={`Stop caring for ${p.name}`} variant="ghost" onPress={() => setLeaving(true)} />
            )}

            <BottomSheet visible={!!invite} onClose={() => setInvite(null)} title="Invite code">
              {invite ? (
                <>
                  <Card tone="rose">
                    <T v="display" color={c.primary} style={{ textAlign: 'center', letterSpacing: 6, fontFamily: 'monospace' }}>{`${invite.code.slice(0, 4)} ${invite.code.slice(4)}`}</T>
                  </Card>
                  <Muted>Valid for 24 hours and works once: the first person to enter it joins. Send it only to the family member you mean.</Muted>
                  <Button title="Share" icon="share-social-outline" onPress={() => share(invite.code, p.name)} />
                  <Button title="Copy code" variant="secondary" icon="copy-outline" onPress={() => Clipboard.setStringAsync(invite.code).then(() => toast('Code copied'))} />
                </>
              ) : null}
            </BottomSheet>
            <ConfirmDialog
              visible={!!removing}
              title={`Remove ${removing?.name}?`}
              body="They'll lose access to this profile's data immediately. You can invite them again later."
              confirm="Remove"
              destructive
              onCancel={() => setRemoving(null)}
              onConfirm={() => {
                const r = removing;
                setRemoving(null);
                if (r && uid) run(() => repo.removeCaregiver(uid, p.id, r), { success: `${r.name} removed; their invite code is revoked` });
              }}
            />
            <ConfirmDialog
              visible={leaving}
              title={`Stop caring for ${p.name}?`}
              body="You'll lose access to their medicines and history. The owner can invite you again."
              confirm="Stop caring"
              destructive
              onCancel={() => setLeaving(false)}
              onConfirm={() => {
                setLeaving(false);
                if (uid) run(() => repo.leavePatient(uid, p.id, true), { success: 'You left the care team' });
              }}
            />
          </>
        )}
      </LoadView>
    </Screen>
  );
}

// ---------- emergency contacts ----------

export function ContactsScreen({ navigation }: MainProps<'Contacts'>) {
  const { c } = useTheme();
  const s = useSession();
  const { run, busy } = useAction();
  const [editing, setEditing] = useState<EmergencyContact | null>(null);
  const [deleting, setDeleting] = useState<EmergencyContact | null>(null);
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const pid = s.patientId;

  const save = () => {
    if (!editing || !pid) return;
    const e = { name: validate.name(editing.name), phone: validate.requiredPhone(editing.phone) };
    setErrors(e);
    if (Object.values(e).some(Boolean)) return;
    const contact = editing;
    run(() => repo.saveContact(pid, contact), { success: 'Contact saved', onDone: () => setEditing(null) });
  };

  return (
    <Screen title="Emergency contacts" onBack={navigation.goBack} footer={<Button title="Add contact" icon="add" onPress={() => { setErrors({}); setEditing({ id: '', name: '', relation: '', phone: '' }); }} />}>
      <LoadView load={s.patient} onRetry={s.retry}>
        {(p) =>
          p.contacts.length === 0 ? (
            <EmptyState icon="medical-outline" title="No emergency contacts" body="Add a doctor, neighbour or relative who can help quickly. The first one appears on Home with a call button." />
          ) : (
            <MenuGroup>
              {p.contacts.map((ct) => (
                <ListRow
                  key={ct.id}
                  icon="person-outline"
                  title={ct.name}
                  subtitle={[ct.relation, ct.phone].filter(Boolean).join(' · ')}
                  onPress={() => { setErrors({}); setEditing(ct); }}
                  right={
                    <Row gap={0}>
                      <IconButton icon="call-outline" label={`Call ${ct.name}`} color={c.success} onPress={() => Linking.openURL(`tel:${ct.phone}`)} />
                      <IconButton icon="trash-outline" label={`Delete ${ct.name}`} color={c.error} onPress={() => setDeleting(ct)} />
                    </Row>
                  }
                />
              ))}
            </MenuGroup>
          )
        }
      </LoadView>
      <InfoNote icon="call-outline" text="Medico doesn't call anyone automatically. In an emergency, call 112." />
      <BottomSheet visible={!!editing} onClose={() => setEditing(null)} title={editing?.id ? 'Edit contact' : 'Add contact'}>
        {editing ? (
          <>
            <Field label="Name" icon="person-outline" value={editing.name} onChangeText={(t) => setEditing({ ...editing, name: t })} error={errors.name} />
            <Field label="Relation (optional)" icon="heart-outline" value={editing.relation} onChangeText={(t) => setEditing({ ...editing, relation: t })} placeholder="e.g. Son, Doctor" />
            <Field label="Phone" icon="call-outline" value={editing.phone} onChangeText={(t) => setEditing({ ...editing, phone: t })} error={errors.phone} keyboardType="phone-pad" />
            <Button title="Save" onPress={save} loading={busy} />
          </>
        ) : null}
      </BottomSheet>
      <ConfirmDialog
        visible={!!deleting}
        title={`Delete ${deleting?.name}?`}
        body="They'll be removed for the whole care team."
        confirm="Delete"
        destructive
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          const d = deleting;
          setDeleting(null);
          if (d && pid) run(() => repo.deleteContact(pid, d.id), { success: 'Contact deleted' });
        }}
      />
    </Screen>
  );
}

// ---------- devices ----------

export function DevicesScreen({ navigation }: MainProps<'Devices'>) {
  const { c } = useTheme();
  const s = useSession();
  const isOwner = useIsOwner();
  const { run, busy } = useAction();
  const [deviceId, setDeviceId] = useState('');
  const [name, setName] = useState('Medicine box');
  const [error, setError] = useState<string | null>(null);
  const [unpairing, setUnpairing] = useState<PairedDevice | null>(null);
  const status = valueOf(s.device);

  return (
    <Screen title="Medicine box" onBack={navigation.goBack} onRefresh={s.retry} refreshing={false}>
      <LoadView load={s.patient} onRetry={s.retry}>
        {(p) => (
          <>
            <DeviceCard hasDevice={p.devices.length > 0} status={status} now={s.now} />
            {p.devices.length > 0 ? (
              <>
                <SectionHeader title="Paired boxes" />
                <MenuGroup>
                  {p.devices.map((d) => (
                    <ListRow
                      key={d.id}
                      icon="hardware-chip-outline"
                      title={d.name}
                      subtitle={`ID ${d.id.slice(0, 8)}… · paired ${d.pairedAt ? relative(d.pairedAt, s.now) : ''}`}
                      right={isOwner ? <Button title="Unpair" variant="ghost" onPress={() => setUnpairing(d)} /> : undefined}
                    />
                  ))}
                </MenuGroup>
                <SectionHeader title="Status reported by the box" />
                {status?.lastSync ? (
                  <MenuGroup>
                    <ListRow icon="time-outline" title="Last communication" subtitle={`${new Date(status.lastSync).toLocaleString()} (${relative(status.lastSync, s.now)})`} />
                    {status.rssi != null ? <ListRow icon="wifi-outline" title="Wi-Fi signal" subtitle={`${status.rssi} dBm · ${signalWord(status.rssi)}`} /> : null}
                    {status.clockOk != null ? (
                      <ListRow icon="alarm-outline" color={status.clockOk ? c.success : c.error} title="Clock (DS3231)" subtitle={status.clockOk ? 'Set and running' : 'Waiting for internet to set the time; reminders paused'} />
                    ) : null}
                    {status.pending != null ? <ListRow icon="cloud-upload-outline" title="Records waiting to upload" subtitle={String(status.pending)} /> : null}
                    {status.uptimeSec != null ? <ListRow icon="timer-outline" title="Running since restart" subtitle={`${Math.floor(status.uptimeSec / 3600)} h ${Math.floor((status.uptimeSec % 3600) / 60)} min`} /> : null}
                    {status.firmware ? <ListRow icon="code-slash-outline" title="Firmware" subtitle={`Version ${status.firmware}`} /> : null}
                  </MenuGroup>
                ) : (
                  <InfoNote tone="warn" text="The box hasn't reported yet. Make sure it's powered, on 2.4 GHz Wi-Fi, and flashed with firmware 1.1 or later." />
                )}
                <SectionHeader title="What the box has" />
                <MenuGroup>
                  <ListRow icon="alarm-outline" title="Real-time clock" subtitle="Keeps time through power cuts" />
                  <ListRow icon="radio-button-on-outline" title="Push button" subtitle="Confirms a reminder was answered" />
                  <ListRow icon="bulb-outline" title="3 lights and a buzzer" subtitle="Morning, afternoon and night boxes" />
                </MenuGroup>
                <Muted>It has no health or room sensors.</Muted>
              </>
            ) : null}

            {isOwner ? (
              <>
                <SectionHeader title={p.devices.length ? 'Pair another box' : 'Pair your box'} />
                <Card tone="rose">
                  {[
                    'Power the box and open the Serial Monitor in Arduino IDE (115200 baud).',
                    'Copy the line "Device ID: …".',
                    'Paste it below. The box picks up the pairing within a minute.',
                  ].map((t, i) => (
                    <Row key={t} style={{ alignItems: 'flex-start', marginTop: i ? space.s : 0 }} gap={space.s}>
                      <T v="label" color={c.primary}>{`${i + 1}.`}</T>
                      <T v="small" style={{ flex: 1 }}>{t}</T>
                    </Row>
                  ))}
                </Card>
                <Field label="Device ID" icon="barcode-outline" value={deviceId} onChangeText={(t) => { setDeviceId(t.trim()); setError(null); }} autoCapitalize="none" error={error} />
                <Field label="Name" icon="pricetag-outline" value={name} onChangeText={setName} helper="e.g. Bedroom box" />
                <Button
                  title="Pair box"
                  icon="link-outline"
                  loading={busy}
                  onPress={() => run(() => repo.pairDevice(p.id, deviceId, name), { success: 'Box paired', onError: setError, onDone: () => setDeviceId('') })}
                />
              </>
            ) : p.devices.length === 0 ? (
              <Muted>Only the profile's owner can pair a box.</Muted>
            ) : null}

            <ConfirmDialog
              visible={!!unpairing}
              title={`Unpair ${unpairing?.name}?`}
              body="The box stops reminding for this person and clears its saved schedule next time it connects. Dose history is kept."
              confirm="Unpair"
              destructive
              onCancel={() => setUnpairing(null)}
              onConfirm={() => {
                const d = unpairing;
                setUnpairing(null);
                if (d) run(() => repo.unpairDevice(p.id, d.id), { success: 'Box unpaired' });
              }}
            />
          </>
        )}
      </LoadView>
    </Screen>
  );
}
