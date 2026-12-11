// All Firebase reads and writes. Access control is enforced by firebase/database.rules.json.
import {
  EmailAuthProvider,
  createUserWithEmailAndPassword,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut as fbSignOut,
  updatePassword,
  updateProfile,
} from 'firebase/auth';
import {
  DataSnapshot,
  Query,
  get,
  limitToLast,
  onValue,
  push,
  query,
  ref,
  remove,
  serverTimestamp,
  set,
  update,
} from 'firebase/database';
import { auth, db } from './firebase';
import { INVITE_VALID_MS, newInviteCode, normaliseCode } from './logic';
import type {
  AccountType,
  Appointment,
  DeviceStatus,
  DoseLog,
  EmergencyContact,
  Invite,
  Load,
  Medicine,
  Patient,
  Slot,
  UserProfile,
} from './types';
import { UserError, isPermissionDenied, userMessage } from './errors';

const str = (s: DataSnapshot, k: string) => (s.child(k).val() == null ? '' : String(s.child(k).val()));
const num = (s: DataSnapshot, k: string): number | undefined => {
  const v = s.child(k).val();
  return typeof v === 'number' ? v : undefined;
};
const children = (s: DataSnapshot) => {
  const out: DataSnapshot[] = [];
  s.forEach((c) => {
    out.push(c);
  });
  return out;
};

// ---------- parsing ----------

export function toUser(s: DataSnapshot, uid: string): UserProfile | null {
  if (!s.exists()) return null;
  const role = str(s, 'role');
  return {
    uid,
    name: str(s, 'name'),
    email: str(s, 'email'),
    phone: str(s, 'phone'),
    dob: str(s, 'dob'),
    role: role === 'patient' || role === 'caregiver' ? role : '',
    profileComplete: s.child('profileComplete').val() === true,
    patients: (s.child('patients').val() ?? {}) as UserProfile['patients'],
    readAlerts: (s.child('readAlerts').val() ?? {}) as UserProfile['readAlerts'],
    invites: children(s.child('invites')).map((c) => ({
      code: c.key!,
      patientId: str(c, 'patientId'),
      expiresAt: num(c, 'expiresAt') ?? 0,
    })),
  };
}

function toPatient(s: DataSnapshot, id: string): Patient {
  return {
    id,
    name: str(s, 'name'),
    dob: str(s, 'dob'),
    phone: str(s, 'phone'),
    conditions: str(s, 'conditions'),
    allergies: str(s, 'allergies'),
    notes: str(s, 'notes'),
    owner: str(s, 'owner'),
    caregivers: children(s.child('caregivers')).map((c) => ({
      uid: c.key!,
      name: str(c, 'name') || 'Caregiver',
      email: str(c, 'email'),
      joinedAt: num(c, 'joinedAt'),
      code: str(c, 'code'),
    })),
    devices: children(s.child('devices')).map((c) => ({ id: c.key!, name: str(c, 'name') || 'Medicine box', pairedAt: num(c, 'pairedAt') })),
    contacts: children(s.child('emergencyContacts')).map((c) => ({
      id: c.key!,
      name: str(c, 'name'),
      relation: str(c, 'relation'),
      phone: str(c, 'phone'),
    })),
  };
}

const toMedicine = (c: DataSnapshot): Medicine => ({
  id: c.key!,
  medicine: str(c, 'medicine'),
  dosage: str(c, 'dosage'),
  time: str(c, 'time'),
  slot: (['morning', 'afternoon', 'night'].includes(str(c, 'slot')) ? str(c, 'slot') : 'morning') as Slot,
  active: c.child('active').val() !== false,
});

const toLog = (c: DataSnapshot): DoseLog => ({
  id: c.key!,
  scheduleId: str(c, 'scheduleId'),
  medicine: str(c, 'medicine'),
  scheduledAt: str(c, 'scheduledAt'),
  status: str(c, 'status'),
  ackTime: str(c, 'ackTime'),
});

const toDevice = (s: DataSnapshot): DeviceStatus => ({
  lastSync: num(s, 'lastSync'),
  deviceId: str(s, 'deviceId'),
  firmware: str(s, 'firmware'),
  rssi: num(s, 'rssi'),
  uptimeSec: num(s, 'uptimeSec'),
  pending: num(s, 'pending'),
  clockOk: typeof s.child('clockOk').val() === 'boolean' ? s.child('clockOk').val() : undefined,
});

const toAppointment = (c: DataSnapshot): Appointment => ({
  id: c.key!,
  title: str(c, 'title'),
  doctor: str(c, 'doctor'),
  place: str(c, 'place'),
  date: str(c, 'date'),
  time: str(c, 'time'),
  notes: str(c, 'notes'),
});

// ---------- live subscriptions ----------

/** Subscribes to a query; returns the unsubscribe function. Errors are passed on, never hidden. */
function watch<T>(q: Query, parse: (s: DataSnapshot) => T, emit: (l: Load<T>) => void): () => void {
  emit({ state: 'loading' });
  return onValue(
    q,
    (snap) => {
      try {
        emit({ state: 'ready', value: parse(snap) });
      } catch {
        emit({ state: 'error', message: 'Some saved data could not be read.', denied: false });
      }
    },
    (err) => {
      const denied = isPermissionDenied(err);
      emit({ state: 'error', message: denied ? "You don't have access to this." : userMessage(err), denied });
    },
  );
}

export const watchUser = (uid: string, emit: (l: Load<UserProfile | null>) => void) =>
  watch(ref(db, `users/${uid}`), (s) => toUser(s, uid), emit);
export const watchPatient = (pid: string, emit: (l: Load<Patient>) => void) =>
  watch(ref(db, `patients/${pid}`), (s) => toPatient(s, pid), emit);
export const watchMedicines = (pid: string, emit: (l: Load<Medicine[]>) => void) =>
  watch(ref(db, `schedules/${pid}`), (s) => children(s).map(toMedicine).sort((a, b) => a.time.localeCompare(b.time)), emit);
export const watchLogs = (pid: string, emit: (l: Load<DoseLog[]>) => void) =>
  watch(query(ref(db, `doseLogs/${pid}`), limitToLast(500)), (s) => children(s).map(toLog).sort((a, b) => b.scheduledAt.localeCompare(a.scheduledAt)), emit);
export const watchDevice = (pid: string, emit: (l: Load<DeviceStatus>) => void) =>
  watch(ref(db, `devices/${pid}`), toDevice, emit);
export const watchAppointments = (pid: string, emit: (l: Load<Appointment[]>) => void) =>
  watch(ref(db, `appointments/${pid}`), (s) => children(s).map(toAppointment).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)), emit);

export async function readPatientName(pid: string): Promise<string> {
  const s = await get(ref(db, `patients/${pid}/name`));
  return s.val() ?? 'Unnamed';
}

// ---------- account ----------

export async function signIn(email: string, password: string) {
  await signInWithEmailAndPassword(auth, email.trim(), password);
}

/**
 * Registration, in order: create the Auth account, use its new UID to write users/{uid},
 * and for a patient account also create their own patient profile (they become its owner).
 * Caregivers and devices start empty; Realtime Database stores no empty lists, so they appear
 * when the first one is added.
 */
export async function register(args: { name: string; email: string; phone: string; password: string; role: AccountType }) {
  const cred = await createUserWithEmailAndPassword(auth, args.email.trim(), args.password);
  const uid = cred.user.uid;
  await updateProfile(cred.user, { displayName: args.name.trim() });
  await initProfile(uid, { name: args.name, email: args.email, phone: args.phone, role: args.role });
  sendEmailVerification(cred.user).catch(() => {});
}

/** Writes users/{uid}. Also used for accounts that exist in Auth but have no database profile. */
export async function initProfile(uid: string, p: { name: string; email: string; phone: string; role: AccountType }) {
  await set(ref(db, `users/${uid}`), {
    name: p.name.trim(),
    email: p.email.trim(),
    phone: p.phone.trim(),
    role: p.role,
    profileComplete: false,
    termsAcceptedAt: serverTimestamp(),
    createdAt: serverTimestamp(),
  });
  if (p.role === 'patient') await createPatient(uid, { name: p.name, dob: '', phone: p.phone });
}

export async function setRole(uid: string, role: AccountType) {
  await update(ref(db, `users/${uid}`), { role });
}

export async function completeProfile(uid: string) {
  await set(ref(db, `users/${uid}/profileComplete`), true);
}

export const sendReset = (email: string) => sendPasswordResetEmail(auth, email.trim());
export const resendVerification = async () => {
  if (auth.currentUser) await sendEmailVerification(auth.currentUser);
};
export async function reloadVerified(): Promise<boolean> {
  if (!auth.currentUser) return false;
  await auth.currentUser.reload();
  return auth.currentUser.emailVerified;
}

export async function changePassword(current: string, next: string) {
  const user = auth.currentUser;
  if (!user?.email) throw new UserError('You are not signed in.');
  await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, current));
  await updatePassword(user, next);
}

export const signOut = () => fbSignOut(auth);

export async function updateMyProfile(uid: string, f: { name: string; phone: string; dob: string }) {
  await update(ref(db, `users/${uid}`), {
    name: f.name.trim(),
    phone: f.phone.trim(),
    dob: f.dob.trim(),
    email: auth.currentUser?.email ?? '',
  });
  if (auth.currentUser) await updateProfile(auth.currentUser, { displayName: f.name.trim() });
}

// ---------- patients and linking ----------

/** Creates a patient profile owned by `uid`. Returns the new patient ID. */
export async function createPatient(uid: string, f: { name: string; dob: string; phone: string }): Promise<string> {
  const pid = push(ref(db, 'patients')).key!;
  await set(ref(db, `patients/${pid}`), {
    name: f.name.trim(),
    dob: f.dob.trim(),
    phone: f.phone.trim(),
    owner: uid,
    createdAt: serverTimestamp(),
  });
  await set(ref(db, `users/${uid}/patients/${pid}`), 'owner');
  return pid;
}

/** Joins a patient as a caregiver. The rules accept this only with a valid, unexpired invite code. */
export async function joinWithCode(uid: string, rawCode: string, myName: string): Promise<string> {
  const code = normaliseCode(rawCode);
  const inv = await get(ref(db, `invites/${code}`));
  const pid = inv.child('patientId').val() as string | null;
  const expires = (inv.child('expiresAt').val() as number | null) ?? 0;
  if (!pid || expires < Date.now()) throw new UserError('This code is not valid or has expired. Ask for a new one.');
  if (inv.child('usedBy').exists()) throw new UserError('This code has already been used. Each code works once; ask for a new one.');
  // One atomic update: link me and mark the code used. The rules accept it only if the code is
  // unused, unexpired and for this patient, so two people can't both use the same code.
  try {
    await update(ref(db), {
      [`patients/${pid}/caregivers/${uid}`]: {
        name: (myName.trim() || 'Caregiver').slice(0, 80),
        email: auth.currentUser?.email ?? '',
        code,
        joinedAt: serverTimestamp(),
      },
      [`invites/${code}/usedBy`]: uid,
      [`invites/${code}/usedAt`]: serverTimestamp(),
    });
  } catch (e) {
    if (isPermissionDenied(e)) throw new UserError("This code can't be used: it was just used by someone else, revoked, or you're already linked.");
    throw e;
  }
  await set(ref(db, `users/${uid}/patients/${pid}`), 'caregiver');
  return pid;
}

export async function createInvite(uid: string, pid: string): Promise<Invite> {
  const code = newInviteCode((max) => {
    const a = new Uint32Array(1);
    globalThis.crypto?.getRandomValues ? globalThis.crypto.getRandomValues(a) : (a[0] = Math.floor(Math.random() * 2 ** 32));
    return a[0] % max;
  });
  const expiresAt = Date.now() + INVITE_VALID_MS;
  await set(ref(db, `invites/${code}`), { patientId: pid, createdBy: uid, expiresAt });
  await set(ref(db, `users/${uid}/invites/${code}`), { patientId: pid, expiresAt });
  return { code, patientId: pid, expiresAt };
}

export const revokeInvite = (uid: string, code: string) =>
  update(ref(db), { [`invites/${code}`]: null, [`users/${uid}/invites/${code}`]: null });

/** Removes a caregiver and deletes the invite they joined with, so it can never be used again. */
export function removeCaregiver(ownerUid: string, pid: string, cg: { uid: string; code: string }) {
  const updates: Record<string, null> = { [`patients/${pid}/caregivers/${cg.uid}`]: null };
  if (cg.code) {
    updates[`invites/${cg.code}`] = null;
    updates[`users/${ownerUid}/invites/${cg.code}`] = null;
  }
  return update(ref(db), updates);
}

export async function leavePatient(uid: string, pid: string, stillLinked: boolean) {
  if (stillLinked) await remove(ref(db, `patients/${pid}/caregivers/${uid}`));
  await remove(ref(db, `users/${uid}/patients/${pid}`));
}

export const updatePatient = (pid: string, fields: Record<string, string>) =>
  update(ref(db, `patients/${pid}`), Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v.trim()])));

export async function saveContact(pid: string, c: EmergencyContact) {
  const base = `patients/${pid}/emergencyContacts`;
  const id = c.id || push(ref(db, base)).key!;
  await set(ref(db, `${base}/${id}`), { name: c.name.trim().slice(0, 80), relation: c.relation.trim().slice(0, 40), phone: c.phone.trim().slice(0, 20) });
}
export const deleteContact = (pid: string, id: string) => remove(ref(db, `patients/${pid}/emergencyContacts/${id}`));

// ---------- devices ----------

export async function pairDevice(pid: string, rawId: string, name: string) {
  const id = rawId.trim();
  if (!/^[A-Za-z0-9]{20,40}$/.test(id)) throw new UserError('A Device ID has 28 letters and numbers. Copy it from the Serial Monitor.');
  try {
    await update(ref(db), {
      [`deviceLinks/${id}`]: pid,
      [`patients/${pid}/devices/${id}`]: { name: (name.trim() || 'Medicine box').slice(0, 40), pairedAt: serverTimestamp() },
    });
  } catch (e) {
    if (isPermissionDenied(e)) throw new UserError('This box is already paired to another profile, or you are not the owner.');
    throw e;
  }
}

export const unpairDevice = (pid: string, id: string) =>
  update(ref(db), { [`deviceLinks/${id}`]: null, [`patients/${pid}/devices/${id}`]: null });

// ---------- medicines and appointments ----------

export async function saveMedicine(pid: string, m: Medicine) {
  const base = `schedules/${pid}`;
  const id = m.id || push(ref(db, base)).key!;
  await set(ref(db, `${base}/${id}`), { medicine: m.medicine.trim(), dosage: m.dosage.trim().slice(0, 80), time: m.time, slot: m.slot, active: m.active });
}
export const deleteMedicine = (pid: string, id: string) => remove(ref(db, `schedules/${pid}/${id}`));

export async function saveAppointment(pid: string, a: Appointment): Promise<string> {
  const base = `appointments/${pid}`;
  const id = a.id || push(ref(db, base)).key!;
  await set(ref(db, `${base}/${id}`), {
    title: a.title.trim().slice(0, 100),
    doctor: a.doctor.trim().slice(0, 100),
    place: a.place.trim().slice(0, 150),
    date: a.date,
    time: a.time,
    notes: a.notes.trim().slice(0, 1000),
  });
  return id;
}
export const deleteAppointment = (pid: string, id: string) => remove(ref(db, `appointments/${pid}/${id}`));

// ---------- alerts ----------

export async function markAlertsRead(uid: string, ids: string[]) {
  if (!ids.length) return;
  await update(ref(db, `users/${uid}/readAlerts`), Object.fromEntries(ids.map((i) => [i, true])));
}
