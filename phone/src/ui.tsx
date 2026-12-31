import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

type Icon = React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;
export const C = {
  ink: '#101a37', soft: '#5b6580', faint: '#8a93a9', line: '#e4e8f1', paper: '#f3f5fb', card: '#ffffff',
  blue: '#2443d8', blueDeep: '#1a33b0', blueBg: '#e6ebff', call: '#0b8457', good: '#0b7a50', goodBg: '#dcf4e8', great: '#6a35c9', greatBg: '#eee5ff', bad: '#b3283a', badBg: '#fde6e8', wait: '#8f5200', waitBg: '#ffeecb', amber: '#ffb51c', noteBg: '#e9edf6',
};
/** [text, background] for each result. */
export const TONE: Record<string, [string, string]> = { Interested: [C.good, C.goodBg], 'High Intent College': [C.great, C.greatBg], 'Not Interested': [C.bad, C.badBg], Invalid: [C.bad, C.badBg], 'DNP/Call later': [C.wait, C.waitBg] };
export const NAME: Record<string, string> = { 'High Intent College': 'High intent', 'Not Interested': 'Not interested', 'DNP/Call later': 'DNP', 'Not the Right POC': 'Wrong person' };
export const F = { m: 'HK500', s: 'HK600', b: 'HK700', x: 'HK800' };

type TP = { children: React.ReactNode; size?: number; w?: keyof typeof F; color?: string; style?: StyleProp<TextStyle>; lines?: number; live?: boolean };
export const T = ({ children, size = 16, w = 'm', color = C.ink, style, lines, live }: TP) => <Text accessibilityLiveRegion={live ? 'polite' : undefined} numberOfLines={lines} style={[{ fontFamily: F[w], fontSize: size, lineHeight: Math.round(size * (size > 22 ? 1.14 : 1.36)), letterSpacing: size > 22 ? -0.5 : 0, color, fontVariant: ['tabular-nums'] }, style]}>{children}</Text>;

type BP = { label: string; onPress: () => void; icon?: Icon; bg?: string; color?: string; busy?: boolean; disabled?: boolean; big?: boolean; sub?: string; style?: StyleProp<ViewStyle> };
/** A full-width style button. */
export const Btn = ({ label, onPress, icon: I, bg = C.noteBg, color = C.ink, busy, disabled, big, sub, style }: BP) => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!(busy || disabled), busy: !!busy }} disabled={busy || disabled} onPress={onPress}
    style={({ pressed }) => [S.btn, { backgroundColor: bg, minHeight: big ? 64 : 50, borderRadius: big ? 32 : 25, opacity: disabled ? 0.4 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] }, style]}>
    {busy ? <ActivityIndicator color={color} /> : <>{I && <I size={big ? 24 : 19} color={color} strokeWidth={2.3} />}<View style={{ alignItems: 'center', flexShrink: 1 }}><T w="b" size={big ? 19 : 16} color={color} lines={1}>{label}</T>{!!sub && <T size={12.5} color={color} lines={1} style={{ opacity: 0.88 }}>{sub}</T>}</View></>}
  </Pressable>);
/** A square choice with an icon on top, for one-thumb answers. */
export const Tile = ({ label, icon: I, tone, on, onPress, busy, style }: { label: string; icon: Icon; tone: [string, string]; on?: boolean; onPress: () => void; busy?: boolean; style?: StyleProp<ViewStyle> }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ busy: !!busy }} disabled={busy} onPress={onPress} style={({ pressed }) => [{ flex: 1, height: 82, borderRadius: 22, backgroundColor: on ? tone[0] : tone[1], alignItems: 'center', justifyContent: 'center', gap: 6, transform: [{ scale: pressed ? 0.96 : 1 }] }, style]}>
    {busy ? <ActivityIndicator color={on ? '#fff' : tone[0]} /> : <><I size={25} color={on ? '#fff' : tone[0]} strokeWidth={2.3} /><T w="b" size={15} color={on ? '#fff' : tone[0]}>{label}</T></>}
  </Pressable>);
export const Round = ({ label, icon: I, onPress, bg = C.noteBg, color = C.ink, size = 48, disabled, caption }: { label: string; icon: Icon; onPress: () => void; bg?: string; color?: string; size?: number; disabled?: boolean; caption?: string }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }} disabled={disabled} hitSlop={6} onPress={onPress} style={({ pressed }) => ({ alignItems: 'center', gap: 4, opacity: disabled ? 0.35 : 1, transform: [{ scale: pressed ? 0.92 : 1 }] })}>
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}><I size={size * 0.46} color={color} strokeWidth={2.4} /></View>{!!caption && <T size={12.5} w="s" color={C.soft}>{caption}</T>}
  </Pressable>);
export const Chip = ({ label, on, onPress }: { label: string; on?: boolean; onPress: () => void }) => <Pressable accessibilityRole="button" accessibilityState={{ selected: !!on }} onPress={onPress} style={{ minHeight: 42, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 21, backgroundColor: on ? C.ink : C.noteBg }}><T w="s" size={15} color={on ? '#fff' : C.ink}>{label}</T></Pressable>;
export const Tag = ({ s }: { s: string }) => { const [c, b] = TONE[s] ?? [C.soft, C.noteBg]; return <View style={{ backgroundColor: b, borderRadius: 11, paddingHorizontal: 9, paddingVertical: 2, alignSelf: 'flex-start' }}><T size={13} w="b" color={c}>{NAME[s] ?? (s || 'Not called')}</T></View>; };

export const spaced = (n: string, kind?: string) => (kind !== 'landline' && /^[6-9]/.test(n) ? `${n.slice(0, 5)} ${n.slice(5)}` : `0${n.slice(0, 3)} ${n.slice(3)}`);
/** Sheet text typed fully in capitals reads better in normal case. */
export const nice = (t: string) => (t.length > 4 && t === t.toUpperCase() ? t.toLowerCase().replace(/(^|[\s,./(-])([a-z])/g, (_, a, b) => a + b.toUpperCase()) : t);
export const num = (n: number | null | undefined) => (n == null ? '–' : String(n).replace(/\B(?=(\d\d)+(\d)$)/g, ',').replace(/^,/, ''));
export const mins = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m` : s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`);
export const clock = (t: number) => { const d = new Date(t), h = d.getHours(); return `${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; };
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const S = StyleSheet.create({
  btn: { flexDirection: 'row', gap: 9, paddingHorizontal: 20, paddingVertical: 6, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  input: { fontFamily: F.m, borderRadius: 16, paddingHorizontal: 16, minHeight: 52, fontSize: 17, color: C.ink, backgroundColor: C.noteBg },
});
