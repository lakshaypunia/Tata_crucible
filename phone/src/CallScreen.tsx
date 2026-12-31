import React, { useEffect, useRef, useState, type RefObject } from 'react';
import { Animated, KeyboardAvoidingView, Linking, Pressable, ScrollView, TextInput, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import Check from 'lucide-react-native/icons/check';
import ChevronLeft from 'lucide-react-native/icons/chevron-left';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import Copy from 'lucide-react-native/icons/copy';
import Flame from 'lucide-react-native/icons/flame';
import Mail from 'lucide-react-native/icons/mail';
import MessageCircle from 'lucide-react-native/icons/message-circle';
import Note from 'lucide-react-native/icons/message-square-text';
import Phone from 'lucide-react-native/icons/phone';
import PhoneMissed from 'lucide-react-native/icons/phone-missed';
import PhoneOff from 'lucide-react-native/icons/phone-off';
import ThumbsDown from 'lucide-react-native/icons/thumbs-down';
import ThumbsUp from 'lucide-react-native/icons/thumbs-up';
import CallMonitor from '../modules/call-monitor';
import { api, type Active, type Boot, type Lead } from './live';
import { Btn, C, Chip, F, NAME, Round, S, T, TONE, Tag, Tile, clock, mins, nice, num, spaced, today } from './ui';

const QUICK = ['Busy in a meeting', 'Call after some time', 'Exams going on', 'Will share again', 'Asked for details on email'];
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const LATER: [string, () => Date][] = [['In 1 hour', () => new Date(Date.now() + 36e5)], ['In 3 hours', () => new Date(Date.now() + 108e5)], ['Tomorrow 11 am', () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(11, 0, 0, 0); return d; }]];
const ANSWERS = ['Interested', 'High Intent College', 'Not Interested', 'Others'];
const STATE: Record<string, [string, string, string]> = { connected: ['Connected', C.good, C.goodBg], dnp: ['DNP', C.wait, C.waitBg], invalid: ['Invalid', C.bad, C.badBg] };
type Phase = 'ready' | 'called' | 'result' | 'done';
const phaseOf = (l: Lead): Phase => (l.last === today() && l.phones.some((p) => p.state === 'connected') ? (ANSWERS.includes(l.status) ? 'done' : 'result') : 'ready');

type Props = { lead: Lead; active: Active; boot: Boot; direct: boolean; person: string; online: boolean; place: string; hasPrev: boolean; onPrev: () => void; onNext: (note?: string) => void; dialing: number; onDialed: () => void; stepBack: RefObject<(() => boolean) | null>; goBack: () => void; pick: (l: Lead) => void; top: number };
export default function CallScreen({ lead: l, active, boot, direct, person, online, place, hasPrev, onPrev, onNext, dialing, onDialed, stepBack, goBack, pick, top }: Props) {
  const mine = active?.leads?.some((x) => x.id === l.id) ? active : null, first = l.phones.find((p) => !p.state)?.n ?? l.phones.find((p) => p.state !== 'invalid')?.n ?? l.phones[0]?.n ?? '';
  const [phase, setPhase] = useState<Phase>(phaseOf(l)), [cur, setCur] = useState(first), [note, setNote] = useState(l.comment), [later, setLater] = useState(-1), [err, setErr] = useState(''), [say, setSay] = useState(''), [busy, setBusy] = useState('');
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  useEffect(() => { setPhase(phaseOf(l)); setNote(l.comment); setLater(-1); setErr(''); setSay(''); setCur(mine?.number && l.phones.some((p) => p.n === mine.number) ? mine.number : first); scroll.current?.scrollTo({ y: 0, animated: false }); }, [l.id]);
  // Follow calls that start from the laptop or come in.
  useEffect(() => {
    if (!mine) return; if (mine.number && l.phones.some((p) => p.n === mine.number)) setCur(mine.number);
    if (mine.stage === 'ended' && phase !== 'done') setPhase(mine.dir === 'in' && mine.duration ? 'result' : phase === 'result' ? 'result' : 'called');
    if (mine.stage === 'calling' || mine.stage === 'ringing') setPhase('called');
  }, [mine?.at]);
  const p = l.phones.find((x) => x.n === cur), run = async (k: string, f: () => Promise<void>) => { setErr(''); setBusy(k); try { await f(); } catch (e: any) { setErr(e.message); scroll.current?.scrollToEnd({ animated: true }); } setBusy(''); };

  const call = () => run('call', async () => {
    const r = await api('POST', 'start', { id: l.id, number: cur }); setPhase('called'); setSay(''); CallMonitor?.expectCall(r.call);
    if (direct && CallMonitor) CallMonitor.callDirect(r.call); else await Linking.openURL(`tel:${r.call}`);
  });
  useEffect(() => { if (dialing) { onDialed(); call(); } }, [dialing]);
  const mark = (state: string, n = cur) => run(state || 'undo', async () => {
    const r = await api('POST', 'number', { id: l.id, number: n, state });
    if (!state) { setCur(n); setPhase('ready'); return setSay(''); }
    if (state === 'connected') return setPhase('result');
    if (r.next) { setCur(r.next); setPhase('ready'); setSay(`${spaced(n)} marked ${STATE[state][0]}. Try the next number.`); } else onNext(`${l.college} marked ${STATE[state][0]}`);
  });
  const result = (status: string) => run(status, async () => { await api('POST', 'result', { id: l.id, status, comment: note.trim(), callLater: later < 0 ? '' : iso(LATER[later][1]()) }); setPhase('done'); setSay(''); });
  const send = (channel: 'email' | 'whatsapp') => run(channel, async () => {
    const m = await api('GET', 'compose', { id: l.id, channel }); if (m.problems.length) throw new Error(m.problems.join('. ') + '.');
    await Linking.openURL(channel === 'email' ? `mailto:${m.to}?subject=${encodeURIComponent(m.subject)}&body=${encodeURIComponent(m.body)}` : `https://wa.me/91${m.to}?text=${encodeURIComponent(m.body)}`);
    await api('POST', 'messages', { ids: [l.id], channel, state: 'opened', tpl: m.tpl });
  });
  const copy = () => run('copy', async () => { const m = await api('GET', 'compose', { id: l.id, channel: 'whatsapp' }); await Clipboard.setStringAsync(m.student); setSay('Student message copied. Paste it in the same chat.'); });
  const sent = (channel: string) => run('sent' + channel, () => api('POST', 'messages', { ids: [l.id], channel, state: 'sent' }));

  // One step back inside this lead. The phone's own back button uses this too.
  stepBack.current = () => { if (phase === 'ready') return false; setErr(''); setSay(''); setPhase(phase === 'done' ? 'result' : phase === 'result' ? 'called' : 'ready'); return true; };

  const stage = mine?.stage === 'ringing' ? 'ringing' : phase === 'called' && mine?.stage === 'calling' ? 'calling' : 'idle';
  const tint = useRef(new Animated.Value(0)).current, to = stage === 'calling' ? 1 : stage === 'ringing' ? 2 : 0;
  useEffect(() => { Animated.timing(tint, { toValue: to, duration: 260, useNativeDriver: false }).start(); }, [to]);
  const heroBg = tint.interpolate({ inputRange: [0, 1, 2], outputRange: [C.blue, C.call, C.amber] }), on = stage === 'ringing' ? '#2b1c00' : '#ffffff', onSoft = stage === 'ringing' ? '#4d3500' : '#dfe6ff', wash = stage === 'ringing' ? '#ffffff55' : '#ffffff22';
  const talk = mine?.stage === 'ended' ? mine.duration : undefined, x = l.strength ? (l.strength * (l.reg && l.reg >= l.strength * 0.25 ? Math.max(boot.settings.expectedPct, 40) : boot.settings.expectedPct)) / 100 : 0, exp = !x ? null : x >= 500 ? Math.round(x / 50) * 50 : Math.round(x / 10) * 10;
  const facts = ([['Registered', l.reg], ['Last year', l.regLast], ['Students', l.strengthOk ? l.strength : null], ['Expected', l.strengthOk ? exp : null]] as [string, number | null][]).filter(([, v]) => v != null);
  const several = active && active.leads.length > 1 && active.dir === 'in' ? active.leads : null, hot = l.status === 'Interested' || l.status === 'High Intent College';
  const line = stage === 'ringing' ? `Incoming call from ${spaced(active!.number ?? '')}` : stage === 'calling' ? `Calling ${spaced(cur, p?.kind)}` : place;

  return <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: C.card }}>
    <Animated.View style={{ backgroundColor: heroBg, paddingTop: top + 10, paddingHorizontal: 20, paddingBottom: 44 }}>
      <View style={[S.row, { justifyContent: 'space-between', minHeight: 44 }]}>
        <View style={[S.row, { flex: 1 }]}>{(phase !== 'ready' || hasPrev) && <Round label={phase === 'ready' ? 'Previous lead' : 'Go back a step'} icon={ArrowLeft} size={42} bg={wash} color={on} onPress={goBack} />}<T w="s" size={15} color={onSoft} lines={1} live style={{ flex: 1 }}>{line}</T></View>
        <View style={[S.row, { gap: 7 }]}><View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: online ? '#5ff0b0' : '#ffb1b8' }} /><T w="s" size={15} color={on}>{online ? person : 'Reconnecting'}</T></View>
      </View>
      <T w="x" size={phase === 'result' ? 24 : l.college.length > 46 ? 25 : l.college.length > 28 ? 29 : 33} color={on} lines={phase === 'result' ? 2 : 4} style={{ marginTop: 14 }}>{l.college}</T>
      {!!l.contact && phase !== 'result' && <T w="b" size={18} color={on} style={{ marginTop: 10 }}>{l.contact}</T>}
      {!!(l.desig || l.city || l.state) && phase !== 'result' && <T size={15} color={onSoft}>{[nice(l.desig), [nice(l.city), nice(l.state)].filter(Boolean).join(', ')].filter(Boolean).join('\n')}</T>}
      {facts.length > 0 && phase !== 'result' && <View style={{ flexDirection: 'row', marginTop: 18, gap: 22, flexWrap: 'wrap' }}>{facts.map(([k, v]) => <View key={k}><T w="x" size={22} color={on}>{num(v)}</T><T size={13} color={onSoft}>{k}</T></View>)}</View>}
    </Animated.View>
    <View style={{ flex: 1, backgroundColor: C.card, borderTopLeftRadius: 28, borderTopRightRadius: 28, marginTop: -26, overflow: 'hidden' }}>
      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, gap: 14 }}>
        {several && <View style={{ gap: 8 }}><T w="b">This number is on {several.length} leads. Which one?</T>{several.map((s) => <Pressable key={s.id} accessibilityRole="button" accessibilityState={{ selected: s.id === l.id }} onPress={() => pick(s)} style={{ borderRadius: 18, padding: 14, backgroundColor: s.id === l.id ? C.blueBg : C.paper }}><T w="b" size={15} color={s.id === l.id ? C.blueDeep : C.ink}>{s.college}</T><T size={13} color={C.soft}>{s.caller}'s sheet{s.row ? `, row ${s.row}` : ''}</T></Pressable>)}</View>}
        {(phase === 'ready' || phase === 'called') && <>
          <View style={{ gap: 4 }}>{l.phones.map((x) => { const st = STATE[x.state], sel = x.n === cur; return <Pressable key={x.n} accessibilityRole="radio" accessibilityState={{ checked: sel }} onPress={() => { setCur(x.n); setPhase('ready'); }} style={[S.row, { minHeight: 60, borderRadius: 20, paddingHorizontal: 16, backgroundColor: sel ? C.blueBg : 'transparent' }]}>
            <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: sel ? 7 : 2, borderColor: sel ? C.blue : '#b9c1d4', backgroundColor: C.card }} />
            <View style={{ flex: 1 }}><T w={sel ? 'x' : 's'} size={sel ? 22 : 18}>{spaced(x.n, x.kind)}</T>{x.kind === 'landline' && <T size={13} color={C.soft}>Landline</T>}</View>
            {st && <><View style={{ backgroundColor: st[2], borderRadius: 11, paddingHorizontal: 9, paddingVertical: 2 }}><T size={13} w="b" color={st[1]}>{st[0]}</T></View><Pressable accessibilityRole="button" accessibilityLabel={`Undo ${st[0]}`} hitSlop={12} onPress={() => mark('', x.n)}><T w="b" size={14} color={C.blue}>Undo</T></Pressable></>}</Pressable>; })}
            {!l.phones.length && <T color={C.soft}>There is no number in the sheet for this lead.</T>}</View>
          <View style={[S.row, { flexWrap: 'wrap', paddingHorizontal: 4 }]}><T size={15} color={C.soft}>Last result</T><Tag s={l.status} /><T size={15} color={C.soft}>{l.caller}'s sheet{l.row ? `, row ${l.row}` : ''}</T></View>
          {!!l.comment && <View style={{ backgroundColor: C.paper, borderRadius: 18, padding: 14 }}><T size={15}>{l.comment}</T></View>}</>}
        {phase === 'result' && <>
          <TextInput style={[S.input, { minHeight: 84, paddingTop: 13, textAlignVertical: 'top' }]} multiline value={note} onChangeText={setNote} placeholder="Add a comment" placeholderTextColor="#6f7a94" accessibilityLabel="Comment" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{QUICK.map((q) => <Chip key={q} label={q} on={note.toLowerCase().includes(q.toLowerCase())} onPress={() => setNote(note.toLowerCase().includes(q.toLowerCase()) ? note.replace(new RegExp(`(, )?${q}`, 'i'), '').replace(/^, /, '') : note ? `${note}, ${q.toLowerCase()}` : q)} />)}</View>
          <T w="b" size={16} style={{ marginTop: 4 }}>Call again</T><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{LATER.map(([n], i) => <Chip key={n} label={n} on={later === i} onPress={() => setLater(later === i ? -1 : i)} />)}</View></>}
        {phase === 'done' && <>
          <View style={[S.row, { backgroundColor: (TONE[l.status] ?? [C.ink, C.noteBg])[1], borderRadius: 22, padding: 16 }]}><Check size={26} color={(TONE[l.status] ?? [C.ink])[0]} strokeWidth={2.6} /><View style={{ flex: 1 }}><T w="x" size={19} color={(TONE[l.status] ?? [C.ink])[0]} live>Saved as {NAME[l.status] ?? l.status}</T>{!!l.comment && <T size={15}>{l.comment}</T>}{!!l.callLater && <T size={15}>Call again {new Date(l.callLater).toDateString() === new Date().toDateString() ? 'today' : 'tomorrow'} at {clock(+new Date(l.callLater))}</T>}</View><Pressable accessibilityRole="button" hitSlop={12} onPress={() => setPhase('result')}><T w="b" color={C.blue}>Change</T></Pressable></View>
          {(['email', 'whatsapp'] as const).map((c) => { const m = l.msg?.[c]; return m ? <View key={c} style={[S.row, { minHeight: 46, paddingHorizontal: 4 }]}>{c === 'email' ? <Mail size={20} color={C.soft} /> : <MessageCircle size={20} color={C.soft} />}<T style={{ flex: 1 }}>{c === 'email' ? 'Email' : 'WhatsApp'} {m.state}</T>{m.state === 'opened' ? <Btn label="Mark as sent" bg={C.blueBg} color={C.blueDeep} onPress={() => sent(c)} busy={busy === 'sent' + c} style={{ minHeight: 42 }} /> : <Check size={20} color={C.good} strokeWidth={2.6} />}</View> : null; })}
          {!!l.msg?.whatsapp && <Btn label="Copy student message" icon={Copy} onPress={copy} busy={busy === 'copy'} />}</>}
        {!!say && <T w="s" color={C.good} live>{say}</T>}{!!err && <View style={{ backgroundColor: C.badBg, borderRadius: 18, padding: 14 }}><T w="s" color={C.bad} live>{err}</T></View>}
      </ScrollView>
      <View style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12, gap: 10, borderTopWidth: 1, borderColor: C.line }}>
        {phase === 'ready' && <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 14 }}>
          <Round label="Previous lead" caption="Previous" icon={ChevronLeft} size={58} disabled={!hasPrev} onPress={onPrev} />
          <Btn big style={{ flex: 1, paddingHorizontal: 12 }} icon={Phone} bg={C.call} color="#fff" label={p ? 'Call' : 'No number'} sub={p ? (boot.settings.testMode && l.row ? boot.settings.testPhone ? `Test: ${spaced(boot.settings.testPhone)}` : 'Add a test mobile' : spaced(p.n, p.kind)) : undefined} disabled={!p} busy={busy === 'call'} onPress={call} />
          <Round label="Skip to next lead" caption="Skip" icon={ChevronRight} size={58} onPress={() => onNext()} /></View>}
        {phase === 'called' && <><View style={[S.row, { justifyContent: 'space-between', paddingHorizontal: 4 }]}><T w="x" size={19} live>{stage === 'ringing' ? 'Did you talk?' : talk == null ? 'How did it go?' : talk ? `Talked for ${mins(talk)}` : 'Not picked up'}</T><Pressable accessibilityRole="button" hitSlop={12} onPress={call}><T w="b" color={C.blue}>Call again</T></Pressable></View>
          <View style={S.row}><Tile label="Connected" icon={Check} tone={[C.good, C.goodBg]} on={talk !== 0} busy={busy === 'connected'} onPress={() => mark('connected')} /><Tile label="DNP" icon={PhoneMissed} tone={[C.wait, C.waitBg]} on={talk === 0} busy={busy === 'dnp'} onPress={() => mark('dnp')} /><Tile label="Invalid" icon={PhoneOff} tone={[C.bad, C.badBg]} busy={busy === 'invalid'} onPress={() => mark('invalid')} /></View></>}
        {phase === 'result' && <><View style={S.row}><Tile label="Interested" icon={ThumbsUp} tone={[C.good, C.goodBg]} on busy={busy === 'Interested'} onPress={() => result('Interested')} /><Tile label="High intent" icon={Flame} tone={[C.great, C.greatBg]} on busy={busy === 'High Intent College'} onPress={() => result('High Intent College')} /></View>
          <View style={S.row}><Tile style={{ height: 66 }} label="Not interested" icon={ThumbsDown} tone={[C.bad, C.badBg]} busy={busy === 'Not Interested'} onPress={() => result('Not Interested')} /><Tile style={{ height: 66 }} label="Others" icon={Note} tone={[C.ink, C.noteBg]} busy={busy === 'Others'} onPress={() => (note.trim() ? result('Others') : setErr('Add a comment for Others, or tap one above.'))} /></View></>}
        {phase === 'done' && <><View style={S.row}><Btn style={{ flex: 1 }} label="Email" icon={Mail} bg={hot ? C.blueBg : C.noteBg} color={hot ? C.blueDeep : C.ink} busy={busy === 'email'} onPress={() => send('email')} /><Btn style={{ flex: 1 }} label="WhatsApp" icon={MessageCircle} bg={hot ? C.goodBg : C.noteBg} color={hot ? C.good : C.ink} busy={busy === 'whatsapp'} onPress={() => send('whatsapp')} /></View>
          <View style={[S.row, { gap: 12 }]}><Round label="Previous lead" icon={ChevronLeft} size={58} disabled={!hasPrev} onPress={onPrev} /><Btn big style={{ flex: 1 }} label="Next lead" bg={C.blue} color="#fff" onPress={() => onNext()} /></View></>}
      </View>
    </View>
  </KeyboardAvoidingView>;
}
