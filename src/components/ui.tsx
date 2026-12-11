import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  SlideInDown,
  SlideOutDown,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useTheme } from '../theme/ThemeProvider';
import { radius, shadow, space, type } from '../theme/tokens';
import type { Load } from '../lib/types';

export type IconName = keyof typeof Ionicons.glyphMap;

// ---------- text ----------

export function T({
  v = 'body',
  color,
  style,
  children,
  ...rest
}: {
  v?: keyof typeof type;
  color?: string;
  style?: StyleProp<any>;
  children: React.ReactNode;
  numberOfLines?: number;
  accessibilityRole?: 'header' | 'text';
}) {
  const { c } = useTheme();
  return (
    <Text style={[type[v], { color: color ?? c.text }, style]} {...rest}>
      {children}
    </Text>
  );
}

export const Muted = ({ children, style }: { children: React.ReactNode; style?: StyleProp<any> }) => {
  const { c } = useTheme();
  return <T v="small" color={c.textMuted} style={style}>{children}</T>;
};

// ---------- layout ----------

type ScreenProps = {
  title?: string;
  onBack?: () => void;
  right?: React.ReactNode;
  children: React.ReactNode;
  scroll?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  footer?: React.ReactNode;
  large?: boolean;
};

/** Standard screen: safe areas, header with back button, scrolling, pull-to-refresh and keyboard handling. */
export function Screen({ title, onBack, right, children, scroll = true, refreshing, onRefresh, footer, large }: ScreenProps) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const body = scroll ? (
    <ScrollView
      contentContainerStyle={{ padding: space.l, paddingBottom: space.xxl + (footer ? 0 : insets.bottom), gap: space.m }}
      keyboardShouldPersistTaps="handled"
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={c.primary} colors={[c.primary]} /> : undefined}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={{ flex: 1 }}>{children}</View>
  );
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ paddingTop: insets.top }}>
        {(title || onBack || right) && (
          <View style={styles.header}>
            {onBack ? <IconButton icon="arrow-back" label="Back" onPress={onBack} /> : null}
            {title ? (
              <T v={large ? 'h1' : 'h2'} accessibilityRole="header" style={{ flex: 1, marginLeft: onBack ? space.xs : space.s }} numberOfLines={1}>
                {title}
              </T>
            ) : (
              <View style={{ flex: 1 }} />
            )}
            {right}
          </View>
        )}
      </View>
      {body}
      {footer ? <View style={{ padding: space.l, paddingBottom: space.l + insets.bottom, backgroundColor: c.background }}>{footer}</View> : null}
    </KeyboardAvoidingView>
  );
}

/** Card that fades in and gently scales when pressed. */
export function Card({
  children,
  onPress,
  tone = 'surface',
  style,
  index = 0,
  accessibilityLabel,
}: {
  children: React.ReactNode;
  onPress?: () => void;
  tone?: 'surface' | 'rose' | 'primary';
  style?: StyleProp<ViewStyle>;
  index?: number;
  accessibilityLabel?: string;
}) {
  const { c } = useTheme();
  const scale = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const bg = tone === 'rose' ? c.rose : tone === 'primary' ? c.primary : c.surface;
  const inner = (
    <Animated.View
      entering={FadeInDown.delay(Math.min(index, 8) * 50).duration(350)}
      style={[{ backgroundColor: bg, borderRadius: radius.l, padding: space.l, borderWidth: tone === 'surface' ? StyleSheet.hairlineWidth : 0, borderColor: c.border }, shadow(c), anim, style]}
    >
      {children}
    </Animated.View>
  );
  if (!onPress) return inner;
  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => (scale.value = withSpring(0.98, { damping: 20 }))}
      onPressOut={() => (scale.value = withSpring(1))}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
    >
      {inner}
    </Pressable>
  );
}

export function Row({ children, style, gap = space.m }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; gap?: number }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  const { c } = useTheme();
  return (
    <Row style={{ marginTop: space.s }}>
      <T v="h3" accessibilityRole="header" style={{ flex: 1 }}>{title}</T>
      {action ? (
        <Pressable onPress={onAction} hitSlop={10} accessibilityRole="button">
          <T v="label" color={c.primary}>{action}</T>
        </Pressable>
      ) : null}
    </Row>
  );
}

export function Divider() {
  const { c } = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.border, marginVertical: space.s }} />;
}

// ---------- buttons ----------

export function Button({
  title,
  onPress,
  variant = 'primary',
  loading,
  disabled,
  icon,
  style,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  loading?: boolean;
  disabled?: boolean;
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  const scale = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const bg = variant === 'primary' ? c.primary : variant === 'danger' ? c.error : variant === 'secondary' ? c.rose : 'transparent';
  const fg = variant === 'primary' || variant === 'danger' ? c.onPrimary : c.primary;
  const off = disabled || loading;
  return (
    <Pressable
      onPress={() => {
        if (off) return;
        Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      onPressIn={() => (scale.value = withSpring(0.97))}
      onPressOut={() => (scale.value = withSpring(1))}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      accessibilityLabel={title}
      style={style}
    >
      <Animated.View style={[styles.button, { backgroundColor: bg, opacity: disabled ? 0.5 : 1, borderWidth: variant === 'ghost' ? 1 : 0, borderColor: c.border }, anim]}>
        {loading ? (
          <ActivityIndicator color={fg} />
        ) : (
          <>
            {icon ? <Ionicons name={icon} size={20} color={fg} /> : null}
            <T v="h3" color={fg}>{title}</T>
          </>
        )}
      </Animated.View>
    </Pressable>
  );
}

export function IconButton({ icon, label, onPress, color, badge }: { icon: IconName; label: string; onPress: () => void; color?: string; badge?: number }) {
  const { c } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={8} style={({ pressed }) => [styles.iconBtn, { backgroundColor: pressed ? c.rose : 'transparent' }]}>
      <Ionicons name={icon} size={24} color={color ?? c.text} />
      {badge ? (
        <View style={[styles.badge, { backgroundColor: c.error }]}>
          <Text style={{ color: '#fff', fontSize: 11, fontWeight: '700' }}>{badge > 9 ? '9+' : badge}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

export function TextLink({ title, onPress, color }: { title: string; onPress: () => void; color?: string }) {
  const { c } = useTheme();
  return (
    <Pressable onPress={onPress} hitSlop={10} accessibilityRole="link">
      <T v="label" color={color ?? c.primary}>{title}</T>
    </Pressable>
  );
}

// ---------- inputs ----------

type FieldProps = TextInputProps & { label: string; error?: string | null; helper?: string; icon?: IconName; secure?: boolean };

export function Field({ label, error, helper, icon, secure, style, multiline, ...rest }: FieldProps) {
  const { c } = useTheme();
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);
  const border = error ? c.error : focused ? c.primary : c.border;
  return (
    <View style={{ gap: 6 }}>
      <T v="label" color={c.textMuted}>{label}</T>
      <View style={[styles.field, { borderColor: border, backgroundColor: c.surface, minHeight: multiline ? 96 : 52, alignItems: multiline ? 'flex-start' : 'center' }]}>
        {icon ? <Ionicons name={icon} size={20} color={focused ? c.primary : c.textMuted} style={{ marginTop: multiline ? 14 : 0 }} /> : null}
        <TextInput
          {...rest}
          multiline={multiline}
          secureTextEntry={secure && hidden}
          placeholderTextColor={c.textMuted}
          onFocus={(e) => {
            setFocused(true);
            rest.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            rest.onBlur?.(e);
          }}
          accessibilityLabel={label}
          style={[{ flex: 1, color: c.text, fontSize: 16, paddingVertical: 12, textAlignVertical: multiline ? 'top' : 'center' }, style]}
        />
        {secure ? (
          <Pressable onPress={() => setHidden(!hidden)} hitSlop={10} accessibilityRole="button" accessibilityLabel={hidden ? 'Show password' : 'Hide password'}>
            <Ionicons name={hidden ? 'eye-outline' : 'eye-off-outline'} size={22} color={c.textMuted} />
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Animated.View entering={FadeIn}>
          <T v="small" color={c.error}>{error}</T>
        </Animated.View>
      ) : helper ? (
        <Muted>{helper}</Muted>
      ) : null}
    </View>
  );
}

export function Chip({ label, selected, onPress, icon }: { label: string; selected: boolean; onPress: () => void; icon?: IconName }) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      style={[styles.chip, { backgroundColor: selected ? c.primary : c.surface, borderColor: selected ? c.primary : c.border }]}
    >
      {icon ? <Ionicons name={icon} size={16} color={selected ? c.onPrimary : c.textMuted} /> : null}
      <T v="label" color={selected ? c.onPrimary : c.text}>{label}</T>
    </Pressable>
  );
}

export function Segmented<V extends string>({ options, value, onChange }: { options: { value: V; label: string }[]; value: V; onChange: (v: V) => void }) {
  const { c } = useTheme();
  return (
    <View style={[styles.segment, { backgroundColor: c.rose }]} accessibilityRole="radiogroup">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} accessibilityRole="radio" accessibilityState={{ selected: on }} style={[styles.segmentItem, on && { backgroundColor: c.surface }, on && shadow(c)]}>
            <T v="label" color={on ? c.primary : c.textMuted}>{o.label}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

// ---------- display ----------

export function Pill({ label, tone }: { label: string; tone: 'good' | 'warn' | 'bad' | 'neutral' | 'brand' }) {
  const { c } = useTheme();
  const map = {
    good: [c.successBg, c.success],
    warn: [c.warningBg, c.warning],
    bad: [c.errorBg, c.error],
    neutral: [c.surfaceAlt, c.textMuted],
    brand: [c.rose, c.primary],
  } as const;
  const [bg, fg] = map[tone];
  return (
    <View style={{ backgroundColor: bg, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4, alignSelf: 'flex-start' }}>
      <T v="label" color={fg} style={{ fontSize: 12 }}>{label}</T>
    </View>
  );
}

export function IconBadge({ icon, color, size = 42 }: { icon: IconName; color?: string; size?: number }) {
  const { c } = useTheme();
  const col = color ?? c.primary;
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.32, backgroundColor: col + '1F', alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={icon} size={size * 0.52} color={col} />
    </View>
  );
}

export function Avatar({ name, size = 48 }: { name: string; size?: number }) {
  const { c } = useTheme();
  const initials = name.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('') || '?';
  return (
    <View
      accessibilityLabel={`Profile picture for ${name}`}
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: c.rose }}
    >
      <Text style={{ color: c.onPrimary, fontWeight: '800', fontSize: size * 0.36 }}>{initials}</Text>
    </View>
  );
}

export function ListRow({
  icon,
  title,
  subtitle,
  onPress,
  right,
  color,
  danger,
}: {
  icon?: IconName;
  title: string;
  subtitle?: string;
  onPress?: () => void;
  right?: React.ReactNode;
  color?: string;
  danger?: boolean;
}) {
  const { c } = useTheme();
  const tint = danger ? c.error : color ?? c.primary;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? c.surfaceAlt : 'transparent' }]}
    >
      {icon ? <IconBadge icon={icon} color={tint} size={38} /> : null}
      <View style={{ flex: 1 }}>
        <T color={danger ? c.error : c.text}>{title}</T>
        {subtitle ? <Muted>{subtitle}</Muted> : null}
      </View>
      {right ?? (onPress ? <Ionicons name="chevron-forward" size={20} color={c.textMuted} /> : null)}
    </Pressable>
  );
}

export function MenuGroup({ children }: { children: React.ReactNode }) {
  const { c } = useTheme();
  return (
    <Animated.View entering={FadeInDown.duration(350)} style={[{ backgroundColor: c.surface, borderRadius: radius.l, paddingVertical: space.xs, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: c.border }, shadow(c)]}>
      {children}
    </Animated.View>
  );
}

export function InfoNote({ text, icon = 'information-circle', tone = 'brand' }: { text: string; icon?: IconName; tone?: 'brand' | 'warn' | 'bad' }) {
  const { c } = useTheme();
  const [bg, fg] = tone === 'warn' ? [c.warningBg, c.warning] : tone === 'bad' ? [c.errorBg, c.error] : [c.rose, c.primaryDeep];
  return (
    <View style={{ backgroundColor: bg, borderRadius: radius.m, padding: space.m, flexDirection: 'row', gap: space.s }}>
      <Ionicons name={icon} size={20} color={fg} />
      <T v="small" color={c.text} style={{ flex: 1 }}>{text}</T>
    </View>
  );
}

// ---------- states ----------

/** Shimmering placeholder blocks shown while data loads. */
export function Skeleton({ lines = 3, height = 18 }: { lines?: number; height?: number }) {
  const { c } = useTheme();
  const o = useSharedValue(0.5);
  useEffect(() => {
    o.value = withRepeat(withTiming(1, { duration: 700 }), -1, true);
  }, [o]);
  const anim = useAnimatedStyle(() => ({ opacity: o.value }));
  return (
    <Animated.View style={[{ gap: 10, padding: space.l, backgroundColor: c.surface, borderRadius: radius.l }, anim]} accessibilityLabel="Loading">
      {Array.from({ length: lines }).map((_, i) => (
        <View key={i} style={{ height, width: i === 0 ? '55%' : i % 2 ? '90%' : '75%', borderRadius: 8, backgroundColor: c.skeleton }} />
      ))}
    </Animated.View>
  );
}

function EmptyArt({ icon }: { icon: IconName }) {
  const { c } = useTheme();
  return (
    <View style={{ width: 120, height: 100, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={120} height={100} viewBox="0 0 120 100" style={StyleSheet.absoluteFill}>
        <Circle cx="60" cy="52" r="44" fill={c.rose} />
        <Circle cx="98" cy="22" r="6" fill={c.roseStrong} />
        <Circle cx="18" cy="78" r="4" fill={c.roseStrong} />
        <Rect x="30" y="86" width="60" height="4" rx="2" fill={c.roseStrong} />
      </Svg>
      <Ionicons name={icon} size={40} color={c.primary} />
    </View>
  );
}

export function EmptyState({ icon, title, body, action, onAction }: { icon: IconName; title: string; body: string; action?: string; onAction?: () => void }) {
  return (
    <Animated.View entering={FadeIn} style={{ alignItems: 'center', padding: space.xl, gap: space.s }}>
      <EmptyArt icon={icon} />
      <T v="h3" style={{ textAlign: 'center' }}>{title}</T>
      <Muted style={{ textAlign: 'center' }}>{body}</Muted>
      {action && onAction ? <Button title={action} onPress={onAction} style={{ marginTop: space.s, alignSelf: 'stretch' }} /> : null}
    </Animated.View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { c } = useTheme();
  return (
    <Animated.View entering={FadeIn} style={{ alignItems: 'center', padding: space.xl, gap: space.s }}>
      <Svg width={110} height={90} viewBox="0 0 110 90">
        <Circle cx="55" cy="45" r="40" fill={c.errorBg} />
        <Path d="M38 52c0-9 7-16 16-16 7 0 13 4 15 11 6 0 10 4 10 9s-4 9-10 9H44c-4 0-6-6-6-13z" fill={c.surface} stroke={c.error} strokeWidth="3" />
        <Path d="M50 50l12 12M62 50L50 62" stroke={c.error} strokeWidth="3" strokeLinecap="round" />
      </Svg>
      <T v="h3">Couldn't load this</T>
      <Muted style={{ textAlign: 'center' }}>{message}</Muted>
      {onRetry ? <Button title="Try again" variant="secondary" icon="refresh" onPress={onRetry} style={{ alignSelf: 'stretch', marginTop: space.s }} /> : null}
    </Animated.View>
  );
}

/** Renders skeleton, error or content for a Load value. */
export function LoadView<T>({ load, onRetry, lines, children }: { load: Load<T>; onRetry?: () => void; lines?: number; children: (v: T) => React.ReactNode }) {
  if (load.state === 'loading') return <Skeleton lines={lines} />;
  if (load.state === 'error') return <ErrorState message={load.message} onRetry={onRetry} />;
  return <>{children(load.value)}</>;
}

// ---------- overlays ----------

export function ConfirmDialog({
  visible,
  title,
  body,
  confirm,
  destructive,
  onConfirm,
  onCancel,
}: {
  visible: boolean;
  title: string;
  body: string;
  confirm: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { c } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel} statusBarTranslucent>
      <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: c.overlay, justifyContent: 'center', padding: space.xl }]} onPress={onCancel}>
        <Pressable style={{ backgroundColor: c.surface, borderRadius: radius.l, padding: space.xl, gap: space.m }} accessibilityViewIsModal>
          <T v="h2" accessibilityRole="header">{title}</T>
          <T color={c.textMuted}>{body}</T>
          <Row style={{ justifyContent: 'flex-end', marginTop: space.s }} gap={space.s}>
            <Button title="Cancel" variant="ghost" onPress={onCancel} />
            <Button title={confirm} variant={destructive ? 'danger' : 'primary'} onPress={onConfirm} />
          </Row>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/** Slides up from the bottom; closes on backdrop tap or Android back. */
export function BottomSheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      {visible ? (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <Animated.View entering={FadeIn} exiting={FadeOut} style={[StyleSheet.absoluteFill, { backgroundColor: c.overlay }]}>
            <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Close" />
          </Animated.View>
          <Animated.View
            entering={SlideInDown.springify().damping(22)}
            exiting={SlideOutDown}
            style={{ marginTop: 'auto', backgroundColor: c.surface, borderTopLeftRadius: radius.l + 6, borderTopRightRadius: radius.l + 6, padding: space.xl, paddingBottom: space.xl + insets.bottom, gap: space.m, maxHeight: '90%' }}
          >
            <View style={{ alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: c.border }} />
            <T v="h2" accessibilityRole="header">{title}</T>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: space.m }}>{children}</ScrollView>
          </Animated.View>
        </KeyboardAvoidingView>
      ) : null}
    </Modal>
  );
}

// ---------- toasts ----------

type Toast = { id: number; text: string; tone: 'good' | 'bad' | 'info' };
const ToastContext = createContext<(text: string, tone?: Toast['tone']) => void>(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback((text: string, tone: Toast['tone'] = 'good') => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ id: Date.now(), text, tone });
    timer.current = setTimeout(() => setToast(null), tone === 'bad' ? 5000 : 2800);
  }, []);
  const icon: IconName = toast?.tone === 'bad' ? 'alert-circle' : toast?.tone === 'info' ? 'information-circle' : 'checkmark-circle';
  return (
    <ToastContext.Provider value={show}>
      {children}
      {toast ? (
        <Animated.View
          key={toast.id}
          entering={FadeInDown.springify().damping(18)}
          exiting={FadeOut}
          accessibilityLiveRegion="polite"
          style={[styles.toast, { bottom: insets.bottom + 90, backgroundColor: c.text }]}
        >
          <Ionicons name={icon} size={20} color={toast.tone === 'bad' ? '#FFB3BE' : '#BFE8D8'} />
          <Text style={{ color: c.background, flex: 1, fontSize: 15 }}>{toast.text}</Text>
        </Animated.View>
      ) : null}
    </ToastContext.Provider>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.s, paddingVertical: space.s, minHeight: 56 },
  button: { height: 54, borderRadius: radius.m, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.s, paddingHorizontal: space.l },
  iconBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 4, right: 2, minWidth: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  field: { flexDirection: 'row', borderWidth: 1.5, borderRadius: radius.m, paddingHorizontal: space.m, gap: space.s },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 9, borderRadius: radius.pill, borderWidth: 1 },
  segment: { flexDirection: 'row', borderRadius: radius.m, padding: 4 },
  segmentItem: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: radius.m - 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.m, paddingHorizontal: space.l, paddingVertical: space.m, minHeight: 60 },
  toast: { position: 'absolute', left: space.l, right: space.l, borderRadius: radius.m, padding: space.l, flexDirection: 'row', gap: space.s, alignItems: 'center' },
});
