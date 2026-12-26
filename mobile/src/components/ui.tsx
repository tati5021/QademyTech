import Icon from '@expo/vector-icons/MaterialCommunityIcons';
import type { ComponentProps, ReactNode } from 'react';
import { ActivityIndicator, Pressable, Text as NativeText, View, type TextProps } from 'react-native';
import { useT } from '@/lib/language';
import { useColors } from '@/lib/theme';

/** A picture beside words: screen readers skip it. */
export function Glyph(props: ComponentProps<typeof Icon>) {
  return <Icon {...props} aria-hidden accessibilityElementsHidden importantForAccessibility="no" />;
}
export type IconName = ComponentProps<typeof Icon>['name'];
const SIZES = { h1: { fontSize: 24, lineHeight: 32, fontWeight: '700' }, h2: { fontSize: 18, lineHeight: 26, fontWeight: '700' }, strong: { fontSize: 16, lineHeight: 24, fontWeight: '600' }, body: { fontSize: 16, lineHeight: 24 }, small: { fontSize: 14, lineHeight: 20 } } as const;

export function Text({ as = 'body', tone = 'text', style, ...rest }: TextProps & { as?: keyof typeof SIZES; tone?: 'text' | 'secondary' | 'danger' | 'primary' | 'success' }) {
  const c = useColors();
  return <NativeText accessibilityRole={as === 'h1' || as === 'h2' ? 'header' : undefined} {...rest} style={[SIZES[as], { color: c[tone] }, style]} />;
}

export function Button({ title, onPress, kind = 'primary', busy, icon, label }: { title: string; onPress: () => void; kind?: 'primary' | 'quiet' | 'danger'; busy?: boolean; icon?: IconName; label?: string }) {
  const c = useColors();
  const color = kind === 'primary' ? c.onPrimary : kind === 'danger' ? c.danger : c.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy: !!busy, disabled: !!busy }}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => ({ minHeight: 48, borderRadius: 8, paddingHorizontal: 20, paddingVertical: 10, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', opacity: pressed || busy ? 0.7 : 1, backgroundColor: kind === 'primary' ? c.primary : c.bg, borderWidth: kind === 'primary' ? 0 : 1, borderColor: c.strong })}
    >
      {busy ? <ActivityIndicator color={color} /> : icon ? <Glyph name={icon} size={20} color={color} /> : null}
      <NativeText style={{ color, fontSize: 16, fontWeight: '600', flexShrink: 1, textAlign: 'center' }}>{title}</NativeText>
    </Pressable>
  );
}

/** A round button with only a picture: its label says what it does. */
export function IconButton({ icon, label, onPress, tone = 'primary' }: { icon: IconName; label: string; onPress: () => void; tone?: 'primary' | 'secondary' | 'danger' | 'success' }) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => ({ width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 24, backgroundColor: pressed ? c.muted : 'transparent' })}>
      <Glyph name={icon} size={24} color={c[tone]} />
    </Pressable>
  );
}

export function Bar({ part, label }: { part: number; label: string }) {
  const c = useColors();
  const pct = Math.round(part * 100);
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: pct }} style={{ height: 6, borderRadius: 3, backgroundColor: c.muted, overflow: 'hidden' }}>
      <View style={{ width: `${pct}%`, height: 6, backgroundColor: c.primary }} />
    </View>
  );
}

/** Loading, an error with another try, or an empty list: what a screen shows instead of its content. */
export function Notice({ title, text, action, loading }: { title?: string; text?: string; action?: ReactNode; loading?: boolean }) {
  const c = useColors();
  const t = useT();
  return (
    <View style={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 }}>
      {loading ? <ActivityIndicator accessibilityLabel={t('Loading')} size="large" color={c.primary} /> : null}
      {title ? <Text as="h2" style={{ textAlign: 'center' }}>{title}</Text> : null}
      {text ? <Text tone="secondary" accessibilityLiveRegion="polite" style={{ textAlign: 'center' }}>{text}</Text> : null}
      {action}
    </View>
  );
}
