import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { BottomTabBarProps, createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import Animated, { useAnimatedStyle, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSession } from '../store/session';
import { valueOf } from '../lib/types';
import { useTheme } from '../theme/ThemeProvider';
import { shadow, space } from '../theme/tokens';
import { T } from '../components/ui';
import type { AuthStackParams, MainParams, OnboardingParams, TabParams } from './types';
import { AnimatedSplash } from '../screens/auth/Splash';
import { ErrorScreen, ForgotPasswordScreen, LoginScreen, RegisterScreen, WelcomeScreen } from '../screens/auth/AuthScreens';
import { AccountTypeScreen, CaregiverChoiceScreen, CreatePatientScreen, JoinPatientScreen, PatientSetupScreen, AddPersonScreen } from '../screens/onboarding/Onboarding';
import { HomeScreen } from '../screens/main/Home';
import { HealthScreen, HistoryScreen, MedicineEditScreen } from '../screens/main/Health';
import { AppointmentEditScreen, AppointmentsScreen, MedicalRecordsScreen, ServiceScreen } from '../screens/care/Care';
import { AlertsScreen } from '../screens/main/Alerts';
import { AccessRemovedScreen, AccountScreen, CaregiversScreen, ContactsScreen, DevicesScreen, MyProfileScreen, PatientProfileScreen } from '../screens/account/Account';
import { AboutScreen, HelpScreen, NotificationSettingsScreen, PrivacyScreen, SecurityScreen, SettingsScreen, VerifyEmailScreen } from '../screens/account/Settings';
import { NotificationSync } from './NotificationSync';

const AuthStack = createNativeStackNavigator<AuthStackParams>();
const OnboardingStack = createNativeStackNavigator<OnboardingParams>();
const MainStack = createNativeStackNavigator<MainParams>();
const Tabs = createBottomTabNavigator<TabParams>();

const stackOptions = { headerShown: false, animation: 'slide_from_right' as const };

/**
 * Signed-out, onboarding and main screens are separate navigators. Only one exists at a time,
 * so after logout no authenticated screen remains in any back stack.
 */
export function RootNavigator() {
  const authReady = useSession((s) => s.authReady);
  const user = useSession((s) => s.user);
  const profile = useSession((s) => s.profile);
  const patient = useSession((s) => s.patient);
  const [splashDone, setSplashDone] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setSplashDone(true), 1600);
    return () => clearTimeout(t);
  }, []);

  if (!authReady || !splashDone || (user && profile.state === 'loading')) return <AnimatedSplash />;

  if (!user) {
    return (
      <AuthStack.Navigator screenOptions={stackOptions}>
        <AuthStack.Screen name="Welcome" component={WelcomeScreen} />
        <AuthStack.Screen name="Login" component={LoginScreen} />
        <AuthStack.Screen name="Register" component={RegisterScreen} />
        <AuthStack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
      </AuthStack.Navigator>
    );
  }

  if (profile.state === 'error') return <ErrorScreen message={profile.message} />;

  const p = valueOf(profile);
  const hasPatients = Object.keys(p?.patients ?? {}).length > 0;
  if (!p || !p.role || !p.profileComplete || !hasPatients) {
    // Missing database profile (Auth account only), unfinished setup, or no linked person yet
    const first: keyof OnboardingParams = !p || !p.role ? 'AccountType' : p.role === 'patient' ? 'PatientSetup' : 'CaregiverChoice';
    return (
      <OnboardingStack.Navigator screenOptions={stackOptions} initialRouteName={first} key={first}>
        <OnboardingStack.Screen name="AccountType" component={AccountTypeScreen} />
        <OnboardingStack.Screen name="PatientSetup" component={PatientSetupScreen} />
        <OnboardingStack.Screen name="CaregiverChoice" component={CaregiverChoiceScreen} />
        <OnboardingStack.Screen name="CreatePatient" component={CreatePatientScreen} initialParams={{ finishOnboarding: true }} />
        <OnboardingStack.Screen name="JoinPatient" component={JoinPatientScreen} initialParams={{ finishOnboarding: true }} />
      </OnboardingStack.Navigator>
    );
  }

  if (patient.state === 'error' && patient.denied) return <AccessRemovedScreen />;

  return (
    <>
      <NotificationSync />
      <MainStack.Navigator screenOptions={stackOptions}>
        <MainStack.Screen name="Tabs" component={MainTabs} />
        <MainStack.Screen name="Alerts" component={AlertsScreen} />
        <MainStack.Screen name="History" component={HistoryScreen} />
        <MainStack.Screen name="MedicineEdit" component={MedicineEditScreen} />
        <MainStack.Screen name="AppointmentEdit" component={AppointmentEditScreen} />
        <MainStack.Screen name="Service" component={ServiceScreen} />
        <MainStack.Screen name="MedicalRecords" component={MedicalRecordsScreen} />
        <MainStack.Screen name="MyProfile" component={MyProfileScreen} />
        <MainStack.Screen name="PatientProfile" component={PatientProfileScreen} />
        <MainStack.Screen name="Caregivers" component={CaregiversScreen} />
        <MainStack.Screen name="Contacts" component={ContactsScreen} />
        <MainStack.Screen name="Devices" component={DevicesScreen} />
        <MainStack.Screen name="Settings" component={SettingsScreen} />
        <MainStack.Screen name="Security" component={SecurityScreen} />
        <MainStack.Screen name="NotificationSettings" component={NotificationSettingsScreen} />
        <MainStack.Screen name="Privacy" component={PrivacyScreen} />
        <MainStack.Screen name="Help" component={HelpScreen} />
        <MainStack.Screen name="About" component={AboutScreen} />
        <MainStack.Screen name="VerifyEmail" component={VerifyEmailScreen} />
        <MainStack.Screen name="AddPerson" component={AddPersonScreen} />
        <MainStack.Screen name="CreatePatient" component={CreatePatientScreen} />
        <MainStack.Screen name="JoinPatient" component={JoinPatientScreen} />
      </MainStack.Navigator>
    </>
  );
}


const TAB_ICONS: Record<keyof TabParams, [keyof typeof Ionicons.glyphMap, keyof typeof Ionicons.glyphMap]> = {
  Home: ['home-outline', 'home'],
  Health: ['heart-outline', 'heart'],
  Appointments: ['calendar-outline', 'calendar'],
  Account: ['person-outline', 'person'],
};

function MainTabs() {
  return (
    <Tabs.Navigator
      screenOptions={{ headerShown: false, animation: 'shift' }}
      backBehavior="initialRoute"
      tabBar={(props) => <TabBar {...props} />}
    >
      <Tabs.Screen name="Home" component={HomeScreen} />
      <Tabs.Screen name="Health" component={HealthScreen} />
      <Tabs.Screen name="Appointments" component={AppointmentsScreen} />
      <Tabs.Screen name="Account" component={AccountScreen} />
    </Tabs.Navigator>
  );
}

function TabBar({ state, navigation }: BottomTabBarProps) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { backgroundColor: c.surface, paddingBottom: insets.bottom + 6, borderTopColor: c.border }, shadow(c)]} accessibilityRole="tablist">
      {state.routes.map((route, i) => {
        const focused = state.index === i;
        const name = route.name as keyof TabParams;
        return (
          <TabItem
            key={route.key}
            label={name}
            icon={TAB_ICONS[name][focused ? 1 : 0]}
            focused={focused}
            onPress={() => {
              const e = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!focused && !e.defaultPrevented) navigation.navigate(route.name);
            }}
          />
        );
      })}
    </View>
  );
}

function TabItem({ label, icon, focused, onPress }: { label: string; icon: keyof typeof Ionicons.glyphMap; focused: boolean; onPress: () => void }) {
  const { c } = useTheme();
  const pill = useAnimatedStyle(() => ({
    opacity: withTiming(focused ? 1 : 0, { duration: 200 }),
    transform: [{ scaleX: withSpring(focused ? 1 : 0.4, { damping: 16 }) }],
  }));
  const iconAnim = useAnimatedStyle(() => ({ transform: [{ translateY: withSpring(focused ? -1 : 0) }, { scale: withSpring(focused ? 1.08 : 1) }] }));
  return (
    <Pressable onPress={onPress} style={styles.item} accessibilityRole="tab" accessibilityState={{ selected: focused }} accessibilityLabel={label}>
      <View style={{ width: 64, height: 32, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.rose, borderRadius: 16 }, pill]} />
        <Animated.View style={iconAnim}>
          <Ionicons name={icon} size={23} color={focused ? c.primary : c.textMuted} />
        </Animated.View>
      </View>
      <T v="label" color={focused ? c.primary : c.textMuted} style={{ fontSize: 12, marginTop: 2 }}>{label}</T>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', paddingTop: space.s, borderTopWidth: StyleSheet.hairlineWidth },
  item: { flex: 1, alignItems: 'center' },
});
