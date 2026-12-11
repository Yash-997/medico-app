
import { View } from 'react-native';
import Animated, { FadeIn, FadeInUp } from 'react-native-reanimated';
import { LogoMark } from '../../brand/Logo';
import { useTheme } from '../../theme/ThemeProvider';
import { T } from '../../components/ui';

/** Animated splash: the logo scales in, then its heartbeat line draws and keeps beating. */
export function AnimatedSplash() {
  const { c, isDark } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: c.background, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="Medico is loading">
      <LogoMark size={132} animated loop />
      <Animated.View entering={FadeInUp.delay(350).duration(500)} style={{ alignItems: 'center', marginTop: 24 }}>
        <T v="display" color={isDark ? c.primaryLight : c.primaryDeep}>Medico</T>
      </Animated.View>
      <Animated.View entering={FadeIn.delay(700).duration(500)}>
        <T v="small" color={c.textMuted}>Care that remembers</T>
      </Animated.View>
    </View>
  );
}
