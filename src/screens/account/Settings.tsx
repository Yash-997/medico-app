import React, { useEffect, useState } from 'react';
import { AppState, Linking, Switch, View } from 'react-native';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import { Button, Card, Field, InfoNote, ListRow, MenuGroup, Muted, Row, Screen, SectionHeader, Segmented, T, useToast } from '../../components/ui';
import { Logo } from '../../brand/Logo';
import { useTheme, ThemeMode } from '../../theme/ThemeProvider';
import { space } from '../../theme/tokens';
import { useSession } from '../../store/session';
import { validate } from '../../lib/logic';
import * as repo from '../../lib/repo';
import { useAction } from '../../lib/useAction';
import { auth } from '../../lib/firebase';
import { notificationsAllowed, setupNotifications } from '../../lib/notify';
import { LogoutDialog } from './Account';
import type { MainProps } from '../../navigation/types';

export function SettingsScreen({ navigation }: MainProps<'Settings'>) {
  const { mode, setMode } = useTheme();
  const [logout, setLogout] = useState(false);
  return (
    <Screen title="Settings" onBack={navigation.goBack}>
      <SectionHeader title="Account" />
      <MenuGroup>
        <ListRow icon="person-outline" title="Edit profile" onPress={() => navigation.navigate('MyProfile')} />
        <ListRow icon="key-outline" title="Change password" onPress={() => navigation.navigate('Security')} />
        <ListRow icon="notifications-outline" title="Notification preferences" onPress={() => navigation.navigate('NotificationSettings')} />
        <ListRow icon="lock-closed-outline" title="Privacy" onPress={() => navigation.navigate('Privacy')} />
      </MenuGroup>
      <SectionHeader title="Appearance" />
      <Card>
        <T style={{ marginBottom: space.s }}>Theme</T>
        <Segmented<ThemeMode>
          options={[{ value: 'system', label: 'System' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]}
          value={mode}
          onChange={setMode}
        />
      </Card>
      <SectionHeader title="Support" />
      <MenuGroup>
        <ListRow icon="help-buoy-outline" title="Help and support" onPress={() => navigation.navigate('Help')} />
        <ListRow icon="information-circle-outline" title="About Medico" onPress={() => navigation.navigate('About')} />
        <ListRow icon="log-out-outline" title="Log out" danger onPress={() => setLogout(true)} />
      </MenuGroup>
      <LogoutDialog visible={logout} onClose={() => setLogout(false)} />
    </Screen>
  );
}

export function SecurityScreen({ navigation }: MainProps<'Security'>) {
  const toast = useToast();
  const { run, busy } = useAction();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const email = auth.currentUser?.email ?? '';

  const change = () => {
    const e = { current: current ? null : 'Enter your current password', next: validate.password(next), confirm: confirm === next ? null : "Passwords don't match" };
    setErrors(e);
    if (Object.values(e).some(Boolean)) return;
    run(() => repo.changePassword(current, next), {
      success: 'Password changed',
      onDone: () => { setCurrent(''); setNext(''); setConfirm(''); },
    });
  };

  return (
    <Screen title="Account security" onBack={navigation.goBack}>
      <MenuGroup>
        <ListRow icon="mail-outline" title="Sign-in email" subtitle={email} />
        <ListRow
          icon={auth.currentUser?.emailVerified ? 'checkmark-circle-outline' : 'alert-circle-outline'}
          title="Email verified"
          subtitle={auth.currentUser?.emailVerified ? 'Yes' : 'No: tap to verify'}
          onPress={auth.currentUser?.emailVerified ? undefined : () => navigation.navigate('VerifyEmail')}
        />
        <ListRow icon="phone-portrait-outline" title="Session" subtitle="You stay signed in on this phone until you log out." />
      </MenuGroup>
      <SectionHeader title="Change password" />
      <Field label="Current password" icon="lock-closed-outline" secure value={current} onChangeText={setCurrent} error={errors.current} />
      <Field label="New password" icon="lock-closed-outline" secure value={next} onChangeText={setNext} error={errors.next} helper="At least 8 characters, with letters and numbers" />
      <Field label="Confirm new password" icon="lock-closed-outline" secure value={confirm} onChangeText={setConfirm} error={errors.confirm} />
      <Button title="Change password" onPress={change} loading={busy} />
      <Button title="Email me a reset link instead" variant="ghost" onPress={() => repo.sendReset(email).then(() => toast(`Reset link sent to ${email}`)).catch(() => toast('Could not send the email', 'bad'))} />
    </Screen>
  );
}

export function NotificationSettingsScreen({ navigation }: MainProps<'NotificationSettings'>) {
  const { c } = useTheme();
  const prefs = useSession((s) => s.alertPrefs);
  const setPrefs = useSession((s) => s.setAlertPrefs);
  const [allowed, setAllowed] = useState<boolean | null>(null);

  useEffect(() => {
    const check = () => notificationsAllowed().then(setAllowed);
    check();
    const sub = AppState.addEventListener('change', (st) => st === 'active' && check());
    return () => sub.remove();
  }, []);

  const toggle = (key: keyof typeof prefs, label: string, sub: string, icon: React.ComponentProps<typeof Ionicons>['name']) => (
    <ListRow
      icon={icon}
      title={label}
      subtitle={sub}
      right={<Switch value={prefs[key]} onValueChange={(v) => setPrefs({ ...prefs, [key]: v })} trackColor={{ true: c.primaryLight, false: c.border }} thumbColor={prefs[key] ? c.primary : '#f4f3f4'} />}
    />
  );

  return (
    <Screen title="Notifications" onBack={navigation.goBack}>
      <SectionHeader title="What to alert about" />
      <MenuGroup>
        {toggle('missedDoses', 'Missed doses', 'When a reminder is not answered', 'medkit-outline')}
        {toggle('device', 'Medicine box problems', 'Offline for 2 hours, or clock not set', 'cloud-offline-outline')}
        {toggle('appointments', 'Appointment reminders', 'One hour before each appointment', 'calendar-outline')}
      </MenuGroup>
      <SectionHeader title="Phone notifications" />
      {allowed === false ? (
        <Card tone="rose">
          <T>Notifications are blocked for Medico.</T>
          <Row style={{ marginTop: space.m }} gap={space.s}>
            <Button title="Allow" onPress={() => setupNotifications().then(setAllowed)} style={{ flex: 1 }} />
            <Button title="Open settings" variant="ghost" onPress={() => Linking.openSettings()} style={{ flex: 1 }} />
          </Row>
        </Card>
      ) : (
        <InfoNote icon="checkmark-circle-outline" text="Notifications are allowed on this phone." />
      )}
      <InfoNote
        text="Appointment reminders are scheduled on this phone and arrive even when the app is closed. Missed-dose and box alerts are shown while Medico is open or running in the background. Instant push when the app is fully closed needs Firebase Cloud Messaging with a Cloud Function (Blaze plan), which isn't set up. These settings apply to this phone only."
      />
    </Screen>
  );
}

export function PrivacyScreen({ navigation }: MainProps<'Privacy'>) {
  const sections: [string, string][] = [
    ['What Medico stores', 'Your name, email and phone; the patient profile, medical notes and emergency contacts; medicines, reminder times and appointments; dose records (taken or missed, with times) sent by the box; and the box status: last contact, Wi-Fi strength and firmware version.'],
    ['Who can see it', "Only the profile's owner and the caregivers they invite. A paired box can read the medicine schedule and add dose records, nothing else. This is enforced by Firebase security rules on the server, not only by the app."],
    ['Where it is kept', 'In this project’s Firebase Realtime Database (Singapore region). Connections are encrypted. Your sign-in is kept on this phone until you log out.'],
    ['Your choices', 'Caregivers can leave a care team at any time. Owners can remove caregivers, revoke invite codes and unpair the box. To delete all data, the project administrator can remove it in the Firebase console.'],
  ];
  return (
    <Screen title="Privacy" onBack={navigation.goBack}>
      {sections.map(([h, b], i) => (
        <Card key={h} index={i}>
          <T v="h3">{h}</T>
          <T v="small" style={{ marginTop: 4 }}>{b}</T>
        </Card>
      ))}
      <InfoNote text="Medico is a student project and is not certified as a medical device." />
      <Button title="Caregivers and access" variant="secondary" onPress={() => navigation.navigate('Caregivers')} />
    </Screen>
  );
}

export function HelpScreen({ navigation }: MainProps<'Help'>) {
  const { c } = useTheme();
  const [open, setOpen] = useState<number | null>(0);
  const faqs: [string, string][] = [
    ['The box didn’t ring', 'Check that the box is paired (Account › Medicine box), the reminder is switched on, and the box clock is set. After a power cut without internet, the box keeps time with its own battery.'],
    ['A dose shows "Not reported"', 'The reminder time has passed but the box hasn’t sent the result yet, usually because it’s offline. It uploads saved records when it reconnects.'],
    ['How do I add a family member?', 'If you own the profile: Account › Caregivers › Create invite code, then share it. They create a caregiver account and enter the code.'],
    ['I changed a time but the box uses the old one', 'The box downloads the schedule about every 30 seconds while online. Check the box status on Home.'],
    ['Is "Taken" proof the tablet was swallowed?', 'No. It means the button was pressed during the reminder.'],
    ['"You don’t have access to this"', 'Your Firebase project is using old database rules. Publish firebase/database.rules.json in the Firebase console.'],
  ];
  return (
    <Screen title="Help and support" onBack={navigation.goBack}>
      {faqs.map(([q, a], i) => (
        <Card key={q} onPress={() => setOpen(open === i ? null : i)} index={i}>
          <Row>
            <T v="h3" style={{ flex: 1 }}>{q}</T>
            <Ionicons name={open === i ? 'chevron-up' : 'chevron-down'} size={20} color={c.textMuted} />
          </Row>
          {open === i ? <T v="small" style={{ marginTop: space.s }}>{a}</T> : null}
        </Card>
      ))}
      <InfoNote tone="bad" icon="medical-outline" text="For a medical emergency, call 112 or your local emergency number. Medico can’t contact emergency services." />
      <Button title="Call 112" variant="danger" icon="call" onPress={() => Linking.openURL('tel:112')} />
      <Muted>For help with the app, contact your Medico project team.</Muted>
    </Screen>
  );
}

export function AboutScreen({ navigation }: MainProps<'About'>) {
  return (
    <Screen title="About Medico" onBack={navigation.goBack}>
      <View style={{ alignItems: 'center', paddingVertical: space.l }}>
        <Logo size={64} animated tagline={`Version ${Constants.expoConfig?.version ?? ''}`} />
      </View>
      <T>A smart medicine reminder and adherence system for senior citizens. A bedside box rings and lights up at each dose time, the person presses a button to confirm, and the care team follows along in this app.</T>
      <Muted>Built with an ESP32 box, Firebase and React Native.</Muted>
      <InfoNote text="Medico reminds and records. It does not give medical advice. Always follow your doctor’s instructions." />
    </Screen>
  );
}

export function VerifyEmailScreen({ navigation }: MainProps<'VerifyEmail'>) {
  const toast = useToast();
  const [verified, setVerified] = useState(!!auth.currentUser?.emailVerified);
  const [busy, setBusy] = useState(false);
  const email = auth.currentUser?.email ?? '';
  return (
    <Screen title="Verify email" onBack={navigation.goBack}>
      {verified ? (
        <Card tone="rose">
          <View style={{ alignItems: 'center', gap: space.s }}>
            <Ionicons name="checkmark-circle" size={56} color="#31856A" />
            <T v="h3">Email verified</T>
            <Muted>{`${email} is confirmed.`}</Muted>
            <Button title="Done" onPress={navigation.goBack} style={{ alignSelf: 'stretch' }} />
          </View>
        </Card>
      ) : (
        <>
          <T>{`We sent a link to ${email}. Open it, then come back and tap "I've verified".`}</T>
          <Muted>Verifying lets you recover your account if you forget the password.</Muted>
          <Button
            title="I've verified"
            loading={busy}
            onPress={async () => {
              setBusy(true);
              try {
                const ok = await repo.reloadVerified();
                setVerified(ok);
                if (!ok) toast('Not verified yet. Open the link in the email first.', 'info');
              } catch {
                toast('Could not check. Try again.', 'bad');
              }
              setBusy(false);
            }}
          />
          <Button title="Send the email again" variant="ghost" onPress={() => repo.resendVerification().then(() => toast('Sent. Check your inbox and spam.')).catch(() => toast('Too many requests. Try later.', 'bad'))} />
        </>
      )}
    </Screen>
  );
}
