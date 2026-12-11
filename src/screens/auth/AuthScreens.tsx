import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { Logo, LogoMark } from '../../brand/Logo';
import { Button, Card, ErrorState, Field, InfoNote, Muted, Row, Screen, T, TextLink } from '../../components/ui';
import { useTheme } from '../../theme/ThemeProvider';
import { radius, space } from '../../theme/tokens';
import * as repo from '../../lib/repo';
import { userMessage } from '../../lib/errors';
import { useSession } from '../../store/session';
import type { AuthProps } from '../../navigation/types';
import type { AccountType } from '../../lib/types';

const email = z.string().trim().min(1, 'Enter your email').email('Enter a valid email address');
const password = z
  .string()
  .min(8, 'Use at least 8 characters')
  .refine((s) => /[0-9]/.test(s) && /[A-Za-z]/.test(s), 'Use both letters and numbers');
const phone = z.string().trim().refine((s) => !s || /^\+?[0-9 ()-]{6,20}$/.test(s), 'Enter a valid phone number');

// ---------- welcome ----------

function Backdrop() {
  const { c } = useTheme();
  return (
    <Svg width="100%" height={300} viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" style={{ position: 'absolute', top: 0 }}>
      <Circle cx="340" cy="40" r="140" fill={c.rose} />
      <Circle cx="40" cy="250" r="70" fill={c.rose} opacity={0.6} />
      <Path d="M0 170h90l14-34 22 70 18-52 12 18h244" stroke={c.roseStrong} strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function WelcomeScreen({ navigation }: AuthProps<'Welcome'>) {
  const { c, isDark } = useTheme();
  const points: [keyof typeof Ionicons.glyphMap, string][] = [
    ['alarm-outline', 'A bedside box rings and lights up at every dose'],
    ['hand-left-outline', 'One button press records the dose as taken'],
    ['people-outline', 'Family follows along from anywhere'],
  ];
  return (
    <Screen>
      <Backdrop />
      <View style={{ height: 70 }} />
      <Animated.View entering={FadeInDown.duration(500)} style={{ alignItems: 'center', gap: space.m }}>
        <LogoMark size={110} animated />
        <T v="display" color={isDark ? c.primaryLight : c.primaryDeep}>Medico</T>
        <T v="body" color={c.textMuted} style={{ textAlign: 'center' }}>Medicine reminders and adherence for the people you love.</T>
      </Animated.View>
      <View style={{ height: space.l }} />
      {points.map(([icon, text], i) => (
        <Animated.View key={text} entering={FadeInUp.delay(300 + i * 120)}>
          <Card tone="rose" style={{ padding: space.m }}>
            <Row>
              <Ionicons name={icon} size={22} color={c.primary} />
              <T style={{ flex: 1 }}>{text}</T>
            </Row>
          </Card>
        </Animated.View>
      ))}
      <View style={{ height: space.l }} />
      <Button title="Create an account" onPress={() => navigation.navigate('Register')} />
      <Button title="I already have an account" variant="secondary" onPress={() => navigation.navigate('Login')} />
    </Screen>
  );
}

// ---------- login ----------

const loginSchema = z.object({ email, password: z.string().min(1, 'Enter your password') });

export function LoginScreen({ navigation }: AuthProps<'Login'>) {
  const { control, handleSubmit, getValues, formState } = useForm<z.infer<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });
  const [error, setError] = useState<string | null>(null);

  const submit = handleSubmit(async (v) => {
    setError(null);
    try {
      await repo.signIn(v.email, v.password); // the session store moves the app on
    } catch (e) {
      setError(userMessage(e));
    }
  });

  return (
    <Screen onBack={navigation.goBack}>
      <Animated.View entering={FadeInDown} style={{ gap: space.m }}>
        <Logo size={46} />
        <T v="h1">Welcome back</T>
        <Muted>Sign in to manage medicines and see how doses are going. You'll stay signed in on this phone.</Muted>
      </Animated.View>
      <Controller control={control} name="email" render={({ field, fieldState }) => (
        <Field label="Email" icon="mail-outline" value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} error={fieldState.error?.message} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
      )} />
      <Controller control={control} name="password" render={({ field, fieldState }) => (
        <Field label="Password" icon="lock-closed-outline" secure value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} error={fieldState.error?.message} autoComplete="password" onSubmitEditing={() => submit()} />
      )} />
      <View style={{ alignItems: 'flex-end' }}>
        <TextLink title="Forgot password?" onPress={() => navigation.navigate('ForgotPassword', { email: getValues('email') })} />
      </View>
      {error ? <InfoNote text={error} icon="alert-circle" tone="bad" /> : null}
      <Button title="Sign in" onPress={submit} loading={formState.isSubmitting} />
      <Row style={{ justifyContent: 'center' }} gap={space.xs}>
        <Muted>New to Medico?</Muted>
        <TextLink title="Create an account" onPress={() => navigation.replace('Register')} />
      </Row>
    </Screen>
  );
}

// ---------- register ----------

const registerSchema = z
  .object({
    name: z.string().trim().min(1, 'Enter your full name').max(80, 'Keep it under 80 characters'),
    email,
    phone,
    password,
    confirm: z.string(),
    role: z.enum(['patient', 'caregiver'], { message: 'Choose an account type' }),
    terms: z.boolean().refine((v) => v, 'Please accept the terms to continue'),
  })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: "Passwords don't match" });

export function RegisterScreen({ navigation }: AuthProps<'Register'>) {
  const { c } = useTheme();
  const { control, handleSubmit, formState } = useForm<z.infer<typeof registerSchema>>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', phone: '', password: '', confirm: '', role: undefined as unknown as AccountType, terms: false },
  });
  const [error, setError] = useState<string | null>(null);
  const [showTerms, setShowTerms] = useState(false);

  const submit = handleSubmit(async (v) => {
    setError(null);
    try {
      await repo.register({ name: v.name, email: v.email, phone: v.phone, password: v.password, role: v.role });
    } catch (e) {
      setError(userMessage(e));
    }
  });

  return (
    <Screen title="Create account" onBack={navigation.goBack}>
      <Muted>Your own details. If you look after someone, you'll add them next.</Muted>
      <Controller control={control} name="role" render={({ field, fieldState }) => (
        <View style={{ gap: space.s }}>
          <T v="label" color={c.textMuted}>I am</T>
          <Row gap={space.s}>
            {([['patient', 'The patient', 'person-outline'], ['caregiver', 'A caregiver', 'people-outline']] as const).map(([v, label, icon]) => (
              <Pressable key={v} onPress={() => field.onChange(v)} style={{ flex: 1 }} accessibilityRole="radio" accessibilityState={{ selected: field.value === v }}>
                <View style={{ borderRadius: radius.m, borderWidth: 2, borderColor: field.value === v ? c.primary : c.border, backgroundColor: field.value === v ? c.rose : c.surface, padding: space.m, gap: 4 }}>
                  <Ionicons name={icon} size={24} color={c.primary} />
                  <T v="h3">{label}</T>
                  <Muted>{v === 'patient' ? 'I take the medicine' : 'I help someone else'}</Muted>
                </View>
              </Pressable>
            ))}
          </Row>
          {fieldState.error ? <T v="small" color={c.error}>{fieldState.error.message}</T> : null}
        </View>
      )} />
      <Controller control={control} name="name" render={({ field, fieldState }) => (
        <Field label="Full name" icon="person-outline" value={field.value} onChangeText={field.onChange} error={fieldState.error?.message} autoComplete="name" />
      )} />
      <Controller control={control} name="email" render={({ field, fieldState }) => (
        <Field label="Email" icon="mail-outline" value={field.value} onChangeText={field.onChange} error={fieldState.error?.message} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
      )} />
      <Controller control={control} name="phone" render={({ field, fieldState }) => (
        <Field label="Phone (optional)" icon="call-outline" value={field.value} onChangeText={field.onChange} error={fieldState.error?.message} keyboardType="phone-pad" autoComplete="tel" />
      )} />
      <Controller control={control} name="password" render={({ field, fieldState }) => (
        <Field label="Password" icon="lock-closed-outline" secure value={field.value} onChangeText={field.onChange} error={fieldState.error?.message} helper="At least 8 characters, with letters and numbers" autoComplete="new-password" />
      )} />
      <Controller control={control} name="confirm" render={({ field, fieldState }) => (
        <Field label="Confirm password" icon="lock-closed-outline" secure value={field.value} onChangeText={field.onChange} error={fieldState.error?.message} />
      )} />
      <Controller control={control} name="terms" render={({ field, fieldState }) => (
        <View style={{ gap: 4 }}>
          <Pressable onPress={() => field.onChange(!field.value)} accessibilityRole="checkbox" accessibilityState={{ checked: field.value }}>
            <Row gap={space.s}>
              <Ionicons name={field.value ? 'checkbox' : 'square-outline'} size={26} color={c.primary} />
              <T v="small" style={{ flex: 1 }}>I agree to the terms of use and understand Medico reminds and records but does not give medical advice.</T>
            </Row>
          </Pressable>
          <TextLink title={showTerms ? 'Hide terms' : 'Read the terms'} onPress={() => setShowTerms(!showTerms)} />
          {showTerms ? <InfoNote text={TERMS} /> : null}
          {fieldState.error ? <T v="small" color={c.error}>{fieldState.error.message}</T> : null}
        </View>
      )} />
      {error ? <InfoNote text={error} icon="alert-circle" tone="bad" /> : null}
      <Button title="Create account" onPress={submit} loading={formState.isSubmitting} />
      <Row style={{ justifyContent: 'center' }} gap={space.xs}>
        <Muted>Already registered?</Muted>
        <TextLink title="Sign in" onPress={() => navigation.replace('Login')} />
      </Row>
    </Screen>
  );
}

const TERMS =
  'Medico is a student project. It reminds people to take medicine and records whether a reminder was answered; it does not check that medicine was swallowed and gives no medical advice. ' +
  'Your data is stored in Firebase and shared only with the people you link. Always follow your doctor’s instructions and call 112 in an emergency.';

// ---------- forgot password ----------

export function ForgotPasswordScreen({ navigation, route }: AuthProps<'ForgotPassword'>) {
  const { control, handleSubmit, formState, getValues } = useForm<{ email: string }>({
    resolver: zodResolver(z.object({ email })),
    defaultValues: { email: route.params?.email ?? '' },
  });
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = handleSubmit(async (v) => {
    setError(null);
    try {
      await repo.sendReset(v.email);
      setSent(true);
    } catch (e) {
      // Don't reveal whether an account exists
      if (String((e as { code?: string }).code).includes('user-not-found')) setSent(true);
      else setError(userMessage(e));
    }
  });
  return (
    <Screen title="Reset password" onBack={navigation.goBack}>
      {sent ? (
        <Card tone="rose">
          <View style={{ alignItems: 'center', gap: space.s }}>
            <Ionicons name="mail-open-outline" size={48} color="#8F3D5A" />
            <T v="h3">Check your email</T>
            <Muted style={{ textAlign: 'center' }}>{`If an account exists for ${getValues('email')}, we've sent a link to choose a new password. Check spam too.`}</Muted>
            <Button title="Back to sign in" onPress={() => navigation.navigate('Login')} style={{ alignSelf: 'stretch' }} />
          </View>
        </Card>
      ) : (
        <>
          <Muted>Enter your account email and we'll send a link to choose a new password.</Muted>
          <Controller control={control} name="email" render={({ field, fieldState }) => (
            <Field label="Email" icon="mail-outline" value={field.value} onChangeText={field.onChange} error={fieldState.error?.message} keyboardType="email-address" autoCapitalize="none" />
          )} />
          {error ? <InfoNote text={error} icon="alert-circle" tone="bad" /> : null}
          <Button title="Send reset link" onPress={submit} loading={formState.isSubmitting} />
        </>
      )}
    </Screen>
  );
}

/** Shown when the user's own profile can't be read; usually old database rules. */
export function ErrorScreen({ message }: { message: string }) {
  const retry = useSession((s) => s.retry);
  const signOut = useSession((s) => s.signOut);
  return (
    <Screen>
      <View style={{ height: 60 }} />
      <ErrorState message={message} onRetry={retry} />
      <InfoNote text="If this says you don't have access, the Firebase project is still using old database rules. Publish firebase/database.rules.json in the Firebase console, then try again." />
      <Button title="Log out" variant="ghost" onPress={signOut} />
    </Screen>
  );
}

