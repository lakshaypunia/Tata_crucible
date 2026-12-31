import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import CallMonitor from '../modules/call-monitor';

export type Phone = { n: string; kind: string; state: string };
export type Msg = { state: string; forDate: string; at: number };
export type Lead = { id: string; caller: string; row: number; college: string; raw: string; nameState: string; state: string; city: string; contact: string; desig: string; phones: Phone[]; emails: string[]; status: string; comment: string; last: string; reg: number | null; regLast: number | null; strength: number | null; strengthOk: boolean; callLater?: string; msg: { email?: Msg; whatsapp?: Msg } };
export type Active = { stage: string; number: string | null; dir?: string; at: number; duration?: number; leads: Lead[] } | null;
export type Stats = { dialed: number; connected: number; talk: number; interested: number; dnp: number; emails: number; whatsapp: number; missed: number };
export type Callback = { id: string; leadId: string; number: string; at: number; lead: Lead | null };
export type Boot = { settings: { me: string; testMode: boolean; testPhone: string; testEmail: string; expectedPct: number }; callers: { name: string; count: number }[]; stats: Stats; active: Active };
export type Saved = { url: string; pair: string; desk?: string; direct?: boolean };
export type Live = { type: string; [k: string]: any };

let conn: Saved | null = null;
export const connection = () => conn;
export async function loadSaved(): Promise<Saved | null> {
  if (Platform.OS === 'web') {
    const code = new URLSearchParams(location.search).get('pair'), desk = new URLSearchParams(location.search).get('desk') ?? '';
    if (code) { await AsyncStorage.setItem('conn', JSON.stringify({ url: location.origin, pair: code, desk })); history.replaceState(null, '', location.pathname); }
  }
  const s = await AsyncStorage.getItem('conn'); return s ? JSON.parse(s) : null;
}
export async function useConnection(c: Saved | null): Promise<Saved | null> {
  // "Call straight away" belongs to the phone, so scanning a new code must not switch it off.
  if (c) { if (c.direct === undefined) c = { ...c, direct: (await AsyncStorage.getItem('direct')) === '1' }; else await AsyncStorage.setItem('direct', c.direct ? '1' : '0'); }
  conn = c; if (c) { await AsyncStorage.setItem('conn', JSON.stringify(c)); CallMonitor?.configure(c.url, c.pair, c.desk ?? ''); } else { stop(); await AsyncStorage.removeItem('conn'); }
  return c;
}
export async function api<T = any>(method: string, path: string, data?: Record<string, any>): Promise<T> {
  if (!conn) throw new Error('Connect to the laptop first');
  const get = method === 'GET', q = get && data ? '?' + Object.entries(data).filter(([, v]) => v !== '' && v != null).map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join('&') : '';
  const stopper = new AbortController(), t = setTimeout(() => stopper.abort(), 70000);
  try {
    const r = await fetch(`${conn.url}/api/${path}${q}`, { method, signal: stopper.signal, headers: { 'x-pair': conn.pair, 'x-desk': encodeURIComponent(conn.desk ?? ''), ...(get ? {} : { 'content-type': 'application/json' }) }, body: get ? undefined : JSON.stringify(data ?? {}) });
    const j = await r.json(); if (!r.ok) throw new Error(j.error ?? 'Something went wrong'); return j;
  } catch (e: any) { if (e.name === 'AbortError' || e instanceof TypeError) throw new Error('The dashboard did not answer. Check the internet or Wi-Fi, wait a minute and try again.'); throw e; } finally { clearTimeout(t); }
}

const subs = new Set<(e: Live) => void>();
let sock: WebSocket | null = null, again: ReturnType<typeof setTimeout> | null = null;
export const onLive = (f: (e: Live) => void) => { subs.add(f); return () => { subs.delete(f); }; };
const tell = (e: Live) => subs.forEach((f) => f(e));
export function stop() { if (again) clearTimeout(again); again = null; const s = sock; sock = null; s?.close(); }
export function start() {
  if (!conn || (sock && sock.readyState <= 1)) return;
  if (again) clearTimeout(again);
  const s = (sock = new WebSocket(`${conn.url.replace(/^http/, 'ws')}/live?role=phone&pair=${conn.pair}&desk=${encodeURIComponent(conn.desk ?? '')}`));
  s.onmessage = (m) => tell(JSON.parse(String(m.data)));
  s.onclose = () => { if (sock !== s) return; sock = null; tell({ type: 'offline' }); again = setTimeout(start, 1200); };
}
/** Reads the address and code out of the QR on the dashboard. */
export function readCode(text: string): Saved | null {
  const t = text.trim(), m = /^(https?:\/\/[^/?#]+).*[?&]pair=([\da-f]{6,64})/.exec(t), d = /[?&]desk=([^&#]*)/.exec(t); return m ? { url: m[1], pair: m[2], desk: d ? decodeURIComponent(d[1]) : '' } : null;
}
