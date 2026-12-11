import { useEffect } from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '../theme/ThemeProvider';

// Original Medico mark: a rounded medical cross crossed by a heartbeat line, in a burgundy circle.
export const CROSS =
  'M52 26h16a6 6 0 0 1 6 6v14h14a6 6 0 0 1 6 6v16a6 6 0 0 1-6 6H74v14a6 6 0 0 1-6 6H52a6 6 0 0 1-6-6V74H32a6 6 0 0 1-6-6V52a6 6 0 0 1 6-6h14V32a6 6 0 0 1 6-6z';
export const PULSE = 'M30 60h13l6-14 9 30 8-24 5 8h19';
const PULSE_LENGTH = 120;

const AnimatedPath = Animated.createAnimatedComponent(Path);

type MarkProps = { size?: number; animated?: boolean; loop?: boolean };

/** The logo mark. With `animated`, the heartbeat line draws itself; with `loop`, it keeps beating. */
export function LogoMark({ size = 64, animated = false, loop = false }: MarkProps) {
  const draw = useSharedValue(animated ? 0 : 1);
  const scale = useSharedValue(animated ? 0.8 : 1);
  const opacity = useSharedValue(animated ? 0 : 1);

  useEffect(() => {
    if (!animated) return;
    opacity.value = withTiming(1, { duration: 350 });
    scale.value = withTiming(1, { duration: 550, easing: Easing.out(Easing.cubic) });
    const once = withTiming(1, { duration: 900, easing: Easing.inOut(Easing.quad) });
    draw.value = withDelay(
      250,
      loop
        ? withRepeat(withSequence(once, withDelay(500, withTiming(0, { duration: 0 }))), -1, false)
        : once,
    );
  }, [animated, loop, draw, scale, opacity]);

  const pulseProps = useAnimatedProps(() => ({ strokeDashoffset: PULSE_LENGTH * (1 - draw.value) }));
  const wrap = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ scale: scale.value }] }));

  return (
    <Animated.View style={[{ width: size, height: size }, wrap]} accessibilityRole="image" accessibilityLabel="Medico logo">
      <Svg width={size} height={size} viewBox="0 0 120 120">
        <Defs>
          <LinearGradient id="medicoGrad" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#B76B83" />
            <Stop offset="1" stopColor="#67283F" />
          </LinearGradient>
        </Defs>
        <Circle cx="60" cy="60" r="56" fill="url(#medicoGrad)" />
        <Circle cx="60" cy="60" r="49" fill="none" stroke="#F4E6EB" strokeOpacity={0.35} strokeWidth={2} />
        <Path d={CROSS} fill="#FFFFFF" />
        <AnimatedPath
          d={PULSE}
          fill="none"
          stroke="#8F3D5A"
          strokeWidth={5.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={PULSE_LENGTH}
          animatedProps={pulseProps}
        />
      </Svg>
    </Animated.View>
  );
}

/** Compact icon: just the cross and pulse, for headers and small places. */
export function LogoIcon({ size = 28, color }: { size?: number; color?: string }) {
  const { c } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="20 20 80 80" accessibilityLabel="Medico">
      <Path d={CROSS} fill={color ?? c.primary} />
      <Path d={PULSE} fill="none" stroke={c.surface} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** Mark plus the Medico wordmark. */
export function Logo({ size = 44, animated = false, tagline }: { size?: number; animated?: boolean; tagline?: string }) {
  const { c, isDark } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <LogoMark size={size} animated={animated} />
      <View>
        <Text style={{ fontSize: size * 0.62, fontWeight: '800', color: isDark ? c.primaryLight : c.primaryDeep, letterSpacing: -0.5 }}>
          Medico
        </Text>
        {tagline ? <Text style={{ fontSize: 13, color: c.textMuted }}>{tagline}</Text> : null}
      </View>
    </View>
  );
}
