import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { api, readCode, useConnection, type Saved } from './live';
import { Btn, C, S, T } from './ui';

export default function Connect({ onDone, message }: { onDone: (c: Saved) => void; message?: string }) {
  const web = Platform.OS === 'web', [addr, setAddr] = useState(web ? location.host : ''), [code, setCode] = useState(''), [err, setErr] = useState(message ?? ''), [busy, setBusy] = useState(false), [scan, setScan] = useState(false), [perm, ask] = useCameraPermissions();
  const go = async (c: Saved) => {
    setBusy(true); setErr(''); setScan(false);
    try { await useConnection(c); await api('GET', 'boot'); onDone(c); } catch (e: any) { await useConnection(null); setErr(e.message); } setBusy(false);
  };
  const manual = () => { const a = addr.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, ''); if (!a) return setErr('Enter the address shown on the dashboard.'); if (code.trim().length < 6) return setErr('Enter the pairing code shown on the dashboard.'); const near = /^(localhost|[\d.]+)(:\d+)?$/.test(a); go({ url: near ? `http://${a.includes(':') ? a : a + ':3000'}` : `https://${a}`, pair: code.trim().toLowerCase() }); };
  const open = async () => { if (!perm?.granted) { const r = await ask(); if (!r.granted) return setErr('Allow the camera, or type the address and code below.'); } setErr(''); setScan(true); };
  if (scan) return <View style={{ flex: 1, backgroundColor: '#000' }}><CameraView style={{ flex: 1 }} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={({ data }) => { const c = readCode(data); if (c && !busy) go(c); }} /><View style={{ padding: 20, gap: 12 }}><T color="#fff">Point at the code in Setup on the dashboard.</T><Btn label="Cancel" onPress={() => setScan(false)} /></View></View>;
  return <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 22, gap: 16, flexGrow: 1, justifyContent: 'center' }}>
    <View><T size={32} bold>Campus Caller</T><T color={C.soft}>Open Setup on the dashboard and scan the code there.</T></View>
    {!web && <Btn big label="Scan code" bg={C.key} color="#fff" onPress={open} busy={busy} />}
    <View style={{ gap: 6 }}><T size={14} color={C.soft}>Address</T><TextInput style={S.input} value={addr} onChangeText={setAddr} placeholder="your-app.onrender.com" placeholderTextColor="#76819a" autoCapitalize="none" autoCorrect={false} accessibilityLabel="Address" /></View>
    <View style={{ gap: 6 }}><T size={14} color={C.soft}>Pairing code</T><TextInput style={S.input} value={code} onChangeText={setCode} placeholder="Shown under the address" placeholderTextColor="#76819a" autoCapitalize="none" autoCorrect={false} accessibilityLabel="Pairing code" /></View>
    {!!err && <T color={C.bad} bold>{err}</T>}
    <Btn label="Connect" onPress={manual} busy={busy} bg={web ? C.key : C.card} color={web ? '#fff' : C.ink} />
  </ScrollView></KeyboardAvoidingView>;
}
