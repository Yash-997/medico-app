import { useMemo, useState } from 'react';
import { FlatList, Switch, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeIn } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { Button, Card, Chip, ConfirmDialog, Divider, EmptyState, Field, IconButton, InfoNote, ListRow, LoadView, MenuGroup, Muted, Row, Screen, SectionHeader, Segmented, T } from '../../components/ui';
import { DeviceCard, DoseChart, LogRow, TimeField, prettyDate } from '../../components/domain';
import { useTheme } from '../../theme/ThemeProvider';
import { space } from '../../theme/tokens';
import { useSession } from '../../store/session';
import { SLOTS, Medicine, valueOf } from '../../lib/types';
import { addDays, adherence, dailyStats, perMedicine, validate } from '../../lib/logic';
import * as repo from '../../lib/repo';
import { useAction } from '../../lib/useAction';
import type { MainProps, TabProps } from '../../navigation/types';

function Ring({ percent, size = 112 }: { percent: number | null; size?: number }) {
  const { c } = useTheme();
  const stroke = 12;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const p = percent ?? 0;
  const color = percent == null ? c.textMuted : p >= 90 ? c.success : p >= 70 ? c.warning : c.error;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={percent == null ? 'No data' : `${p} percent adherence`}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={c.rose} strokeWidth={stroke} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${(circ * p) / 100} ${circ}`} />
      </Svg>
      <T v="h1" color={color}>{percent == null ? '—' : `${p}%`}</T>
    </View>
  );
}

export function HealthScreen({ navigation }: TabProps<'Health'>) {
  const { c } = useTheme();
  const s = useSession();
  const [days, setDays] = useState<'7' | '30'>('7');
  const n = Number(days);
  const today = new Date(s.now);
  const logs = valueOf(s.logs);
  const meds = valueOf(s.medicines);
  const patient = valueOf(s.patient);
  const stats = useMemo(() => (logs ? adherence(logs, addDays(today, -(n - 1)), today) : null), [logs, n, s.now]); // eslint-disable-line react-hooks/exhaustive-deps
  const chart = useMemo(() => (logs ? dailyStats(logs, n, today) : []), [logs, n, s.now]); // eslint-disable-line react-hooks/exhaustive-deps
  const per = useMemo(() => (logs && meds ? perMedicine(logs, meds, addDays(today, -(n - 1))) : []), [logs, meds, n, s.now]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Screen title="Health" large onRefresh={s.retry} refreshing={false}>
      <Muted>Medication adherence recorded by the medicine box.</Muted>
      <InfoNote
        icon="hardware-chip-outline"
        text="The Medico box has a clock, three lights, a buzzer and a button. It has no body or room sensors, so it measures whether reminders were answered, not heart rate, blood pressure, oxygen or temperature. None are shown here."
      />
      <Segmented options={[{ value: '7', label: 'Last 7 days' }, { value: '30', label: 'Last 30 days' }]} value={days} onChange={setDays} />

      <LoadView load={s.logs} onRetry={s.retry}>
        {() => (
          <Card index={0}>
            <Row gap={space.l}>
              <Ring percent={stats?.percent ?? null} />
              <View style={{ flex: 1, gap: 4 }}>
                <T v="h3">Adherence</T>
                {stats?.total ? (
                  <>
                    <Row gap={space.s}><Ionicons name="checkmark-circle" size={18} color={c.success} /><T>{`${stats.taken} taken`}</T></Row>
                    <Row gap={space.s}><Ionicons name="close-circle" size={18} color={c.error} /><T>{`${stats.missed} missed`}</T></Row>
                  </>
                ) : (
                  <Muted>No doses recorded in this period yet.</Muted>
                )}
              </View>
            </Row>
            <Muted style={{ marginTop: space.m }}>"Taken" means the button was pressed during the reminder. It shows the reminder was answered, not that the tablet was swallowed.</Muted>
          </Card>
        )}
      </LoadView>

      {logs ? (
        <Card index={1}>
          <T v="h3">Doses per day</T>
          <Muted style={{ marginBottom: space.m }}>Tap a bar for details</Muted>
          <DoseChart key={days} data={chart} />
        </Card>
      ) : null}

      {per.length ? (
        <Card index={2}>
          <T v="h3">By medicine</T>
          {per.map((m) => {
            const p = m.stats.percent ?? 0;
            const color = p >= 90 ? c.success : p >= 70 ? c.warning : c.error;
            return (
              <View key={m.name} style={{ marginTop: space.m, gap: 6 }}>
                <Row>
                  <T style={{ flex: 1 }}>{m.name}</T>
                  <T v="h3" color={color}>{`${p}%`}</T>
                </Row>
                <View style={{ height: 8, borderRadius: 4, backgroundColor: c.rose, overflow: 'hidden' }}>
                  <Animated.View entering={FadeIn} style={{ height: 8, width: `${p}%`, backgroundColor: color, borderRadius: 4 }} />
                </View>
                <Muted>{`${m.stats.taken} taken, ${m.stats.missed} missed`}</Muted>
              </View>
            );
          })}
        </Card>
      ) : null}

      {patient ? <DeviceCard hasDevice={patient.devices.length > 0} status={valueOf(s.device)} now={s.now} onPress={() => navigation.navigate('Devices')} /> : null}

      <SectionHeader title="Medication reminders" action="Add" onAction={() => navigation.navigate('MedicineEdit', {})} />
      <LoadView load={s.medicines} onRetry={s.retry}>
        {(list) =>
          list.length === 0 ? (
            <Card>
              <EmptyState icon="medkit-outline" title="No medicines" body="Add each medicine with its time and box. The box downloads changes within a minute." action="Add medicine" onAction={() => navigation.navigate('MedicineEdit', {})} />
            </Card>
          ) : (
            <MenuGroup>
              {list.map((m) => (
                <ListRow
                  key={m.id}
                  icon="medkit-outline"
                  color={m.active ? c.primary : c.textMuted}
                  title={`${m.time}  ${m.medicine}`}
                  subtitle={[m.dosage, `${m.slot} box`, m.active ? '' : 'paused'].filter(Boolean).join(' · ')}
                  onPress={() => navigation.navigate('MedicineEdit', { id: m.id })}
                />
              ))}
            </MenuGroup>
          )
        }
      </LoadView>

      <SectionHeader title="Dose history" action="See all" onAction={() => navigation.navigate('History')} />
      <Card>
        {(logs ?? []).length === 0 ? (
          <Muted>No doses recorded yet.</Muted>
        ) : (
          (logs ?? []).slice(0, 5).map((l, i) => (
            <View key={l.id}>
              {i > 0 ? <Divider /> : null}
              <LogRow l={l} />
            </View>
          ))
        )}
      </Card>
    </Screen>
  );
}

export function HistoryScreen({ navigation }: MainProps<'History'>) {
  const s = useSession();
  const [filter, setFilter] = useState<'ALL' | 'TAKEN' | 'MISSED'>('ALL');
  const all = valueOf(s.logs) ?? [];
  const list = filter === 'ALL' ? all : all.filter((l) => l.status === filter);
  const rows = useMemo(() => {
    const out: ({ type: 'h'; day: string } | { type: 'l'; l: (typeof list)[number] })[] = [];
    let last = '';
    for (const l of list) {
      const day = l.scheduledAt.slice(0, 10);
      if (day !== last) out.push({ type: 'h', day });
      last = day;
      out.push({ type: 'l', l });
    }
    return out;
  }, [list]);

  return (
    <Screen title="Dose history" onBack={navigation.goBack} scroll={false}>
      <Row gap={space.s} style={{ paddingHorizontal: space.l, paddingBottom: space.s }}>
        {(['ALL', 'TAKEN', 'MISSED'] as const).map((f) => (
          <Chip key={f} label={f === 'ALL' ? 'All' : f === 'TAKEN' ? 'Taken' : 'Missed'} selected={filter === f} onPress={() => setFilter(f)} />
        ))}
      </Row>
      {s.logs.state !== 'ready' ? (
        <View style={{ padding: space.l }}>
          <LoadView load={s.logs} onRetry={s.retry}>{() => null}</LoadView>
        </View>
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(r) => (r.type === 'h' ? `h${r.day}` : r.l.id)}
          contentContainerStyle={{ padding: space.l, gap: space.s }}
          ListEmptyComponent={<EmptyState icon="time-outline" title="Nothing here yet" body="Doses appear once the medicine box reports them as taken or missed." />}
          renderItem={({ item }) =>
            item.type === 'h' ? (
              <T v="label" style={{ marginTop: space.s }}>{prettyDate(item.day, { weekday: 'long', day: 'numeric', month: 'long' })}</T>
            ) : (
              <Card style={{ padding: space.m }}>
                <LogRow l={item.l} />
              </Card>
            )
          }
        />
      )}
    </Screen>
  );
}

export function MedicineEditScreen({ navigation, route }: MainProps<'MedicineEdit'>) {
  const { c } = useTheme();
  const s = useSession();
  const id = route.params?.id;
  const existing = valueOf(s.medicines)?.find((m) => m.id === id);
  const [m, setM] = useState<Medicine>(existing ?? { id: '', medicine: '', dosage: '', time: '08:00', slot: 'morning', active: true });
  const [nameError, setNameError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { run, busy } = useAction();

  if (id && !existing) {
    return (
      <Screen title="Medicine" onBack={navigation.goBack}>
        <LoadView load={s.medicines} onRetry={s.retry}>
          {() => <EmptyState icon="medkit-outline" title="Medicine not found" body="It may have been deleted on another phone." action="Back" onAction={navigation.goBack} />}
        </LoadView>
      </Screen>
    );
  }

  const save = () => {
    const err = validate.name(m.medicine);
    setNameError(err);
    if (err || !s.patientId) return;
    const pid = s.patientId;
    run(() => repo.saveMedicine(pid, m), { success: 'Saved. The box picks it up within a minute.', onDone: navigation.goBack });
  };

  return (
    <Screen
      title={id ? 'Edit medicine' : 'Add medicine'}
      onBack={navigation.goBack}
      right={id ? <IconButton icon="trash-outline" label="Delete medicine" color={c.error} onPress={() => setConfirmDelete(true)} /> : null}
      footer={<Button title="Save" onPress={save} loading={busy} />}
    >
      <Field label="Medicine name" icon="medkit-outline" value={m.medicine} onChangeText={(t) => setM({ ...m, medicine: t })} error={nameError} />
      <Field label="Dosage (optional)" icon="flask-outline" value={m.dosage} onChangeText={(t) => setM({ ...m, dosage: t })} placeholder="e.g. 1 tablet after food" />
      <TimeField label="Reminder time" value={m.time} onChange={(t) => setM({ ...m, time: t })} />
      <T v="label" color={c.textMuted}>Which box is it in?</T>
      <Row gap={space.s}>
        {SLOTS.map((slot) => (
          <Chip key={slot} label={slot[0].toUpperCase() + slot.slice(1)} icon={slot === 'morning' ? 'sunny-outline' : slot === 'afternoon' ? 'partly-sunny-outline' : 'moon-outline'} selected={m.slot === slot} onPress={() => setM({ ...m, slot })} />
        ))}
      </Row>
      <Muted>That box's light turns on with the buzzer.</Muted>
      <Card>
        <Row>
          <View style={{ flex: 1 }}>
            <T>Reminder on</T>
            <Muted>Turn off to pause without deleting</Muted>
          </View>
          <Switch value={m.active} onValueChange={(v) => setM({ ...m, active: v })} trackColor={{ true: c.primaryLight, false: c.border }} thumbColor={m.active ? c.primary : '#f4f3f4'} />
        </Row>
      </Card>
      <InfoNote text="The box repeats every reminder daily. Days of the week and start or end dates aren't supported by the box firmware yet." />
      <ConfirmDialog
        visible={confirmDelete}
        title={`Delete ${m.medicine}?`}
        body="The box stops reminding for it. Past dose records are kept."
        confirm="Delete"
        destructive
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          setConfirmDelete(false);
          if (s.patientId && id) {
            const pid = s.patientId;
            run(() => repo.deleteMedicine(pid, id), { success: 'Medicine deleted', onDone: navigation.goBack });
          }
        }}
      />
    </Screen>
  );
}
