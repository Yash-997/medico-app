// Shapes of the data in Firebase. The schema is documented in firebase/README.md.

export type Load<T> =
  | { state: 'loading' }
  | { state: 'ready'; value: T }
  | { state: 'error'; message: string; denied: boolean };

export const loading = { state: 'loading' } as const;
export const valueOf = <T,>(l: Load<T>): T | undefined => (l.state === 'ready' ? l.value : undefined);

export type AccountType = 'patient' | 'caregiver';

export type Invite = { code: string; patientId: string; expiresAt: number };

export type UserProfile = {
  uid: string;
  name: string;
  email: string;
  phone: string;
  dob: string;
  role: AccountType | '';
  profileComplete: boolean;
  /** patientId -> 'owner' | 'caregiver' */
  patients: Record<string, 'owner' | 'caregiver'>;
  readAlerts: Record<string, true>;
  invites: Invite[];
};

export type Caregiver = { uid: string; name: string; email: string; joinedAt?: number; code: string };
export type PairedDevice = { id: string; name: string; pairedAt?: number };
export type EmergencyContact = { id: string; name: string; relation: string; phone: string };

export type Patient = {
  id: string;
  name: string;
  dob: string;
  phone: string;
  conditions: string;
  allergies: string;
  notes: string;
  owner: string;
  caregivers: Caregiver[];
  devices: PairedDevice[];
  contacts: EmergencyContact[];
};

export type Slot = 'morning' | 'afternoon' | 'night';
export const SLOTS: Slot[] = ['morning', 'afternoon', 'night'];

/** schedules/{pid}/{id}: read by the ESP32 */
export type Medicine = { id: string; medicine: string; dosage: string; time: string; slot: Slot; active: boolean };

/** doseLogs/{pid}/{id}: written by the ESP32 only */
export type DoseLog = {
  id: string;
  scheduleId: string;
  medicine: string;
  scheduledAt: string;
  status: 'TAKEN' | 'MISSED' | string;
  ackTime: string;
};

/** devices/{pid}: reported by the ESP32 */
export type DeviceStatus = {
  lastSync?: number;
  deviceId: string;
  firmware: string;
  rssi?: number;
  uptimeSec?: number;
  pending?: number;
  clockOk?: boolean;
};

export type Appointment = {
  id: string;
  title: string;
  doctor: string;
  place: string;
  date: string;
  time: string;
  notes: string;
};

export type Severity = 'high' | 'medium' | 'info';
export type AlertKind = 'missed' | 'device' | 'appointment';
export type Alert = { id: string; title: string; body: string; time: number; severity: Severity; kind: AlertKind };
