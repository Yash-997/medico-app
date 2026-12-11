import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Button, Card, Field, IconBadge, InfoNote, Muted, Row, Screen, T, TextLink, useToast } from '../../components/ui';
import { DateField } from '../../components/domain';
import { useTheme } from '../../theme/ThemeProvider';
import { radius, space } from '../../theme/tokens';
import { useSession } from '../../store/session';
import { valueOf } from '../../lib/types';
import * as repo from '../../lib/repo';
import { validate } from '../../lib/logic';
import { useAction } from '../../lib/useAction';
import { auth } from '../../lib/firebase';
import type { OnboardingParams } from '../../navigation/types';

type Nav = NativeStackNavigationProp<OnboardingParams>;

function Steps({ at, of }: { at: number; of: number }) {
  const { c } = useTheme();
  return (
    <Row gap={6} style={{ marginBottom: space.s }}>
      {Array.from({ length: of }).map((_, i) => (
        <View key={i} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: i <= at ? c.primary : c.rose }} />
      ))}
    </Row>
  );
}

function LogoutLink() {
  const signOut = useSession((s) => s.signOut);
  return <TextLink title="Log out" onPress={signOut} />;
}

/** For accounts that exist in Firebase Auth but have no database profile yet. */
export function AccountTypeScreen() {
  const { c } = useTheme();
  const { run, busy } = useAction();
  const user = useSession((s) => s.user);
  const profile = valueOf(useSession((s) => s.profile));
  const [role, setRole] = useState<'patient' | 'caregiver' | null>(null);
  const [name, setName] = useState(user?.displayName ?? profile?.name ?? '');
  const [nameError, setNameError] = useState<string | null>(null);

  const go = () => {
    const err = validate.name(name);
    setNameError(err);
    if (err || !role || !user) return;
    run(async () => {
      if (profile) {
        // Profile exists from an earlier version but has no account type
        await repo.updateMyProfile(user.uid, { name, phone: profile.phone, dob: profile.dob });
        await repo.setRole(user.uid, role);
        if (role === 'patient' && Object.keys(profile.patients).length === 0) await repo.createPatient(user.uid, { name, dob: '', phone: profile.phone });
      } else {
        await repo.initProfile(user.uid, { name, email: user.email ?? '', phone: '', role });
      }
    });
  };

  return (
    <Screen right={<LogoutLink />}>
      <Steps at={0} of={2} />
      <T v="h1">Finish setting up</T>
      <Muted>{`Signed in as ${user?.email}. Your profile isn't set up yet, so let's do that now.`}</Muted>
      <Field label="Your full name" icon="person-outline" value={name} onChangeText={setName} error={nameError} />
      <T v="label" color={c.textMuted}>I am</T>
      {([['patient', 'The patient', 'I take the medicine', 'person-outline'], ['caregiver', 'A caregiver', 'I help someone else with their medicine', 'people-outline']] as const).map(([v, t, s, icon]) => (
        <Pressable key={v} onPress={() => setRole(v)} accessibilityRole="radio" accessibilityState={{ selected: role === v }}>
          <View style={{ borderRadius: radius.l, borderWidth: 2, borderColor: role === v ? c.primary : c.border, backgroundColor: role === v ? c.rose : c.surface, padding: space.l }}>
            <Row>
              <IconBadge icon={icon} />
              <View style={{ flex: 1 }}>
                <T v="h3">{t}</T>
                <Muted>{s}</Muted>
              </View>
              <Ionicons name={role === v ? 'radio-button-on' : 'radio-button-off'} size={24} color={c.primary} />
            </Row>
          </View>
        </Pressable>
      ))}
      <Button title="Continue" onPress={go} loading={busy} disabled={!role} />
    </Screen>
  );
}

/** Patient onboarding: their own profile already exists; add birth date and an emergency contact. */
export function PatientSetupScreen() {
  const toast = useToast();
  const { run, busy } = useAction();
  const user = useSession((s) => s.user);
  const profile = valueOf(useSession((s) => s.profile));
  const pid = Object.entries(profile?.patients ?? {}).find(([, r]) => r === 'owner')?.[0];
  const [dob, setDob] = useState('');
  const [cName, setCName] = useState('');
  const [cRelation, setCRelation] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [errors, setErrors] = useState<Record<string, string | null>>({});

  const finish = () => {
    if (!user) return;
    const addContact = !!(cName.trim() || cPhone.trim());
    const e = {
      dob: validate.pastDate(dob, new Date()),
      cName: addContact ? validate.name(cName) : null,
      cPhone: addContact ? validate.requiredPhone(cPhone) : null,
    };
    setErrors(e);
    if (Object.values(e).some(Boolean)) return;
    run(async () => {
      let id = pid;
      if (!id) id = await repo.createPatient(user.uid, { name: profile?.name || user.displayName || 'Me', dob, phone: profile?.phone ?? '' });
      else if (dob) await repo.updatePatient(id, { dob });
      if (addContact) await repo.saveContact(id, { id: '', name: cName, relation: cRelation, phone: cPhone });
      await repo.completeProfile(user.uid);
      toast('Welcome to Medico');
    });
  };

  return (
    <Screen right={<LogoutLink />}>
      <Steps at={1} of={2} />
      <Animated.View entering={FadeInDown} style={{ gap: space.s }}>
        <T v="h1">About you</T>
        <Muted>Both are optional and can be changed later in Account.</Muted>
      </Animated.View>
      <DateField label="Date of birth" value={dob} onChange={setDob} max={new Date()} optional />
      {errors.dob ? <T v="small" color="#C94F60">{errors.dob}</T> : null}
      <T v="h3" style={{ marginTop: space.s }}>Emergency contact</T>
      <Muted>Someone who can help quickly. Shown on your Home screen with a call button.</Muted>
      <Field label="Name" icon="person-outline" value={cName} onChangeText={setCName} error={errors.cName} />
      <Field label="Relation" icon="heart-outline" value={cRelation} onChangeText={setCRelation} placeholder="e.g. Daughter" />
      <Field label="Phone" icon="call-outline" value={cPhone} onChangeText={setCPhone} error={errors.cPhone} keyboardType="phone-pad" />
      <Button title="Finish" onPress={finish} loading={busy} />
    </Screen>
  );
}

/** Caregiver onboarding: join with an invite code, or create a profile for the person they look after. */
export function CaregiverChoiceScreen() {
  const navigation = useNavigation<Nav>();
  return (
    <Screen right={<LogoutLink />}>
      <Steps at={1} of={2} />
      <T v="h1">Who do you look after?</T>
      <Muted>Medico keeps one profile for each person who takes medicine.</Muted>
      <ChoiceCards onCreate={() => navigation.navigate('CreatePatient', { finishOnboarding: true })} onJoin={() => navigation.navigate('JoinPatient', { finishOnboarding: true })} />
    </Screen>
  );
}

function ChoiceCards({ onCreate, onJoin }: { onCreate: () => void; onJoin: () => void }) {
  const { c } = useTheme();
  return (
    <>
      <Card onPress={onCreate} index={0}>
        <Row>
          <IconBadge icon="person-add-outline" />
          <View style={{ flex: 1 }}>
            <T v="h3">Create their profile</T>
            <Muted>You'll be the owner: you can pair the medicine box and invite family.</Muted>
          </View>
          <Ionicons name="chevron-forward" size={20} color={c.textMuted} />
        </Row>
      </Card>
      <Card onPress={onJoin} index={1}>
        <Row>
          <IconBadge icon="key-outline" color={c.primaryLight} />
          <View style={{ flex: 1 }}>
            <T v="h3">Join with an invite code</T>
            <Muted>Someone already set up Medico and sent you a code.</Muted>
          </View>
          <Ionicons name="chevron-forward" size={20} color={c.textMuted} />
        </Row>
      </Card>
    </>
  );
}

/** From Account: add another person. */
export function AddPersonScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<any>>();
  return (
    <Screen title="Add a person" onBack={navigation.goBack}>
      <ChoiceCards onCreate={() => navigation.navigate('CreatePatient')} onJoin={() => navigation.navigate('JoinPatient')} />
    </Screen>
  );
}

type SharedRoute = RouteProp<{ R: { finishOnboarding?: boolean } | undefined }, 'R'>;

export function CreatePatientScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<any>>();
  const route = useRoute<SharedRoute>();
  const finishing = !!route.params?.finishOnboarding;
  const user = useSession((s) => s.user);
  const select = useSession((s) => s.selectPatient);
  const { run, busy } = useAction();
  const [name, setName] = useState('');
  const [dob, setDob] = useState('');
  const [phone, setPhone] = useState('');
  const [errors, setErrors] = useState<Record<string, string | null>>({});

  const save = () => {
    const e = { name: validate.name(name), dob: validate.pastDate(dob, new Date()), phone: validate.phone(phone) };
    setErrors(e);
    if (Object.values(e).some(Boolean) || !user) return;
    run(
      async () => {
        const pid = await repo.createPatient(user.uid, { name, dob, phone });
        select(pid);
        if (finishing) await repo.completeProfile(user.uid);
      },
      { success: `${name.trim()}'s profile is ready`, onDone: () => !finishing && navigation.navigate('Tabs', { screen: 'Home' }) },
    );
  };

  return (
    <Screen title="New profile" onBack={navigation.goBack}>
      <Muted>Details of the person who takes the medicine.</Muted>
      <Field label="Full name" icon="person-outline" value={name} onChangeText={setName} error={errors.name} />
      <DateField label="Date of birth (optional)" value={dob} onChange={setDob} max={new Date()} optional />
      {errors.dob ? <T v="small" color="#C94F60">{errors.dob}</T> : null}
      <Field label="Phone (optional)" icon="call-outline" value={phone} onChangeText={setPhone} error={errors.phone} keyboardType="phone-pad" />
      <InfoNote text="You'll be this profile's owner. Next, pair the medicine box from Account > Medicine box and invite family from Account > Caregivers." />
      <Button title="Create profile" onPress={save} loading={busy} />
    </Screen>
  );
}

export function JoinPatientScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<any>>();
  const route = useRoute<SharedRoute>();
  const finishing = !!route.params?.finishOnboarding;
  const user = useSession((s) => s.user);
  const profile = valueOf(useSession((s) => s.profile));
  const select = useSession((s) => s.selectPatient);
  const { run, busy } = useAction();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);

  const join = () => {
    const e = validate.inviteCode(code);
    setError(e);
    if (e || !user) return;
    const myName = profile?.name || user.displayName || auth.currentUser?.email || 'Caregiver';
    run(
      async () => {
        const pid = await repo.joinWithCode(user.uid, code, myName);
        select(pid);
        if (finishing) await repo.completeProfile(user.uid);
      },
      { success: 'You are now linked', onError: setError, onDone: () => !finishing && navigation.navigate('Tabs', { screen: 'Home' }) },
    );
  };

  return (
    <Screen title="Join with a code" onBack={navigation.goBack}>
      <Muted>Ask the profile's owner to open Account › Caregivers › Create invite code in their Medico app. Codes work for 24 hours.</Muted>
      <Field
        label="Invite code"
        icon="key-outline"
        value={code}
        onChangeText={(t) => setCode(t.toUpperCase().slice(0, 12))}
        error={error}
        autoCapitalize="characters"
        placeholder="e.g. K7P2 QM4X"
        style={{ fontSize: 22, letterSpacing: 3, fontWeight: '700' }}
      />
      <Button title="Join" onPress={join} loading={busy} />
      <InfoNote icon="shield-checkmark-outline" text="Joining lets you see this person's medicines, dose history and appointments. The owner can remove you at any time." />
    </Screen>
  );
}
