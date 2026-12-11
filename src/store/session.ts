// Session state: the signed-in user and live data for the selected patient (Zustand store).
import { useMemo } from 'react';
import { create } from 'zustand';
import { onAuthStateChanged, User } from 'firebase/auth';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { auth } from '../lib/firebase';
import * as repo from '../lib/repo';
import { AlertPrefs, defaultAlertPrefs, deriveAlerts } from '../lib/logic';
import type { Alert, Appointment, DeviceStatus, DoseLog, Load, Medicine, Patient, UserProfile } from '../lib/types';
import { loading, valueOf } from '../lib/types';

type State = {
  authReady: boolean;
  user: User | null;
  profile: Load<UserProfile | null>;
  patientId: string | null;
  patient: Load<Patient>;
  medicines: Load<Medicine[]>;
  logs: Load<DoseLog[]>;
  device: Load<DeviceStatus>;
  appointments: Load<Appointment[]>;
  alertPrefs: AlertPrefs;
  now: number;
  selectPatient: (pid: string) => void;
  setAlertPrefs: (p: AlertPrefs) => void;
  retry: () => void;
  signOut: () => Promise<void>;
};

const SELECTED = 'medico.patient';
const PREFS = 'medico.alertPrefs';

let unsubUser: (() => void) | null = null;
let unsubPatient: (() => void)[] = [];
let selectedPref: string | null = null;

export const useSession = create<State>((setState, getState) => {
  const watchPatient = (pid: string | null) => {
    unsubPatient.forEach((u) => u());
    unsubPatient = [];
    setState({ patientId: pid, patient: loading, medicines: loading, logs: loading, device: loading, appointments: loading });
    if (!pid) return;
    unsubPatient = [
      repo.watchPatient(pid, (patient) => setState({ patient })),
      repo.watchMedicines(pid, (medicines) => setState({ medicines })),
      repo.watchLogs(pid, (logs) => setState({ logs })),
      repo.watchDevice(pid, (device) => setState({ device })),
      repo.watchAppointments(pid, (appointments) => setState({ appointments })),
    ];
  };

  /** Picks the remembered patient if still linked, else the first one. */
  const choosePatient = (profile: UserProfile | null) => {
    const ids = Object.keys(profile?.patients ?? {}).sort();
    const pid = selectedPref && ids.includes(selectedPref) ? selectedPref : ids[0] ?? null;
    if (pid !== getState().patientId) watchPatient(pid);
  };

  const watchUser = (uid: string | null) => {
    unsubUser?.();
    unsubUser = null;
    if (!uid) {
      watchPatient(null);
      setState({ profile: loading });
      return;
    }
    setState({ profile: loading });
    unsubUser = repo.watchUser(uid, (profile) => {
      setState({ profile });
      if (profile.state === 'ready') choosePatient(profile.value);
    });
  };

  AsyncStorage.multiGet([SELECTED, PREFS]).then(([[, sel], [, prefs]]) => {
    selectedPref = sel;
    if (prefs) {
      try {
        setState({ alertPrefs: { ...defaultAlertPrefs, ...JSON.parse(prefs) } });
      } catch {
        /* keep defaults */
      }
    }
    onAuthStateChanged(auth, (user) => {
      setState({ user, authReady: true });
      watchUser(user?.uid ?? null);
    });
  });

  setInterval(() => setState({ now: Date.now() }), 30_000);

  return {
    authReady: false,
    user: null,
    profile: loading,
    patientId: null,
    patient: loading,
    medicines: loading,
    logs: loading,
    device: loading,
    appointments: loading,
    alertPrefs: defaultAlertPrefs,
    now: Date.now(),
    selectPatient: (pid) => {
      selectedPref = pid;
      AsyncStorage.setItem(SELECTED, pid);
      watchPatient(pid);
    },
    setAlertPrefs: (p) => {
      AsyncStorage.setItem(PREFS, JSON.stringify(p));
      setState({ alertPrefs: p });
    },
    retry: () => {
      watchUser(getState().user?.uid ?? null);
      const pid = getState().patientId;
      if (pid) watchPatient(pid);
    },
    signOut: async () => {
      selectedPref = null;
      await AsyncStorage.removeItem(SELECTED);
      watchUser(null);
      await repo.signOut();
    },
  };
});

// ---------- derived values ----------

export function useAlerts(): Alert[] {
  const logs = useSession((s) => s.logs);
  const patient = useSession((s) => s.patient);
  const device = useSession((s) => s.device);
  const appts = useSession((s) => s.appointments);
  const prefs = useSession((s) => s.alertPrefs);
  const now = useSession((s) => s.now);
  return useMemo(
    () =>
      deriveAlerts({
        logs: valueOf(logs) ?? [],
        hasDevice: (valueOf(patient)?.devices.length ?? 0) > 0,
        status: valueOf(device),
        appointments: valueOf(appts) ?? [],
        nowMs: now,
        prefs,
      }),
    [logs, patient, device, appts, now, prefs],
  );
}

export function useUnreadCount(): number {
  const alerts = useAlerts();
  const profile = useSession((s) => s.profile);
  const read = valueOf(profile)?.readAlerts ?? {};
  return alerts.filter((a) => !read[a.id]).length;
}

export function useIsOwner(): boolean {
  const user = useSession((s) => s.user);
  const patient = useSession((s) => s.patient);
  return !!user && valueOf(patient)?.owner === user.uid;
}
