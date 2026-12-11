import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Rect, Text as SvgText } from 'react-native-svg';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeProvider';
import { radius, space } from '../theme/tokens';
import { Card, IconBadge, Muted, Pill, Row, T } from './ui';
import { connection, DayStat, isoDate, parseDate, TodayDose } from '../lib/logic';
import type { Alert, DeviceStatus, DoseLog } from '../lib/types';

export function relative(ms: number, now = Date.now()): string {
  const diff = now - ms;
  const abs = Math.abs(diff);
  const fmt = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;
  let s: string;
  if (abs < 60_000) return diff >= 0 ? 'just now' : 'in a moment';
  if (abs < 3_600_000) s = fmt(Math.round(abs / 60_000), 'minute');
  else if (abs < 86_400_000) s = fmt(Math.round(abs / 3_600_000), 'hour');
  else s = fmt(Math.round(abs / 86_400_000), 'day');
  return diff >= 0 ? `${s} ago` : `in ${s}`;
}

export const prettyDate = (iso: string, opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }) => {
  const d = parseDate(iso);
  return d ? d.toLocaleDateString(undefined, opts) : iso;
};

// ---------- box status ----------

export function DeviceCard({ hasDevice, status, now, onPress, index }: { hasDevice: boolean; status?: DeviceStatus; now: number; onPress?: () => void; index?: number }) {
  const { c } = useTheme();
  const state = connection(hasDevice, status, now);
  const cfg = {
    none: { label: 'Not paired', tone: 'neutral' as const, color: c.textMuted, text: 'Pair the medicine box to get reminders and dose records.' },
    never: { label: 'Waiting', tone: 'warn' as const, color: c.warning, text: "Paired, but the box hasn't connected yet. Check its Wi-Fi." },
    online: { label: 'Online', tone: 'good' as const, color: c.success, text: `Last contact ${relative(status?.lastSync ?? now, now)}` },
    offline: { label: 'Offline', tone: 'bad' as const, color: c.error, text: `Last contact ${relative(status?.lastSync ?? now, now)}. Reminders still ring from its saved schedule.` },
  }[state];
  return (
    <Card onPress={onPress} index={index} accessibilityLabel={`Medicine box, ${cfg.label}`}>
      <Row>
        <IconBadge icon="hardware-chip-outline" color={cfg.color} />
        <View style={{ flex: 1, gap: 2 }}>
          <Row gap={space.s}>
            <T v="h3" style={{ flex: 1 }}>Medicine box</T>
            <Pill label={cfg.label} tone={cfg.tone} />
          </Row>
          <Muted>{cfg.text}</Muted>
        </View>
      </Row>
    </Card>
  );
}

// ---------- doses ----------

export function TodayDoseRow({ d }: { d: TodayDose }) {
  const { c } = useTheme();
  const cfg = {
    taken: { label: `Taken ${d.ackTime.slice(-5)}`, tone: 'good' as const },
    missed: { label: 'Missed', tone: 'bad' as const },
    due: { label: 'Ringing now', tone: 'warn' as const },
    upcoming: { label: 'Upcoming', tone: 'neutral' as const },
    waiting: { label: 'Not reported', tone: 'neutral' as const },
  }[d.state];
  return (
    <Row>
      <View style={{ width: 58, alignItems: 'center', paddingVertical: 6, borderRadius: radius.s, backgroundColor: c.rose }}>
        <T v="label" color={c.primary}>{d.medicine.time}</T>
      </View>
      <View style={{ flex: 1 }}>
        <T>{d.medicine.medicine}</T>
        <Muted>{[d.medicine.dosage, `${d.medicine.slot} box`].filter(Boolean).join(' · ')}</Muted>
      </View>
      <Pill label={cfg.label} tone={cfg.tone} />
    </Row>
  );
}

export function LogRow({ l }: { l: DoseLog }) {
  const { c } = useTheme();
  const taken = l.status === 'TAKEN';
  return (
    <Row>
      <Ionicons name={taken ? 'checkmark-circle' : 'close-circle'} size={26} color={taken ? c.success : c.error} />
      <View style={{ flex: 1 }}>
        <T>{l.medicine || 'Medicine'}</T>
        <Muted>{`Due ${l.scheduledAt}${taken && l.ackTime ? ` · pressed ${l.ackTime.slice(-5)}` : ''}`}</Muted>
      </View>
      <Pill label={taken ? 'Taken' : 'Missed'} tone={taken ? 'good' : 'bad'} />
    </Row>
  );
}

export function AlertRow({ a, unread, now }: { a: Alert; unread?: boolean; now: number }) {
  const { c } = useTheme();
  const color = a.severity === 'high' ? c.error : a.severity === 'medium' ? c.warning : c.primary;
  const icon = a.kind === 'missed' ? 'medkit-outline' : a.kind === 'device' ? 'cloud-offline-outline' : 'calendar-outline';
  return (
    <Row style={{ alignItems: 'flex-start' }}>
      <IconBadge icon={icon} color={color} size={38} />
      <View style={{ flex: 1 }}>
        <T style={{ fontWeight: unread ? '700' : '400' }}>{a.title}</T>
        <Muted>{relative(a.time, now)}</Muted>
      </View>
      {unread ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.primary, marginTop: 6 }} accessibilityLabel="Unread" /> : null}
    </Row>
  );
}

// ---------- chart ----------

/** Stacked bar chart of taken (bottom) and missed (top) doses per day. Tap a bar for its numbers. */
export function DoseChart({ data }: { data: DayStat[] }) {
  const { c } = useTheme();
  const [width, setWidth] = useState(0);
  const lastWithData = data.map((d) => d.taken + d.missed > 0).lastIndexOf(true);
  const [selected, setSelected] = useState<number>(lastWithData >= 0 ? lastWithData : data.length - 1);
  const h = 150;
  const max = Math.max(1, ...data.map((d) => d.taken + d.missed));
  const slot = width / Math.max(1, data.length);
  const barW = Math.min(26, slot * 0.6);
  const sel = data[selected];
  const showLabels = data.length <= 7;

  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessible
      accessibilityLabel={`Doses per day. ${data.map((d) => `${d.day}: ${d.taken} taken, ${d.missed} missed`).join('. ')}`}
    >
      <Pressable onPress={(e) => slot > 0 && setSelected(Math.min(data.length - 1, Math.max(0, Math.floor(e.nativeEvent.locationX / slot))))}>
        <Svg width={width} height={h + (showLabels ? 22 : 0)}>
          {data.map((d, i) => {
            const x = i * slot + (slot - barW) / 2;
            const th = (h * d.taken) / max;
            const mh = (h * d.missed) / max;
            return (
              <React.Fragment key={d.day}>
                <Rect x={x} y={0} width={barW} height={h} rx={7} fill={i === selected ? c.roseStrong : c.rose} />
                {d.taken > 0 && <Rect x={x} y={h - th} width={barW} height={th} rx={7} fill={c.success} />}
                {d.missed > 0 && <Rect x={x} y={h - th - mh} width={barW} height={mh} rx={7} fill={c.error} />}
                {showLabels && (
                  <SvgText x={x + barW / 2} y={h + 16} fontSize={11} fill={i === selected ? c.primary : c.textMuted} textAnchor="middle" fontWeight={i === selected ? '700' : '400'}>
                    {d.date.toLocaleDateString(undefined, { weekday: 'short' })}
                  </SvgText>
                )}
              </React.Fragment>
            );
          })}
        </Svg>
      </Pressable>
      <Row style={{ marginTop: space.s }} gap={space.s}>
        <Pill label="Taken" tone="good" />
        <Pill label="Missed" tone="bad" />
        <View style={{ flex: 1 }} />
        {sel ? <T v="small">{`${sel.date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}: ${sel.taken} taken, ${sel.missed} missed`}</T> : null}
      </Row>
    </View>
  );
}

// ---------- pickers ----------

export function TimeField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const { c } = useTheme();
  const [open, setOpen] = useState(false);
  const [h, m] = /^\d{2}:\d{2}$/.test(value) ? value.split(':').map(Number) : [9, 0];
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return (
    <View style={{ gap: 6, flex: 1 }}>
      <T v="label" color={c.textMuted}>{label}</T>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${value || 'not set'}`}
        style={{ height: 52, borderRadius: radius.m, borderWidth: 1.5, borderColor: c.border, backgroundColor: c.surface, flexDirection: 'row', alignItems: 'center', gap: space.s, paddingHorizontal: space.m }}
      >
        <Ionicons name="time-outline" size={20} color={c.primary} />
        <T>{value || 'Choose time'}</T>
      </Pressable>
      {open ? (
        <DateTimePicker
          value={d}
          mode="time"
          is24Hour
          onChange={(e: DateTimePickerEvent, picked?: Date) => {
            setOpen(false);
            if (e.type === 'set' && picked) onChange(`${String(picked.getHours()).padStart(2, '0')}:${String(picked.getMinutes()).padStart(2, '0')}`);
          }}
        />
      ) : null}
    </View>
  );
}

export function DateField({ label, value, onChange, max, min, optional }: { label: string; value: string; onChange: (v: string) => void; max?: Date; min?: Date; optional?: boolean }) {
  const { c } = useTheme();
  const [open, setOpen] = useState(false);
  const d = parseDate(value) ?? max ?? new Date();
  return (
    <View style={{ gap: 6, flex: 1 }}>
      <T v="label" color={c.textMuted}>{label}</T>
      <Row gap={space.s}>
        <Pressable
          onPress={() => setOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={`${label}, ${value || 'not set'}`}
          style={{ flex: 1, height: 52, borderRadius: radius.m, borderWidth: 1.5, borderColor: c.border, backgroundColor: c.surface, flexDirection: 'row', alignItems: 'center', gap: space.s, paddingHorizontal: space.m }}
        >
          <Ionicons name="calendar-outline" size={20} color={c.primary} />
          <T color={value ? c.text : c.textMuted}>{value ? prettyDate(value, { day: 'numeric', month: 'short', year: 'numeric' }) : 'Choose date'}</T>
        </Pressable>
        {optional && value ? (
          <Pressable onPress={() => onChange('')} accessibilityRole="button" accessibilityLabel={`Clear ${label}`} hitSlop={8}>
            <Ionicons name="close-circle" size={24} color={c.textMuted} />
          </Pressable>
        ) : null}
      </Row>
      {open ? (
        <DateTimePicker
          value={d}
          mode="date"
          maximumDate={max}
          minimumDate={min}
          onChange={(e: DateTimePickerEvent, picked?: Date) => {
            setOpen(false);
            if (e.type === 'set' && picked) onChange(isoDate(picked));
          }}
        />
      ) : null}
    </View>
  );
}
