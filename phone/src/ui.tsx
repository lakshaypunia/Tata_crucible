import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

export const C = { ink: '#131c33', soft: '#5a657d', line: '#d9dfe9', paper: '#f4f6fa', card: '#ffffff', side: '#141d38', key: '#2a4bd0', call: '#0d7a56', good: '#0d7a56', goodbg: '#dff3ea', great: '#5a2fb5', greatbg: '#ebe4fb', bad: '#ab2a36', badbg: '#fbe5e6', wait: '#8a5300', waitbg: '#fdeecd', note: '#3d5170', notebg: '#e4eaf3', ring: '#ffb81f' };
export const TONE: Record<string, [string, string]> = { Interested: [C.good, C.goodbg], 'High Intent College': [C.great, C.greatbg], 'Not Interested': [C.bad, C.badbg], Invalid: [C.bad, C.badbg], 'DNP/Call later': [C.wait, C.waitbg] };
type TP = { children: React.ReactNode; size?: number; bold?: boolean; color?: string; style?: StyleProp<TextStyle>; lines?: number };
export const T = ({ children, size = 16, bold, color = C.ink, style, lines }: TP) => <Text numberOfLines={lines} style={[{ fontSize: size, lineHeight: Math.round(size * (size > 22 ? 1.2 : 1.4)), color, fontWeight: bold ? '700' : '400', fontVariant: ['tabular-nums'] }, style]}>{children}</Text>;
type BP = { label: string; onPress: () => void; bg?: string; color?: string; border?: string; big?: boolean; busy?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>; sub?: string };
export const Btn = ({ label, onPress, bg = C.card, color = C.ink, border, big, busy, disabled, style, sub }: BP) => (
  <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!(busy || disabled), busy: !!busy }} disabled={busy || disabled} onPress={onPress} android_ripple={{ color: '#00000018' }}
    style={({ pressed }) => [S.btn, { backgroundColor: bg, borderColor: border ?? (bg === C.card ? '#c5cddb' : bg), minHeight: big ? 62 : 48, opacity: disabled ? 0.45 : pressed ? 0.8 : 1 }, style]}>
    {busy ? <ActivityIndicator color={color} /> : <><Text style={{ color, fontSize: big ? 20 : 16, fontWeight: '700', textAlign: 'center', fontVariant: ['tabular-nums'] }}>{label}</Text>{!!sub && <Text style={{ color, opacity: 0.85, fontSize: 13 }}>{sub}</Text>}</>}
  </Pressable>);
export const Tag = ({ s }: { s: string }) => { const [c, b] = TONE[s] ?? [C.note, C.notebg]; return <View style={{ backgroundColor: b, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2, alignSelf: 'flex-start' }}><T size={13} bold color={c}>{s || 'Not called'}</T></View>; };
export const Seg = ({ items, value, onChange }: { items: [string, string][]; value: string; onChange: (v: string) => void }) => (
  <View style={S.seg}>{items.map(([k, n]) => <Pressable key={k} accessibilityRole="button" accessibilityState={{ selected: k === value }} onPress={() => onChange(k)} style={[S.segb, k === value && { backgroundColor: C.ink }]}><Text style={{ color: k === value ? '#fff' : C.ink, fontWeight: '600', fontSize: 14 }}>{n}</Text></Pressable>)}</View>);
export const spaced = (n: string, kind?: string) => (kind !== 'landline' && /^[6-9]/.test(n) ? `${n.slice(0, 5)} ${n.slice(5)}` : `0${n.slice(0, 3)} ${n.slice(3)}`);
export const num = (n: number | null | undefined) => (n == null ? '–' : String(n).replace(/\B(?=(\d\d)+(\d)$)/g, ',').replace(/^,/, ''));
export const mins = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m` : s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`);
export const clock = (t: number) => { const d = new Date(t), h = d.getHours(); return `${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; };
export const S = StyleSheet.create({
  btn: { borderRadius: 10, borderWidth: 1.5, paddingHorizontal: 14, paddingVertical: 8, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  seg: { flexDirection: 'row', borderWidth: 1, borderColor: '#c5cddb', borderRadius: 10, overflow: 'hidden', backgroundColor: C.card }, segb: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  row: { flexDirection: 'row', gap: 10, alignItems: 'center' }, card: { backgroundColor: C.card, borderRadius: 14, borderWidth: 1, borderColor: C.line, padding: 16 },
  input: { borderWidth: 1, borderColor: '#c5cddb', borderRadius: 10, paddingHorizontal: 12, minHeight: 48, fontSize: 17, color: C.ink, backgroundColor: C.card },
});
