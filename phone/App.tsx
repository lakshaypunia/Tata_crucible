import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, AppState, BackHandler, FlatList, PermissionsAndroid, Platform, Pressable, ScrollView, Switch, TextInput, Vibration, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useKeepAwake } from 'expo-keep-awake';
import { useFonts } from 'expo-font';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { HankenGrotesk_500Medium } from '@expo-google-fonts/hanken-grotesk/500Medium';
import { HankenGrotesk_600SemiBold } from '@expo-google-fonts/hanken-grotesk/600SemiBold';
import { HankenGrotesk_700Bold } from '@expo-google-fonts/hanken-grotesk/700Bold';
import { HankenGrotesk_800ExtraBold } from '@expo-google-fonts/hanken-grotesk/800ExtraBold';
import Chart from 'lucide-react-native/icons/chart-no-axes-column';
import ListIcon from 'lucide-react-native/icons/list';
import Phone from 'lucide-react-native/icons/phone';
import PhoneMissed from 'lucide-react-native/icons/phone-missed';
import Search from 'lucide-react-native/icons/search';
import X from 'lucide-react-native/icons/x';
import CallMonitor from './modules/call-monitor';
import CallScreen from './src/CallScreen';
import Connect from './src/Connect';
import { api, loadSaved, onLive, start, stop, useConnection, type Active, type Boot, type Callback, type Lead, type Saved } from './src/live';
import { Btn, C, Chip, Round, S, T, Tag, clock, mins, num, spaced, today } from './src/ui';

export default function App() {
  const [fonts, fontErr] = useFonts({ HK500: HankenGrotesk_500Medium, HK600: HankenGrotesk_600SemiBold, HK700: HankenGrotesk_700Bold, HK800: HankenGrotesk_800ExtraBold });
  return <SafeAreaProvider><View style={{ flex: 1, backgroundColor: C.blue }}>{fonts || fontErr ? <Root /> : null}</View></SafeAreaProvider>;
}
function Root() {
  const [conn, setConn] = useState<Saved | null | undefined>(undefined), [msg, setMsg] = useState(''), inset = useSafeAreaInsets();
  useEffect(() => { loadSaved().then(async (c) => { if (c) await useConnection(c); setConn(c); }); }, []);
  if (conn === undefined) return <ActivityIndicator color="#fff" style={{ flex: 1 }} />;
  return <View style={{ flex: 1, width: '100%', maxWidth: 560, alignSelf: 'center', backgroundColor: C.card }}><StatusBar style="light" />
    {conn ? <Home conn={conn} setConn={setConn} leave={async (m?: string) => { setMsg(m ?? ''); await useConnection(null); setConn(null); }} /> : <Connect message={msg} onDone={setConn} top={inset.top} bottom={inset.bottom} />}</View>;
}
const QUEUES: [string, string][] = [['dnp', 'DNP'], ['new', 'Not called'], ['later', 'Call later'], ['hot', 'Interested']];
const NAMES = Object.fromEntries(QUEUES);

function Home({ conn, setConn, leave }: { conn: Saved; setConn: (c: Saved) => void; leave: (m?: string) => void }) {
  useKeepAwake(); const inset = useSafeAreaInsets();
  const [boot, setBoot] = useState<Boot | null>(null), [online, setOnline] = useState(false), [tab, setTab] = useState('call'), [active, setActive] = useState<Active>(null), [lead, setLead] = useState<Lead | null>(null);
  const [caller, setCaller] = useState(''), [queue, setQueue] = useState('dnp'), [rows, setRows] = useState<Lead[]>([]), [total, setTotal] = useState(0), [q, setQ] = useState(''), [found, setFound] = useState<{ items: Lead[]; total: number } | null>(null), [back, setBack] = useState<Callback[]>([]);
  const [err, setErr] = useState(''), [dialing, setDialing] = useState(0), [allowed, setAllowed] = useState(true), [note, setNote] = useState<{ text: string; back: boolean } | null>(null), [sheets, setSheets] = useState(false), [, redraw] = useState(0);
  const leadId = useRef<string | null>(null), idx = useRef<ReturnType<typeof setTimeout> | null>(null), stepBack = useRef<(() => boolean) | null>(null), opened = useRef({ id: '', at: 0, n: 0 }); leadId.current = lead?.id ?? null;
  // The leads looked at so far, so Previous always works, also after a skip.
  const trail = useRef<{ ids: string[]; at: number }>({ ids: [], at: -1 }), spot = useRef(-1), seen = useRef(new Map<string, Lead>());
  const fail = (e: any) => (/not paired/.test(e.message) ? leave(e.message) : setErr(e.message));
  const saveIndex = useCallback(async (who: string) => { if (CallMonitor && who) CallMonitor.saveIndex(JSON.stringify(await api('GET', 'index', { caller: who }))).catch(() => {}); }, []);
  const missed = () => api<Callback[]>('GET', 'callbacks').then(setBack).catch(() => {});
  const refresh = useCallback(() => api<Boot>('GET', 'boot').then((b) => { setBoot(b); setErr(''); setCaller((c) => c || conn.desk || ''); setActive(b.active); if (b.active?.leads?.length) setLead((l) => b.active!.leads.find((x) => x.id === l?.id) ?? (l && Date.now() - opened.current.at < 4000 ? l : b.active!.leads[0])); missed(); }).catch(fail), []);
  const open = async (id: string, number?: string) => {
    const n = ++opened.current.n; opened.current = { id, at: Date.now(), n }; setTab('call'); setErr(''); const quick = seen.current.get(id) ?? rows.find((l) => l.id === id) ?? found?.items.find((l) => l.id === id); if (quick) setLead(quick);
    try { const l = await api<Lead>('GET', 'lead', { id }); if (opened.current.n !== n) return; setLead(l); await api('POST', 'open', { id, number }); } catch (e) { fail(e); }
  };
  const perms = async () => { if (Platform.OS !== 'android') return; const P = PermissionsAndroid.PERMISSIONS, need = [P.READ_PHONE_STATE, P.READ_CALL_LOG, P.CALL_PHONE, ...(Number(Platform.Version) >= 33 ? [P.POST_NOTIFICATIONS] : [])]; const r = await PermissionsAndroid.requestMultiple(need); setAllowed(r[P.READ_PHONE_STATE] === 'granted' && r[P.READ_CALL_LOG] === 'granted'); };

  useEffect(() => {
    perms(); refresh(); start();
    const off = onLive((e) => {
      if (e.type === 'offline') return setOnline(false);
      if (e.type === 'hello') { setOnline(true); refresh(); }
      if (e.type === 'active') {
        const a = e.active as Active, o = opened.current; if (a?.stage === 'open' && a.leads[0]?.id !== o.id && Date.now() - o.at < 2500) return;   // an older tap of ours, answered late
        setActive(a); if (a?.leads?.length) { setLead((l) => a.leads.find((x) => x.id === l?.id) ?? a.leads[0]); if (a.stage === 'ringing') { setTab('call'); Vibration.vibrate(60); } }
      }
      if (e.type === 'lead') { setLead((l) => (l?.id === e.lead.id ? e.lead : l)); setRows((r) => r.map((l) => (l.id === e.lead.id ? e.lead : l))); if (seen.current.has(e.lead.id)) seen.current.set(e.lead.id, e.lead); if (e.lead.id.startsWith('new-')) { if (idx.current) clearTimeout(idx.current); idx.current = setTimeout(() => setCaller((c) => { saveIndex(c); return c; }), 800); } }
      if (e.type === 'messages') { const id = leadId.current; if (id && e.ids.includes(id)) api<Lead>('GET', 'lead', { id }).then((l) => setLead((c) => (c?.id === l.id ? l : c))).catch(() => {}); }
      if (e.type === 'stats') { setBoot((b) => (b ? { ...b, stats: e.stats } : b)); missed(); }
      if (e.type === 'settings' || e.type === 'reload') refresh();
      if (e.type === 'dial') { setTab('call'); setTimeout(() => setDialing(Date.now()), 60); }
    });
    // Coming back from the dial pad or WhatsApp.
    const st = AppState.addEventListener('change', (s) => { if (s === 'active') { start(); refresh(); } });
    return () => { off(); st.remove(); stop(); };
  }, []);
  useEffect(() => { if (caller) saveIndex(caller).catch(() => {}); }, [caller]);
  const fetchQueue = (size: number) => api<{ items: Lead[]; total: number }>('GET', 'leads', { caller, queue, size });
  useEffect(() => { if (caller) fetchQueue(100).then((r) => { setRows(r.items); setTotal(r.total); spot.current = -1; }).catch(fail); }, [caller, queue]);
  useEffect(() => { if (!q.trim()) return setFound(null); const t = setTimeout(() => api('GET', 'leads', { q: q.trim(), size: 60 }).then(setFound).catch(fail), 220); return () => clearTimeout(t); }, [q]);
  useEffect(() => {
    if (!lead) return; seen.current.set(lead.id, lead); const i = rows.findIndex((l) => l.id === lead.id); if (i >= 0) spot.current = i;
    const t = trail.current; if (t.ids[t.at] === lead.id) return; t.ids = [...t.ids.slice(0, t.at + 1), lead.id].slice(-300); t.at = t.ids.length - 1; redraw((x) => x + 1);
  }, [lead]);
  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(null), 5000); return () => clearTimeout(t); }, [note]);

  const prev = () => { const t = trail.current; if (t.at < 1) return false; t.at--; setNote(null); open(t.ids[t.at]); return true; };
  const next = async (text?: string) => {
    setNote(text ? { text, back: true } : null); const t = trail.current; if (t.at < t.ids.length - 1) { t.at++; return open(t.ids[t.at]); }
    const fits = (l: Lead) => !t.ids.includes(l.id) && (queue !== 'dnp' || l.last !== today()); let n = rows.slice(spot.current + 1).find(fits);
    if (!n && rows.length < total) try { const r = await fetchQueue(rows.length + 100); setRows(r.items); setTotal(r.total); n = r.items.find(fits); } catch (e) { return fail(e); }
    if (n) open(n.id); else { setNote({ text: `That was the last ${NAMES[queue]} lead in this list.`, back: false }); setTab('leads'); }
  };
  // The arrow on screen and the phone's own back button do the same thing.
  const goBack = () => { if (sheets) { setSheets(false); return true; } if (tab !== 'call') { if (q) setQ(''); else setTab('call'); return true; } return stepBack.current?.() || prev(); };
  const goBackNow = useRef(goBack); goBackNow.current = goBack;
  useEffect(() => {
    if (Platform.OS === 'android') { const h = BackHandler.addEventListener('hardwareBackPress', () => goBackNow.current()); return () => h.remove(); }
    if (Platform.OS === 'web') { history.pushState(null, ''); const f = () => { if (goBackNow.current()) history.pushState(null, ''); else history.back(); }; addEventListener('popstate', f); return () => removeEventListener('popstate', f); }
  }, []);

  if (!boot) return <View style={{ flex: 1, justifyContent: 'center', padding: 26, gap: 14 }}>{err ? <><T w="x" size={26}>Can't reach the dashboard</T><T color={C.soft}>{err}</T><Btn big label="Try again" bg={C.blue} color="#fff" onPress={refresh} /><Btn label="Disconnect this phone" onPress={() => leave()} /></> : <><ActivityIndicator size="large" color={C.blue} /><T color={C.soft} style={{ textAlign: 'center' }}>Opening your leads. The first time can take a minute.</T></>}</View>;
  if (!conn.desk) return <ScrollView contentContainerStyle={{ padding: 24, paddingTop: inset.top + 40, gap: 18, flexGrow: 1 }}><T size={32} w="x">Whose phone is this?</T><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{boot.callers.map((c) => <Chip key={c.name} label={c.name} onPress={async () => { stop(); const n = { ...conn, desk: c.name }; await useConnection(n); setConn(n); setCaller(c.name); refresh(); start(); }} />)}</View></ScrollView>;

  const s = boot.stats, at = rows.findIndex((l) => l.id === lead?.id), list = found?.items ?? rows;
  const Row = ({ l }: { l: Lead }) => { const p = l.phones.find((x) => x.state !== 'invalid') ?? l.phones[0]; return <Pressable accessibilityRole="button" onPress={() => open(l.id)} style={({ pressed }) => [S.row, { paddingHorizontal: 20, paddingVertical: 13, gap: 14, backgroundColor: pressed ? C.paper : l.id === lead?.id ? C.blueBg : C.card }]}>
    <View style={{ flex: 1, gap: 2 }}><T w="b" size={17} lines={2}>{l.college}</T>{!!l.contact && <T size={15} color={C.soft} lines={1}>{l.contact}</T>}<View style={[S.row, { marginTop: 3, flexWrap: 'wrap', rowGap: 4 }]}>{(!!q || l.last === today()) && <Tag s={l.status} />}<T size={14} color={C.soft}>{l.callLater && queue === 'later' ? `Call at ${clock(+new Date(l.callLater))}, ${new Date(l.callLater).getDate()} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][new Date(l.callLater).getMonth()]}` : p ? spaced(p.n, p.kind) : 'No number'}{q ? `, ${l.caller}` : ''}</T></View></View>
    <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: C.goodBg, alignItems: 'center', justifyContent: 'center' }}><Phone size={21} color={C.call} strokeWidth={2.4} /></View></Pressable>; };
  const Title = ({ children }: { children: string }) => <T w="x" size={34} style={{ paddingHorizontal: 20, paddingTop: inset.top + 18, paddingBottom: 6 }}>{children}</T>;
  const Empty = ({ text }: { text: string }) => <T color={C.soft} style={{ paddingHorizontal: 20, paddingVertical: 14 }}>{text}</T>;
  const dark = tab !== 'call' || active?.stage === 'ringing';
  return <View style={{ flex: 1, backgroundColor: C.card }}>
    <StatusBar style={dark ? 'dark' : 'light'} />
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1, display: tab === 'call' ? 'flex' : 'none' }}>{lead ? <CallScreen lead={lead} active={active} boot={boot} direct={!!conn.direct} person={conn.desk} online={online} hasPrev={trail.current.at > 0} onPrev={prev} onNext={next} dialing={dialing} onDialed={() => setDialing(0)} stepBack={stepBack} goBack={goBack} pick={setLead} top={inset.top} place={at >= 0 ? `${NAMES[queue]}, ${at + 1} of ${num(total)}` : ''} />
        : <View style={{ flex: 1, justifyContent: 'flex-end', padding: 24, gap: 12, backgroundColor: C.blue }}><T size={46} w="x" color="#fff" style={{ letterSpacing: -1.2 }}>{rows.length ? `${num(total)} leads to call` : 'Nothing to call here'}</T><T size={18} color="#dfe6ff" style={{ marginBottom: 16 }}>{NAMES[queue]} list from {caller}'s sheet</T><Btn big label="Start calling" icon={Phone} bg="#fff" color={C.blueDeep} disabled={!rows.length} onPress={() => open(rows[0].id)} /><Btn label="Choose another list" bg="#ffffff22" color="#fff" onPress={() => setTab('leads')} /></View>}</View>
      {tab === 'leads' && <FlatList data={list} keyExtractor={(l) => l.id} renderItem={({ item }) => <Row l={item} />} keyboardShouldPersistTaps="handled" onEndReachedThreshold={0.6} onEndReached={() => { if (!found && rows.length < total) fetchQueue(rows.length + 100).then((r) => setRows(r.items)).catch(fail); }}
        ListHeaderComponent={<View style={{ paddingBottom: 10 }}><Title>Leads</Title><View style={{ paddingHorizontal: 20, gap: 12, marginTop: 8 }}><View style={{ justifyContent: 'center' }}><TextInput style={[S.input, { paddingLeft: 48, paddingRight: 44 }]} value={q} onChangeText={setQ} placeholder="Number, college or person" placeholderTextColor="#6f7a94" autoCorrect={false} accessibilityLabel="Search" /><View pointerEvents="none" style={{ position: 'absolute', left: 16 }}><Search size={20} color={C.soft} strokeWidth={2.4} /></View>{!!q && <Pressable accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={10} onPress={() => setQ('')} style={{ position: 'absolute', right: 14 }}><X size={20} color={C.soft} /></Pressable>}</View></View>
          {!q && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 20, paddingTop: 12 }}>{QUEUES.map(([k, n]) => <Chip key={k} label={n} on={queue === k} onPress={() => setQueue(k)} />)}</ScrollView>}<T size={15} color={C.soft} style={{ paddingHorizontal: 20, paddingTop: 14 }}>{found ? `${num(found.total)} found in all sheets` : `${num(total)} in ${caller}'s sheet`}</T></View>} ListEmptyComponent={<Empty text={q ? 'No lead matches. Try fewer digits or part of the name.' : 'No leads in this list.'} />} />}
      {tab === 'back' && <FlatList data={back} keyExtractor={(c) => c.id} ListHeaderComponent={<Title>Call back</Title>} ListEmptyComponent={<Empty text="No missed calls from your leads." />} renderItem={({ item: c }) => <View style={[S.row, { paddingHorizontal: 20, paddingVertical: 13, gap: 14 }]}><Pressable accessibilityRole="button" style={{ flex: 1, gap: 2 }} onPress={() => open(c.leadId, c.number)}><T w="b" size={17}>{c.lead?.college ?? 'Unknown'}</T><T size={15} color={C.bad}>Missed at {clock(c.at)}</T><T size={14} color={C.soft}>{spaced(c.number)}</T></Pressable><Round label="Remove" icon={X} size={44} onPress={() => api('POST', 'done-callback', { number: c.number }).then(missed).catch(fail)} /><Round label="Open and call" icon={Phone} size={52} bg={C.call} color="#fff" onPress={() => open(c.leadId, c.number)} /></View>} />}
      {tab === 'today' && <ScrollView contentContainerStyle={{ paddingBottom: 24 }}><Title>Today</Title>
        <View style={{ paddingHorizontal: 20, gap: 24, paddingTop: 6 }}><View style={{ gap: 10 }}><T size={18}><T w="x" size={18}>{num(s.connected)} connected</T> out of {num(s.dialed)} calls</T><View style={{ height: 12, borderRadius: 6, backgroundColor: C.noteBg, overflow: 'hidden' }}><View style={{ height: 12, borderRadius: 6, backgroundColor: C.call, width: `${Math.min(100, s.dialed ? (100 * s.connected) / Math.max(s.dialed, s.connected) : 0)}%` }} /></View></View>
          <View>{([['Interested', num(s.interested)], ['Not picked up', num(s.dnp)], ['Talk time', mins(s.talk)], ['Emails sent', num(s.emails)], ['WhatsApp sent', num(s.whatsapp)]] as const).map(([k, v]) => <View key={k} style={[S.row, { justifyContent: 'space-between', minHeight: 52, borderBottomWidth: 1, borderColor: C.line }]}><T size={17}>{k}</T><T w="x" size={20}>{v}</T></View>)}</View>
          <View style={{ gap: 12 }}><View style={[S.row, { justifyContent: 'space-between' }]}><View><T w="b" size={17}>Calling from {caller}'s sheet</T><T size={14} color={C.soft}>Your calls are still counted as {conn.desk}</T></View><Pressable accessibilityRole="button" hitSlop={12} onPress={() => setSheets(!sheets)}><T w="b" color={C.blue}>{sheets ? 'Close' : 'Change'}</T></Pressable></View>{sheets && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{boot.callers.map((c) => <Chip key={c.name} label={c.name} on={c.name === caller} onPress={() => { setCaller(c.name); setSheets(false); }} />)}</View>}</View>
          {CallMonitor ? <View style={[S.row, { justifyContent: 'space-between' }]}><View style={{ flex: 1 }}><T w="b" size={17}>Call straight away</T><T size={14} color={C.soft}>When off, the number opens in the dial pad first</T></View><Switch accessibilityLabel="Call straight away" trackColor={{ true: C.call, false: '#c3cadb' }} thumbColor="#fff" value={!!conn.direct} onValueChange={(v) => { const c = { ...conn, direct: v }; useConnection(c); setConn(c); }} /></View> : <T size={15} color={C.soft}>Incoming calls are recognised only in the installed app, not in the browser.</T>}
          <Btn label="Disconnect this phone" onPress={() => leave()} /></View></ScrollView>}
      {(!!note || !!err || !allowed) && <View style={{ position: 'absolute', left: 14, right: 14, top: inset.top + 8, gap: 8 }}>
        {!!err && <Banner bg={C.bad} text={err} action="Try again" onPress={refresh} />}{!allowed && <Banner bg={C.ink} text="Allow phone and call history so calls from leads are recognised." action="Allow" onPress={perms} />}{!!note && <Banner bg={C.ink} text={note.text} action={note.back ? 'Go back' : undefined} onPress={prev} />}</View>}
    </View>
    <View style={{ flexDirection: 'row', paddingBottom: Math.max(inset.bottom, 6), paddingTop: 6, backgroundColor: C.card }}>{([['call', 'Call', Phone], ['leads', 'Leads', ListIcon], ['back', 'Call back', PhoneMissed], ['today', 'Today', Chart]] as const).map(([k, n, I]) => { const on = tab === k; return <Pressable key={k} accessibilityRole="tab" accessibilityLabel={k === 'back' && back.length ? `${n}, ${back.length}` : n} accessibilityState={{ selected: on }} onPress={() => setTab(k)} style={{ flex: 1, alignItems: 'center', gap: 2, minHeight: 54, justifyContent: 'center' }}>
      <View style={{ width: 60, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.blueBg : 'transparent' }}><I size={22} color={on ? C.blueDeep : C.soft} strokeWidth={on ? 2.6 : 2.1} />{k === 'back' && back.length > 0 && <View style={{ position: 'absolute', top: -1, right: 8, minWidth: 19, height: 19, borderRadius: 10, backgroundColor: C.bad, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}><T size={11.5} w="x" color="#fff">{back.length}</T></View>}</View><T size={13} w={on ? 'b' : 's'} color={on ? C.blueDeep : C.soft}>{n}</T></Pressable>; })}</View>
  </View>;
}
function Banner({ bg, text, action, onPress }: { bg: string; text: string; action?: string; onPress: () => void }) {
  const y = useRef(new Animated.Value(-24)).current; useEffect(() => { Animated.spring(y, { toValue: 0, useNativeDriver: Platform.OS !== 'web', speed: 24, bounciness: 4 }).start(); }, []);
  return <Animated.View accessibilityRole="alert" style={[S.row, { transform: [{ translateY: y }], backgroundColor: bg, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 13, gap: 14, elevation: 6 }]}><T w="s" size={15} color="#fff" style={{ flex: 1 }}>{text}</T>{!!action && <Pressable accessibilityRole="button" hitSlop={12} onPress={onPress}><T w="x" size={15} color="#fff" style={{ textDecorationLine: 'underline' }}>{action}</T></Pressable>}</Animated.View>;
}
