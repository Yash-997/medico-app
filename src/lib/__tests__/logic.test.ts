import {
  ageOn, adherence, appointmentTime, connection, dailyStats, deriveAlerts, newInviteCode, normaliseCode, parseDate, perMedicine, todayDoses, validate,
  INVITE_LENGTH,
} from '../logic';
import type { DoseLog, Medicine } from '../types';

const log = (id: string, at: string, status: string, scheduleId = 's1', medicine = 'BP tablet'): DoseLog => ({
  id, scheduleId, medicine, scheduledAt: at, status, ackTime: status === 'TAKEN' ? at : '',
});
const med = (id: string, time: string, extra: Partial<Medicine> = {}): Medicine => ({ id, medicine: id, dosage: '', time, slot: 'morning', active: true, ...extra });

describe('validation', () => {
  test('email', () => {
    expect(validate.email('a@b.co')).toBeNull();
    expect(validate.email('')).not.toBeNull();
    expect(validate.email('a@b')).not.toBeNull();
  });
  test('password needs 8 chars, letters and digits', () => {
    expect(validate.password('short1')).not.toBeNull();
    expect(validate.password('onlyletters')).not.toBeNull();
    expect(validate.password('12345678')).not.toBeNull();
    expect(validate.password('medico2026')).toBeNull();
  });
  test('phone optional but well-formed', () => {
    expect(validate.phone('')).toBeNull();
    expect(validate.phone('+91 98765 43210')).toBeNull();
    expect(validate.phone('call me')).not.toBeNull();
    expect(validate.requiredPhone('')).not.toBeNull();
  });
  test('dates', () => {
    const today = new Date(2026, 11, 9);
    expect(validate.pastDate('', today)).toBeNull();
    expect(validate.pastDate('1950-03-01', today)).toBeNull();
    expect(validate.pastDate('2027-01-01', today)).not.toBeNull();
    expect(validate.pastDate('1950-02-30', today)).not.toBeNull();
    expect(parseDate('2026-02-29')).toBeNull();
  });
  test('age', () => {
    expect(ageOn('1950-03-01', new Date(2026, 11, 9))).toBe(76);
    expect(ageOn('1950-12-10', new Date(2026, 11, 9))).toBe(75);
    expect(ageOn('', new Date())).toBeNull();
  });
});

describe('invite codes', () => {
  test('readable alphabet and normalising', () => {
    let i = 0;
    const code = newInviteCode((max) => (i++ * 7) % max);
    expect(code).toHaveLength(INVITE_LENGTH);
    expect(/[01OIL]/.test(code)).toBe(false);
    expect(validate.inviteCode(code.toLowerCase().replace(/(.{4})/, '$1 '))).toBeNull();
    expect(normaliseCode('k7p2 qm4x')).toBe('K7P2QM4X');
    expect(validate.inviteCode('ABC')).not.toBeNull();
  });
});

describe('adherence', () => {
  const logs = [
    log('1', '2026-12-08 08:00', 'TAKEN'),
    log('2', '2026-12-08 21:00', 'MISSED'),
    log('3', '2026-12-09 08:00', 'TAKEN'),
    log('4', '2026-11-01 08:00', 'MISSED'),
  ];
  test('counts only the period', () => {
    const a = adherence(logs, new Date(2026, 11, 3), new Date(2026, 11, 9));
    expect([a.taken, a.missed, a.percent]).toEqual([2, 1, 67]);
  });
  test('unknown with no records', () => expect(adherence([]).percent).toBeNull());
  test('daily stats end today', () => {
    const d = dailyStats(logs, 7, new Date(2026, 11, 9));
    expect(d).toHaveLength(7);
    expect(d[6]).toMatchObject({ day: '2026-12-09', taken: 1, missed: 0 });
    expect(d[5]).toMatchObject({ day: '2026-12-08', taken: 1, missed: 1 });
  });
  test('per medicine with deleted fallback', () => {
    const per = perMedicine([log('1', '2026-12-09 08:00', 'TAKEN', 's1'), log('2', '2026-12-09 09:00', 'MISSED', 'gone', '')], [{ ...med('s1', '08:00'), medicine: 'Metformin' }], new Date(2026, 11, 1));
    expect(per.map((p) => p.name).sort()).toEqual(['Deleted medicine', 'Metformin']);
  });
});

describe('today', () => {
  test('dose states', () => {
    const meds = [med('a', '07:00'), med('b', '08:00'), med('c', '09:55'), med('d', '20:00'), med('e', '09:00'), med('f', '06:00', { active: false })];
    const logs = [log('1', '2026-12-09 07:00', 'TAKEN', 'a'), log('2', '2026-12-09 08:00', 'MISSED', 'b'), log('3', '2026-12-08 20:00', 'TAKEN', 'd')];
    const states = Object.fromEntries(todayDoses(meds, logs, new Date(2026, 11, 9, 10, 0)).map((d) => [d.medicine.id, d.state]));
    expect(states).toEqual({ a: 'taken', b: 'missed', c: 'due', e: 'waiting', d: 'upcoming' });
  });
});

describe('device and alerts', () => {
  const now = new Date(2026, 11, 9, 12, 0).getTime();
  test('connection', () => {
    expect(connection(false, undefined, now)).toBe('none');
    expect(connection(true, { deviceId: '', firmware: '' }, now)).toBe('never');
    expect(connection(true, { deviceId: '', firmware: '', lastSync: now - 60_000 }, now)).toBe('online');
    expect(connection(true, { deviceId: '', firmware: '', lastSync: now - 600_000 }, now)).toBe('offline');
  });
  test('missed doses within 7 days', () => {
    const alerts = deriveAlerts({ logs: [log('recent', '2026-12-08 21:00', 'MISSED'), log('old', '2026-11-20 21:00', 'MISSED'), log('ok', '2026-12-09 08:00', 'TAKEN')], hasDevice: false, nowMs: now });
    expect(alerts.map((a) => a.id)).toEqual(['missed_recent']);
  });
  test('offline only after 2 hours, and clock problems', () => {
    expect(deriveAlerts({ logs: [], hasDevice: true, status: { deviceId: '', firmware: '', lastSync: now - 30 * 60_000 }, nowMs: now })).toHaveLength(0);
    const stale = deriveAlerts({ logs: [], hasDevice: true, status: { deviceId: '', firmware: '', lastSync: now - 3 * 3_600_000 }, nowMs: now });
    expect(stale[0].kind).toBe('device');
    const clock = deriveAlerts({ logs: [], hasDevice: true, status: { deviceId: '', firmware: '', lastSync: now - 60_000, clockOk: false }, nowMs: now });
    expect(clock.some((a) => a.id.startsWith('clock_'))).toBe(true);
  });
  test('appointments within 24 hours', () => {
    const appts = [
      { id: 'soon', title: 'Check-up', doctor: '', place: '', date: '2026-12-10', time: '09:00', notes: '' },
      { id: 'later', title: 'Eye test', doctor: '', place: '', date: '2026-12-20', time: '09:00', notes: '' },
      { id: 'past', title: 'Old', doctor: '', place: '', date: '2026-12-01', time: '09:00', notes: '' },
    ];
    const alerts = deriveAlerts({ logs: [], hasDevice: false, appointments: appts, nowMs: now });
    expect(alerts.map((a) => a.kind)).toEqual(['appointment']);
    expect(appointmentTime(appts[0])?.getHours()).toBe(9);
  });
  test('preferences switch alerts off', () => {
    const alerts = deriveAlerts({
      logs: [log('recent', '2026-12-08 21:00', 'MISSED')], hasDevice: true, status: { deviceId: '', firmware: '', lastSync: 0 }, nowMs: now,
      prefs: { missedDoses: false, device: false, appointments: false },
    });
    expect(alerts).toHaveLength(0);
  });
});
