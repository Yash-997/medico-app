import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { CompositeScreenProps, NavigatorScreenParams } from '@react-navigation/native';

export type AuthStackParams = {
  Welcome: undefined;
  Login: undefined;
  Register: undefined;
  ForgotPassword: { email?: string } | undefined;
};

export type OnboardingParams = {
  AccountType: undefined;
  PatientSetup: undefined;
  CaregiverChoice: undefined;
  CreatePatient: { finishOnboarding?: boolean } | undefined;
  JoinPatient: { finishOnboarding?: boolean } | undefined;
};

export type TabParams = {
  Home: undefined;
  Health: undefined;
  Appointments: undefined;
  Account: undefined;
};

export type ServiceKey = 'doctors' | 'booking' | 'records' | 'symptoms';

export type MainParams = {
  Tabs: NavigatorScreenParams<TabParams>;
  Alerts: undefined;
  History: undefined;
  MedicineEdit: { id?: string };
  AppointmentEdit: { id?: string };
  Service: { key: ServiceKey };
  MedicalRecords: undefined;
  MyProfile: undefined;
  PatientProfile: undefined;
  Caregivers: undefined;
  Contacts: undefined;
  Devices: undefined;
  Settings: undefined;
  Security: undefined;
  NotificationSettings: undefined;
  Privacy: undefined;
  Help: undefined;
  About: undefined;
  VerifyEmail: undefined;
  AddPerson: undefined;
  CreatePatient: { finishOnboarding?: boolean } | undefined;
  JoinPatient: { finishOnboarding?: boolean } | undefined;
};

export type AuthProps<K extends keyof AuthStackParams> = NativeStackScreenProps<AuthStackParams, K>;
export type MainProps<K extends keyof MainParams> = NativeStackScreenProps<MainParams, K>;
export type TabProps<K extends keyof TabParams> = CompositeScreenProps<BottomTabScreenProps<TabParams, K>, NativeStackScreenProps<MainParams>>;

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace ReactNavigation {
    interface RootParamList extends MainParams {}
  }
}
