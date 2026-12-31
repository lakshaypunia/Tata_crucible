import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import PhoneCall from 'lucide-react-native/icons/phone-call';
import QrCode from 'lucide-react-native/icons/qr-code';
import { api, readCode, useConnection, type Saved } from './live';
import { Btn, C, S, T } from './ui';

export default function Connect({ onDone, message, top, bottom }: { onDone: (c: Saved) => void; message?: string; top: number; bottom: number }) {
  const web = Platform.OS === 'web', [addr, setAddr] = useState(web ? location.host : ''), [code, setCode] = useState(''), [err, setErr] = useState(message ?? ''), [busy, setBusy] = useState(false), [scan, setScan] = useState(false), [typing, setTyping] = useState(web), [perm, ask] = useCameraPermissions();
  const go = async (c: Saved) => {
    setBusy(true); setErr(''); setScan(false);
    try { const full = (await useConnection(c))!; await api('GET', 'boot'); onDone(full); } catch (e: any) { await useConnection(null); setErr(e.message); } setBusy(false);
  };
  const manual = () => { const a = addr.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, ''); if (!a) return setErr('Enter the address shown on the dashboard.'); if (code.trim().length < 6) return setErr('Enter the pairing code shown on the dashboard.'); const near = /^(localhost|[\d.]+)(:\d+)?$/.test(a); go({ url: near ? `http://${a.includes(':') ? a : a + ':3000'}` : `https://${a}`, pair: code.trim().toLowerCase() }); };
  const open = async () => { if (!perm?.granted) { const r = await ask(); if (!r.granted) { setTyping(true); return setErr('Allow the camera, or type the address and code instead.'); } } setErr(''); setScan(true); };
  if (scan) return <View style={{ flex: 1, backgroundColor: '#000' }}><CameraView style={{ flex: 1 }} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={({ data }) => { const c = readCode(data); if (c && !busy) go(c); }} /><View style={{ padding: 20, paddingBottom: bottom + 20, gap: 14 }}><T w="b" size={18} color="#fff">Point at the code in Setup on the dashboard</T><Btn label="Cancel" onPress={() => setScan(false)} /></View></View>;
  return <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: C.blue }}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1 }}>
    <View style={{ flex: 1, minHeight: 300, justifyContent: 'flex-end', padding: 26, paddingTop: top + 40, paddingBottom: 34 }}><PhoneCall size={52} color="#fff" strokeWidth={2.2} /><T w="x" size={44} color="#fff" style={{ marginTop: 20, letterSpacing: -1.2 }}>Campus Caller</T><T size={18} color="#dfe6ff" style={{ marginTop: 10 }}>Open Setup on the laptop dashboard and scan the code there.</T></View>
    <View style={{ backgroundColor: C.card, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 22, paddingBottom: bottom + 22, gap: 14 }}>
      {!!err && <View style={{ backgroundColor: C.badBg, borderRadius: 18, padding: 14 }}><T w="s" color={C.bad} live>{err}</T></View>}
      {!web && <Btn big label="Scan code" icon={QrCode} bg={C.blue} color="#fff" onPress={open} busy={busy} />}
      {typing ? <><View style={{ gap: 6 }}><T size={14} w="s" color={C.soft}>Address</T><TextInput style={S.input} value={addr} onChangeText={setAddr} placeholder="your-app.onrender.com" placeholderTextColor="#6f7a94" autoCapitalize="none" autoCorrect={false} accessibilityLabel="Address" /></View>
        <View style={{ gap: 6 }}><T size={14} w="s" color={C.soft}>Pairing code</T><TextInput style={S.input} value={code} onChangeText={setCode} placeholder="Shown under the address" placeholderTextColor="#6f7a94" autoCapitalize="none" autoCorrect={false} accessibilityLabel="Pairing code" /></View>
        <Btn big={web} label="Connect" onPress={manual} busy={busy} bg={web ? C.blue : C.blueBg} color={web ? '#fff' : C.blueDeep} /></> : <Btn label="Type the code instead" bg="transparent" color={C.blueDeep} onPress={() => setTyping(true)} />}
    </View></ScrollView></KeyboardAvoidingView>;
}
