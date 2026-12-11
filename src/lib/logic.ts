// Pure functions with no React or Firebase code, so they can be unit tested.
import type { Alert, Appointment, DeviceStatus, DoseLog, Medicine } from './types';

export const ONLINE_WINDOW_MS = 3 * 60 * 1000; // the box syncs every 30 s
export const OFFLINE_ALERT_MS = 2 * 60 * 60 * 1000;
export const ALERT_WINDOW_MIN = 10; // must match the firmware
export const INVITE_LENGTH = 8;
export const INVITE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I/L
export const INVITE_VALID_MS = 24 * 60 * 60 * 1000;

const pad = (n: number) => String(n).padStart(2, '0');

/** Local date as yyyy-MM-dd */
export function isoDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function addDays(d: Date, n: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

/** Parses yyyy-MM-dd as a local date, rejecting impossible dates. */
export function parseDate(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  return d.getFullYear() === +m[1] && d.getMonth() === +m[2] - 1 && d.getDate() === +m[3] ? d : null;
}

/** Parses the firmware's "yyyy-MM-dd HH:mm" stamps as local time. */
export function parseStamp(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/.exec(s.trim());
  if (!m) return null;
  return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
}

export function ageOn(dob: string, today: Date): number | null {
  const d = parseDate(dob);
  if (!d) return null;
  let age = today.getFullYear() - d.getFullYear();
  if (today.getMonth() < d.getMonth() || (today.getMonth() === d.getMonth() && today.getDate() < d.getDate())) age--;
  return age >= 0 && age <= 130 ? age : null;
}

// ---------- validation ----------

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const TIME = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
const PHONE = /^\+?[0-9 ()-]{6,20}$/;

export const validate = {
  email: (s: string) => (!s.trim() ? 'Enter your email' : EMAIL.test(s.trim()) ? null : 'Enter a valid email address'),
  password: (s: string) =>
    s.length < 8 ? 'Use at least 8 characters' : !/[0-9]/.test(s) || !/[A-Za-z]/.test(s) ? 'Use both letters and numbers' : null,
  name: (s: string) => (!s.trim() ? 'Enter a name' : s.trim().length > 80 ? 'Keep it under 80 characters' : null),
  phone: (s: string) => (!s.trim() || PHONE.test(s.trim()) ? null : 'Enter a valid phone number'),
  requiredPhone: (s: string) => (!s.trim() ? 'Enter a phone number' : validate.phone(s)),
  time: (s: string) => TIME.test(s),
  pastDate(s: string, today: Date): string | null {
    if (!s.trim()) return null;
    const d = parseDate(s);
    if (!d) return 'Use the format YYYY-MM-DD';
    if (d > today) return "Date can't be in the future";
    if (today.getFullYear() - d.getFullYear() > 130) return 'Check the year';
    return null;
  },
  inviteCode(s: string): string | null {
    const c = normaliseCode(s);
    return c.length === INVITE_LENGTH && [...c].every((ch) => INVITE_ALPHABET.includes(ch))
      ? null
      : `The code has ${INVITE_LENGTH} letters and numbers`;
  },
};

export const normaliseCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');

export function newInviteCode(randomInt: (max: number) => number): string {
  let out = '';
  for (let i = 0; i < INVITE_LENGTH; i++) out += INVITE_ALPHABET[randomInt(INVITE_ALPHABET.length)];
  return out;
}

// ---------- adherence ----------

export type Adherence = { taken: number; missed: number; total: number; percent: number | null };

export function adherence(logs: DoseLog[], from?: Date, to?: Date): Adherence {
  let taken = 0;
  let missed = 0;
  const f = from ? isoDate(from) : null;
  const t = to ? isoDate(to) : null;
  for (const l of logs) {
    const day = l.scheduledAt.slice(0, 10);
    if (!parseStamp(l.scheduledAt)) continue;
    if ((f && day < f) || (t && day > t)) continue;
    if (l.status === 'TAKEN') taken++;
    else if (l.status === 'MISSED') missed++;
  }
  const total = taken + missed;
  return { taken, missed, total, percent: total === 0 ? null : Math.round((taken * 100) / total) };
}

export type DayStat = { day: string; date: Date; taken: number; missed: number };

/** One entry per day, oldest first, ending today. */
export function dailyStats(logs: DoseLog[], days: number, today: Date): DayStat[] {
  const out: DayStat[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const date = addDays(today, -i);
    const day = isoDate(date);
    const list = logs.filter((l) => l.scheduledAt.startsWith(day));
    out.push({
      day,
      date,
      taken: list.filter((l) => l.status === 'TAKEN').length,
      missed: list.filter((l) => l.status === 'MISSED').length,
    });
  }
  return out;
}

export type MedicineStat = { name: string; stats: Adherence };

export function perMedicine(logs: DoseLog[], medicines: Medicine[], from: Date): MedicineStat[] {
  const names = new Map(medicines.map((m) => [m.id, m.medicine]));
  const groups = new Map<string, DoseLog[]>();
  for (const l of logs) groups.set(l.scheduleId, [...(groups.get(l.scheduleId) ?? []), l]);
  return [...groups.entries()]
    .map(([id, list]) => ({
      name: names.get(id) ?? list.find((l) => l.medicine)?.medicine ?? 'Deleted medicine',
      stats: adherence(list, from),
    }))
    .filter((s) => s.stats.total > 0)
    .sort((a, b) => (a.stats.percent ?? 101) - (b.stats.percent ?? 101));
}

// ---------- today's doses ----------

/** WAITING: the alert window passed but the box hasn't reported (maybe offline). Not the same as missed. */
export type DoseState = 'taken' | 'missed' | 'due' | 'upcoming' | 'waiting';
export type TodayDose = { medicine: Medicine; state: DoseState; ackTime: string };

export function todayDoses(medicines: Medicine[], logs: DoseLog[], now: Date): TodayDose[] {
  const today = isoDate(now);
  return medicines
    .filter((m) => m.active && validate.time(m.time))
    .sort((a, b) => a.time.localeCompare(b.time))
    .map((m) => {
      const log = logs.find((l) => l.scheduleId === m.id && l.scheduledAt === `${today} ${m.time}`);
      const [h, min] = m.time.split(':').map(Number);
      const due = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, min);
      let state: DoseState;
      if (log?.status === 'TAKEN') state = 'taken';
      else if (log?.status === 'MISSED') state = 'missed';
      else if (now < due) state = 'upcoming';
      else if (now.getTime() < due.getTime() + ALERT_WINDOW_MIN * 60_000) state = 'due';
      else state = 'waiting';
      return { medicine: m, state, ackTime: log?.ackTime ?? '' };
    });
}

// ---------- device ----------

export type Connection = 'none' | 'never' | 'online' | 'offline';

export function connection(hasDevice: boolean, status: DeviceStatus | undefined, nowMs: number): Connection {
  if (!hasDevice) return 'none';
  if (status?.lastSync == null) return 'never';
  return nowMs - status.lastSync <= ONLINE_WINDOW_MS ? 'online' : 'offline';
}

export const signalWord = (rssi: number) => (rssi >= -60 ? 'strong' : rssi >= -75 ? 'fair' : 'weak');

// ---------- appointments ----------

export function upcomingAppointments(list: Appointment[], now: Date): Appointment[] {
  const today = isoDate(now);
  return list.filter((a) => a.date >= today).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}

export function appointmentTime(a: Appointment): Date | null {
  const d = parseDate(a.date);
  if (!d) return null;
  if (validate.time(a.time)) {
    const [h, m] = a.time.split(':').map(Number);
    d.setHours(h, m);
  } else d.setHours(9, 0);
  return d;
}

// ---------- alerts ----------

export type AlertPrefs = { missedDoses: boolean; device: boolean; appointments: boolean };
export const defaultAlertPrefs: AlertPrefs = { missedDoses: true, device: true, appointments: true };

/** Alerts worked out from real data only. */
export function deriveAlerts(args: {
  logs: DoseLog[];
  hasDevice: boolean;
  status?: DeviceStatus;
  appointments?: Appointment[];
  nowMs: number;
  prefs?: AlertPrefs;
  days?: number;
}): Alert[] {
  const { logs, hasDevice, status, appointments = [], nowMs, prefs = defaultAlertPrefs, days = 7 } = args;
  const since = nowMs - days * 86_400_000;
  const alerts: Alert[] = [];

  if (prefs.missedDoses) {
    for (const l of logs) {
      if (l.status !== 'MISSED') continue;
      const at = parseStamp(l.scheduledAt);
      if (!at || at.getTime() < since) continue;
      alerts.push({
        id: `missed_${l.id}`,
        title: `Missed dose: ${l.medicine || 'medicine'}`,
        body: `Due at ${l.scheduledAt}. The button was not pressed in time.`,
        time: at.getTime(),
        severity: 'high',
        kind: 'missed',
      });
    }
  }

  if (prefs.device && hasDevice && status?.lastSync != null) {
    if (nowMs - status.lastSync > OFFLINE_ALERT_MS) {
      alerts.push({
        id: `offline_${status.lastSync}`,
        title: 'Medicine box is offline',
        body: 'No contact for over 2 hours. Reminders still ring from its saved schedule, but changes and records wait until it reconnects.',
        time: status.lastSync + OFFLINE_ALERT_MS,
        severity: 'medium',
        kind: 'device',
      });
    }
    if (status.clockOk === false) {
      alerts.push({
        id: `clock_${status.lastSync}`,
        title: 'Box clock needs setting',
        body: 'The box lost its time and is waiting for the internet to set it. Reminders are paused until then.',
        time: status.lastSync,
        severity: 'high',
        kind: 'device',
      });
    }
  }

  if (prefs.appointments) {
    for (const a of appointments) {
      const at = appointmentTime(a);
      if (!at) continue;
      const until = at.getTime() - nowMs;
      if (until >= 0 && until <= 86_400_000) {
        alerts.push({
          id: `appt_${a.id}_${a.date}_${a.time}`,
          title: `Appointment soon: ${a.title}`,
          body: [a.time && `at ${a.time}`, a.doctor, a.place].filter(Boolean).join(' · ') || a.date,
          time: at.getTime() - 86_400_000, // when it entered the 24-hour window
          severity: 'info',
          kind: 'appointment',
        });
      }
    }
  }
  return alerts.sort((a, b) => b.time - a.time);
}

export function greeting(d: Date) {
  const h = d.getHours();
  return h >= 5 && h < 12 ? 'Good morning' : h >= 12 && h < 17 ? 'Good afternoon' : 'Good evening';
}
