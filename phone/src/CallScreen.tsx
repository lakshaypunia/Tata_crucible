import React, { useEffect, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import CallMonitor from '../modules/call-monitor';
import { api, type Active, type Boot, type Lead } from './live';
import { Btn, C, S, T, Tag, clock, mins, num, spaced } from './ui';

const QUICK = ['Busy in a meeting', 'Call after some time', 'Exams going on', 'Will share again', 'Asked for details on email'];
const inHours = (h: number) => iso(new Date(Date.now() + h * 36e5)), tomorrow = () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(11, 0, 0, 0); return iso(d); };
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const LATER: [string, () => string][] = [['In 1 hour', () => inHours(1)], ['In 3 hours', () => inHours(3)], ['Tomorrow 11 am', tomorrow]];
type Phase = 'ready' | 'called' | 'result' | 'done';

export default function CallScreen({ lead: l, active, boot, direct, onNext, place, dialing, onDialed }: { lead: Lead; active: Active; boot: Boot; direct: boolean; onNext: () => void; place: string; dialing: number; onDialed: () => void }) {
  const mine = active?.leads?.some((x) => x.id === l.id) ? active : null;
  const [phase, setPhase] = useState<Phase>('ready'), [cur, setCur] = useState(''), [note, setNote] = useState(l.comment), [later, setLater] = useState(''), [err, setErr] = useState(''), [say, setSay] = useState(''), [busy, setBusy] = useState('');
  const first = l.phones.find((p) => !p.state)?.n ?? l.phones.find((p) => p.state !== 'invalid')?.n ?? '';
  useEffect(() => { setPhase('ready'); setNote(l.comment); setLater(''); setErr(''); setSay(''); setCur(mine?.number && l.phones.some((p) => p.n === mine.number) ? mine.number : first); }, [l.id]);
  // Follow calls that start from the laptop or come in.
  useEffect(() => { if (!mine) return; if (mine.number && l.phones.some((p) => p.n === mine.number)) setCur(mine.number); if (mine.stage === 'ended' && phase !== 'done') setPhase(mine.dir === 'in' && mine.duration ? 'result' : phase === 'result' ? 'result' : 'called'); if ((mine.stage === 'calling' || mine.stage === 'ringing') && phase !== 'result') setPhase('called'); }, [mine?.at]);
  const p = l.phones.find((x) => x.n === cur), run = async (k: string, f: () => Promise<void>) => { setErr(''); setBusy(k); try { await f(); } catch (e: any) { setErr(e.message); } setBusy(''); };

  const call = () => run('call', async () => {
    const r = await api('POST', 'start', { id: l.id, number: cur }); setPhase('called'); setSay(''); CallMonitor?.expectCall(r.call);
    if (direct && CallMonitor) CallMonitor.callDirect(r.call); else await Linking.openURL(`tel:${r.call}`);
  });
  useEffect(() => { if (dialing) { onDialed(); call(); } }, [dialing]);
  const mark = (state: string) => run(state, async () => {
    const r = await api('POST', 'number', { id: l.id, number: cur, state });
    if (state === 'connected') return setPhase('result');
    if (r.next) { setCur(r.next); setPhase('ready'); setSay(`Marked ${state === 'dnp' ? 'DNP' : 'invalid'}. Try the next number.`); } else onNext();
  });
  const result = (status: string) => run(status, async () => { await api('POST', 'result', { id: l.id, status, comment: note.trim(), callLater: later }); setPhase('done'); setSay(''); });
  const send = (channel: 'email' | 'whatsapp') => run(channel, async () => {
    const m = await api('GET', 'compose', { id: l.id, channel }); if (m.problems.length) throw new Error(m.problems.join('. ') + '.');
    await Linking.openURL(channel === 'email' ? `mailto:${m.to}?subject=${encodeURIComponent(m.subject)}&body=${encodeURIComponent(m.body)}` : `https://wa.me/91${m.to}?text=${encodeURIComponent(m.body)}`);
    await api('POST', 'messages', { ids: [l.id], channel, state: 'opened', tpl: m.tpl });
  });
  const copy = () => run('copy', async () => { const m = await api('GET', 'compose', { id: l.id, channel: 'whatsapp' }); await Clipboard.setStringAsync(m.student); setSay('Student message copied. Paste it in the same chat.'); });
  const sent = (channel: string) => run('sent' + channel, () => api('POST', 'messages', { ids: [l.id], channel, state: 'sent' }));
  const hot = l.status === 'Interested' || l.status === 'High Intent College', talk = mine?.stage === 'ended' ? mine.duration : undefined, x = l.strength ? (l.strength * (l.reg && l.reg >= l.strength * 0.25 ? Math.max(boot.settings.expectedPct, 40) : boot.settings.expectedPct)) / 100 : 0, exp = !x ? null : x >= 500 ? Math.round(x / 50) * 50 : Math.round(x / 10) * 10;
  const facts: [string, string][] = [['Registered', num(l.reg)], ['Last year', num(l.regLast)], ['Students', l.strengthOk ? num(l.strength) : '–'], ['Expected', l.strengthOk ? num(exp) : '–']];

  return <View style={{ flex: 1 }}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 14 }}>
      <View style={[S.row, { justifyContent: 'space-between' }]}><T size={14} color={C.soft} lines={1} style={{ flex: 1 }}>{place}</T><Tag s={l.status} /></View>
      <View><T size={26} bold>{l.college}</T>{!!(l.contact || l.desig) && <T size={17} style={{ marginTop: 4 }}>{[l.contact, l.desig].filter(Boolean).join(', ')}</T>}<T size={14} color={C.soft}>{[[l.city, l.state].filter(Boolean).join(', '), l.row ? `${l.caller} row ${l.row}` : `Added by ${l.caller}`].filter(Boolean).join(' · ')}</T></View>
      <View style={{ flexDirection: 'row', borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.line, paddingVertical: 10 }}>{facts.map(([k, v]) => <View key={k} style={{ flex: 1 }}><T size={13} color={C.soft}>{k}</T><T size={19} bold>{v}</T></View>)}</View>
      {phase !== 'result' && phase !== 'done' && <View style={{ gap: 8 }}>{l.phones.map((x) => <Pressable key={x.n} accessibilityRole="radio" accessibilityState={{ checked: x.n === cur }} onPress={() => { setCur(x.n); setPhase('ready'); }} style={[S.card, S.row, { paddingVertical: 12, justifyContent: 'space-between' }, x.n === cur && { borderColor: C.key, borderWidth: 2, backgroundColor: '#f3f6ff' }]}><T size={x.n === cur ? 24 : 18} bold>{spaced(x.n, x.kind)}</T><T size={14} bold color={x.state === 'connected' ? C.good : x.state === 'dnp' ? C.wait : x.state === 'invalid' ? C.bad : C.soft}>{x.state === 'dnp' ? 'DNP' : x.state === 'invalid' ? 'Invalid' : x.state === 'connected' ? 'Connected' : x.kind === 'landline' ? 'Landline' : ''}</T></Pressable>)}{!l.phones.length && <T color={C.soft}>No number in the sheet for this lead.</T>}{!!l.comment && <T color={C.soft} size={15}>Last comment: {l.comment}</T>}</View>}
      {phase === 'result' && <View style={{ gap: 10 }}><TextInput style={[S.input, { minHeight: 76, paddingTop: 10, textAlignVertical: 'top' }]} multiline value={note} onChangeText={setNote} placeholder="Comment, saved with the result" placeholderTextColor="#76819a" accessibilityLabel="Comment" />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{QUICK.map((q) => <Btn key={q} label={q} style={{ minHeight: 40, borderRadius: 20 }} onPress={() => setNote(note ? `${note}, ${q.toLowerCase()}` : q)} />)}</View>
        <T size={14} color={C.soft}>Call again</T><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{LATER.map(([n, f]) => { const on = later && later === f(); return <Btn key={n} label={n} bg={on ? C.ink : C.card} color={on ? '#fff' : C.ink} style={{ minHeight: 40, borderRadius: 20 }} onPress={() => setLater(on ? '' : f())} />; })}</View></View>}
      {phase === 'done' && <View style={{ gap: 10 }}><T bold size={18}>Saved as {l.status}</T>{!!l.comment && <T color={C.soft}>{l.comment}</T>}{!!l.callLater && <T color={C.soft}>Call again {new Date(l.callLater).toDateString() === new Date().toDateString() ? 'today' : 'tomorrow'} at {clock(+new Date(l.callLater))}</T>}{(['email', 'whatsapp'] as const).map((c) => l.msg?.[c] ? <View key={c} style={[S.row, { justifyContent: 'space-between' }]}><T>{c === 'email' ? 'Email' : 'WhatsApp'} {l.msg[c]!.state}</T>{l.msg[c]!.state === 'opened' && <Btn label="Mark as sent" onPress={() => sent(c)} busy={busy === 'sent' + c} style={{ minHeight: 40 }} />}</View> : null)}{!!l.msg?.whatsapp && <Btn label="Copy student message" onPress={copy} busy={busy === 'copy'} />}</View>}
      {!!say && <T bold color={C.good}>{say}</T>}{!!err && <T bold color={C.bad}>{err}</T>}
    </ScrollView>
    <View style={{ borderTopWidth: 1, borderColor: C.line, backgroundColor: C.card, padding: 12, gap: 10 }}>
      {phase === 'ready' && <View style={S.row}><Btn big label="Skip" onPress={onNext} /><Btn big style={{ flex: 1 }} bg={C.call} color="#fff" label={p ? `Call ${spaced(p.n, p.kind)}` : 'No number'} sub={boot.settings.testMode && l.row ? `Test mode: rings ${boot.settings.testPhone || 'nobody yet'}` : undefined} disabled={!p} busy={busy === 'call'} onPress={call} /></View>}
      {phase === 'called' && <><View style={[S.row, { justifyContent: 'space-between' }]}><T bold>{mine?.stage === 'ringing' ? 'Incoming call' : talk == null ? 'How did it go?' : talk ? `Talked for ${mins(talk)}` : 'Not picked up'}</T><Pressable accessibilityRole="button" hitSlop={12} onPress={call}><T bold color={C.key}>Call again</T></Pressable></View>
        <View style={S.row}><Btn big style={{ flex: 1.3 }} label="Connected" bg={talk === 0 ? C.card : C.good} color={talk === 0 ? C.good : '#fff'} border={C.good} busy={busy === 'connected'} onPress={() => mark('connected')} /><Btn big style={{ flex: 1 }} label="DNP" bg={talk === 0 ? C.wait : C.card} color={talk === 0 ? '#fff' : C.wait} border={C.wait} busy={busy === 'dnp'} onPress={() => mark('dnp')} /><Btn big style={{ flex: 1 }} label="Invalid" color={C.bad} border={C.bad} busy={busy === 'invalid'} onPress={() => mark('invalid')} /></View></>}
      {phase === 'result' && <><View style={S.row}><Btn big style={{ flex: 1 }} label="Interested" bg={C.good} color="#fff" busy={busy === 'Interested'} onPress={() => result('Interested')} /><Btn big style={{ flex: 1 }} label="High intent" bg={C.great} color="#fff" busy={busy === 'High Intent College'} onPress={() => result('High Intent College')} /></View><View style={S.row}><Btn style={{ flex: 1 }} label="Not interested" color={C.bad} border={C.bad} busy={busy === 'Not Interested'} onPress={() => result('Not Interested')} /><Btn style={{ flex: 1 }} label="Others" busy={busy === 'Others'} onPress={() => (note.trim() ? result('Others') : setErr('Add a comment for Others, or tap one above.'))} /></View></>}
      {phase === 'done' && <><View style={S.row}><Btn style={{ flex: 1 }} label="Send email" bg={hot ? C.key : C.card} color={hot ? '#fff' : C.ink} busy={busy === 'email'} onPress={() => send('email')} /><Btn style={{ flex: 1 }} label="Send WhatsApp" bg={hot ? C.key : C.card} color={hot ? '#fff' : C.ink} busy={busy === 'whatsapp'} onPress={() => send('whatsapp')} /></View><Btn big label="Next lead" bg={C.ink} color="#fff" onPress={onNext} /></>}
    </View>
  </View>;
}
