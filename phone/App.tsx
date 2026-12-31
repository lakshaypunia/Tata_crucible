import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, FlatList, PermissionsAndroid, Platform, Pressable, ScrollView, Switch, TextInput, Vibration, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useKeepAwake } from 'expo-keep-awake';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import CallMonitor from './modules/call-monitor';
import CallScreen from './src/CallScreen';
import Connect from './src/Connect';
import { api, loadSaved, onLive, start, stop, useConnection, type Active, type Boot, type Callback, type Lead, type Saved } from './src/live';
import { Btn, C, S, Seg, T, Tag, clock, mins, num, spaced } from './src/ui';

export default function App() {
  const [conn, setConn] = useState<Saved | null | undefined>(undefined), [msg, setMsg] = useState('');
  useEffect(() => { loadSaved().then(async (c) => { if (c) await useConnection(c); setConn(c); }); }, []);
  return <SafeAreaProvider><StatusBar style={conn ? 'light' : 'dark'} /><SafeAreaView style={{ flex: 1, backgroundColor: conn ? C.side : C.paper }}><View style={{ flex: 1, backgroundColor: C.paper, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
    {conn === undefined ? <ActivityIndicator style={{ flex: 1 }} /> : conn ? <Home conn={conn} setConn={setConn} leave={async (m?: string) => { setMsg(m ?? ''); await useConnection(null); setConn(null); }} /> : <Connect message={msg} onDone={setConn} />}
  </View></SafeAreaView></SafeAreaProvider>;
}
const QUEUES: [string, string][] = [['dnp', 'DNP'], ['new', 'New'], ['later', 'Later'], ['hot', 'Interested']];
const NAMES: Record<string, string> = { dnp: 'DNP', new: 'Not called', later: 'Call later', hot: 'Interested' };

function Home({ conn, setConn, leave }: { conn: Saved; setConn: (c: Saved) => void; leave: (m?: string) => void }) {
  useKeepAwake();
  const [boot, setBoot] = useState<Boot | null>(null), [online, setOnline] = useState(false), [tab, setTab] = useState('call'), [active, setActive] = useState<Active>(null), [lead, setLead] = useState<Lead | null>(null);
  const [caller, setCaller] = useState(''), [queue, setQueue] = useState('dnp'), [rows, setRows] = useState<Lead[]>([]), [total, setTotal] = useState(0), [q, setQ] = useState(''), [back, setBack] = useState<Callback[]>([]), [err, setErr] = useState(''), [dialing, setDialing] = useState(0), [allowed, setAllowed] = useState(true);
  const leadId = useRef<string | null>(null), idx = useRef<ReturnType<typeof setTimeout> | null>(null); leadId.current = lead?.id ?? null;
  const fail = (e: any) => (/not paired/.test(e.message) ? leave(e.message) : setErr(e.message));
  const saveIndex = useCallback(async (who: string) => { if (CallMonitor && who) CallMonitor.saveIndex(JSON.stringify(await api('GET', 'index', { caller: who }))).catch(() => {}); }, []);
  const missed = () => api<Callback[]>('GET', 'callbacks').then(setBack).catch(() => {});
  const refresh = useCallback(() => api<Boot>('GET', 'boot').then((b) => { setBoot(b); setErr(''); setCaller((c) => c || conn.desk || ''); setActive(b.active); if (b.active?.leads?.length) setLead(b.active.leads[0]); missed(); }).catch(fail), []);
  const open = async (id: string, number?: string) => { setTab('call'); try { setLead(await api<Lead>('GET', 'lead', { id })); await api('POST', 'open', { id, number }); } catch (e) { fail(e); } };
  const perms = async () => { if (Platform.OS !== 'android') return; const P = PermissionsAndroid.PERMISSIONS, need = [P.READ_PHONE_STATE, P.READ_CALL_LOG, P.CALL_PHONE, ...(Number(Platform.Version) >= 33 ? [P.POST_NOTIFICATIONS] : [])]; const r = await PermissionsAndroid.requestMultiple(need); setAllowed(r[P.READ_PHONE_STATE] === 'granted' && r[P.READ_CALL_LOG] === 'granted'); };

  useEffect(() => {
    perms(); refresh(); start();
    const off = onLive((e) => {
      if (e.type === 'offline') return setOnline(false);
      if (e.type === 'hello') { setOnline(true); refresh(); }
      if (e.type === 'active') { setActive(e.active); if (e.active?.leads?.length) { setLead((l) => e.active.leads.find((x: Lead) => x.id === l?.id) ?? e.active.leads[0]); if (e.active.stage === 'ringing') { setTab('call'); Vibration.vibrate(60); } } }
      if (e.type === 'lead') { setLead((l) => (l?.id === e.lead.id ? e.lead : l)); setRows((r) => r.map((l) => (l.id === e.lead.id ? e.lead : l))); if (e.lead.id.startsWith('new-')) { if (idx.current) clearTimeout(idx.current); idx.current = setTimeout(() => setCaller((c) => { saveIndex(c); return c; }), 800); } }
      if (e.type === 'messages') { const id = leadId.current; if (id && e.ids.includes(id)) api<Lead>('GET', 'lead', { id }).then(setLead).catch(() => {}); }
      if (e.type === 'stats') { setBoot((b) => (b ? { ...b, stats: e.stats } : b)); missed(); }
      if (e.type === 'settings' || e.type === 'reload') refresh();
      if (e.type === 'dial') { setTab('call'); setTimeout(() => setDialing(Date.now()), 60); }
    });
    // Coming back from the dial pad or WhatsApp.
    const st = AppState.addEventListener('change', (s) => { if (s === 'active') { start(); refresh(); } });
    return () => { off(); st.remove(); stop(); };
  }, []);
  useEffect(() => { if (caller) saveIndex(caller).catch(() => {}); }, [caller]);
  const load = useCallback(() => { if (caller) api('GET', 'leads', q.trim() ? { q: q.trim(), size: 60 } : { caller, queue, size: 100 }).then((r) => { setRows(r.items); setTotal(r.total); }).catch(fail); }, [caller, queue, q]);
  useEffect(() => { const t = setTimeout(load, q ? 220 : 0); return () => clearTimeout(t); }, [load]);
  const next = async () => {
    const today = new Date(), d = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    let list = rows; if (q) { setQ(''); list = (await api('GET', 'leads', { caller, queue, size: 100 })).items; }
    const at = list.findIndex((l) => l.id === lead?.id), n = list.slice(at + 1).find((l) => l.last !== d || queue !== 'dnp'); if (n) open(n.id); else { load(); setTab('leads'); }
  };
  if (!boot) return <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 14 }}>{err ? <><T bold color={C.bad}>{err}</T><Btn label="Try again" onPress={refresh} /><Btn label="Disconnect this phone" onPress={() => leave()} /></> : <ActivityIndicator />}</View>;
  if (!conn.desk) return <ScrollView contentContainerStyle={{ padding: 24, gap: 14, flexGrow: 1, justifyContent: 'center' }}><T size={24} bold>Whose phone is this?</T><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{boot.callers.map((c) => <Btn key={c.name} label={c.name} onPress={async () => { stop(); const n = { ...conn, desk: c.name }; await useConnection(n); setConn(n); setCaller(c.name); refresh(); start(); }} />)}</View></ScrollView>;
  const s = boot.stats, ringing = active?.stage === 'ringing', at = rows.findIndex((l) => l.id === lead?.id), several = active && active.leads.length > 1 && active.dir === 'in' ? active.leads : null;
  const Row = ({ l }: { l: Lead }) => <Pressable accessibilityRole="button" onPress={() => open(l.id)} android_ripple={{ color: '#0001' }} style={{ paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderColor: C.line, backgroundColor: l.id === lead?.id ? '#e8edfd' : C.card, gap: 3 }}><T bold size={17}>{l.college}</T><T size={14} color={C.soft}>{[l.contact, l.phones[0] && spaced(l.phones[0].n, l.phones[0].kind), `${l.caller} ${l.row || ''}`.trim()].filter(Boolean).join(' · ')}</T>{!!q && <Tag s={l.status} />}</Pressable>;
  return <>
    <View style={{ backgroundColor: C.side, paddingHorizontal: 16, paddingVertical: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><T bold color="#fff" size={18}>Campus Caller</T><View style={[S.row, { gap: 7 }]}><View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: online ? '#4fd39b' : '#f08a8f' }} /><T size={14} color="#dfe5f5">{online ? `${conn.desk}, connected` : 'Reconnecting'}</T></View></View>
    {ringing && <View accessibilityRole="alert" style={{ backgroundColor: C.ring, padding: 14 }}><T bold size={19} color="#241900">Incoming call from {spaced(active!.number ?? '')}</T><T color="#241900">{active!.leads.length > 1 ? `Matches ${active!.leads.length} leads. Pick one below.` : active!.leads[0]?.college}</T></View>}
    {!!err && <View style={{ backgroundColor: C.badbg, padding: 12 }}><T color={C.bad} bold>{err}</T></View>}
    {!allowed && <View style={{ backgroundColor: C.waitbg, padding: 12, gap: 8 }}><T color="#5d3900">Allow phone and call history so calls from leads can be recognised.</T><Btn label="Allow" onPress={perms} /></View>}
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1, display: tab === 'call' ? 'flex' : 'none' }}>{lead ? <>{several && <ScrollView horizontal style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, padding: 12 }}>{several.map((l) => <Btn key={l.id} label={l.college.slice(0, 34)} sub={`${l.caller} ${l.row || ''}`} bg={l.id === lead.id ? C.ink : C.card} color={l.id === lead.id ? '#fff' : C.ink} onPress={() => setLead(l)} />)}</ScrollView>}<CallScreen lead={lead} active={active} boot={boot} direct={!!conn.direct} onNext={next} dialing={dialing} onDialed={() => setDialing(0)} place={at >= 0 && !q ? `${NAMES[queue]}, ${at + 1} of ${num(total)}` : ''} /></> : <View style={{ flex: 1, justifyContent: 'center', padding: 28, gap: 14 }}><T size={24} bold>Ready to call</T><T color={C.soft}>{num(total)} {NAMES[queue]} leads in {caller}'s sheet.</T><Btn big label="Start calling" bg={C.call} color="#fff" disabled={!rows.length} onPress={() => open(rows[0].id)} /><Btn label="Choose another list" onPress={() => setTab('leads')} /></View>}</View>
      {tab === 'leads' && <><View style={{ padding: 12, gap: 10 }}><TextInput style={S.input} value={q} onChangeText={setQ} placeholder="Search number, college or person" placeholderTextColor="#76819a" autoCorrect={false} accessibilityLabel="Search" />{!q && <Seg items={QUEUES} value={queue} onChange={setQueue} />}<T size={14} color={C.soft}>{num(total)} leads{q ? ' in all sheets' : ` in ${caller}'s sheet`}</T></View><FlatList data={rows} keyExtractor={(l) => l.id} renderItem={({ item }) => <Row l={item} />} keyboardShouldPersistTaps="handled" ListEmptyComponent={<T color={C.soft} style={{ padding: 16 }}>Nothing here.</T>} /></>}
      {tab === 'back' && <FlatList data={back} keyExtractor={(c) => c.id} contentContainerStyle={{ padding: 12, gap: 10 }} ListEmptyComponent={<T color={C.soft} style={{ padding: 8 }}>No missed calls from your leads.</T>} renderItem={({ item: c }) => <View style={[S.card, { gap: 10 }]}><View><T bold size={17}>{c.lead?.college ?? 'Unknown'}</T><T size={14} color={C.soft}>{spaced(c.number)} · missed {clock(c.at)}</T></View><View style={S.row}><Btn style={{ flex: 1 }} label="Open and call" bg={C.call} color="#fff" onPress={() => open(c.leadId, c.number)} /><Btn label="Remove" onPress={() => api('POST', 'done-callback', { number: c.number }).then(missed).catch(fail)} /></View></View>} />}
      {tab === 'today' && <ScrollView contentContainerStyle={{ padding: 16, gap: 16 }}><T size={24} bold>Today</T><View style={{ flexDirection: 'row', flexWrap: 'wrap', borderTopWidth: 1, borderColor: C.line }}>{([['Dialed', num(s.dialed)], ['Connected', num(s.connected)], ['Interested', num(s.interested)], ['Talk time', mins(s.talk)], ['Emails sent', num(s.emails)], ['WhatsApp sent', num(s.whatsapp)]] as const).map(([k, v]) => <View key={k} style={{ width: '50%', paddingVertical: 12, borderBottomWidth: 1, borderColor: C.line }}><T size={14} color={C.soft}>{k}</T><T size={28} bold>{v}</T></View>)}</View>
        <T bold size={18}>Whose sheet</T><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{boot.callers.map((c) => <Btn key={c.name} label={c.name} style={{ minHeight: 42, borderRadius: 21 }} bg={c.name === caller ? C.ink : C.card} color={c.name === caller ? '#fff' : C.ink} onPress={() => setCaller(c.name)} />)}</View>
        {!!CallMonitor && <View style={[S.row, { justifyContent: 'space-between' }]}><View style={{ flex: 1 }}><T bold>Call straight away</T><T size={14} color={C.soft}>Off: the number opens in the dial pad first.</T></View><Switch value={!!conn.direct} onValueChange={(v) => { const c = { ...conn, direct: v }; useConnection(c); setConn(c); }} /></View>}
        {!CallMonitor && <T size={14} color={C.soft}>Calls coming in are recognised only in the installed app, not in the browser.</T>}<Btn label="Disconnect this phone" onPress={() => leave()} /></ScrollView>}
    </View>
    <View style={{ flexDirection: 'row', borderTopWidth: 1, borderColor: C.line, backgroundColor: C.card }}>{([['call', 'Call'], ['leads', 'Leads'], ['back', back.length ? `Call back ${back.length}` : 'Call back'], ['today', 'Today']] as const).map(([k, n]) => <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} onPress={() => setTab(k)} style={{ flex: 1, minHeight: 54, alignItems: 'center', justifyContent: 'center', borderTopWidth: 3, borderColor: tab === k ? C.key : 'transparent' }}><T size={15} bold={tab === k} color={tab === k ? C.key : k === 'back' && back.length ? C.wait : C.soft}>{n}</T></Pressable>)}</View>
  </>;
}
