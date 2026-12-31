"use client";
import { useEffect, useRef } from "react";
import { gmailUrl } from "@/lib/compose.mjs";
export type Phone = { n: string; kind: string; state: string };
export type Msg = { state: "opened" | "sent" | "scheduled"; forDate: string; at: number };
export type Lead = { id: string; caller: string; row: number; college: string; raw: string; nameState: "ok" | "fixed" | "check"; suggest: string; state: string; city: string; contact: string; desig: string; phones: Phone[]; emails: string[]; status: string; follow?: string; comment: string; last: string; reg: number | null; regLast: number | null; strength: number | null; strengthOk: boolean; strengthFrom: string; callLater?: string; source?: string; msg: { email?: Msg; whatsapp?: Msg }; calls?: Call[] };
export type Call = { id: string; leadId: string; number: string; dir: "in" | "out"; at: number; duration: number | null; outcome: string; result?: string; by: string; college?: string; lead?: Lead | null };
export type Active = { stage: string; number: string | null; dir?: string; at: number; duration?: number; leads: Lead[] } | null;
export type Stats = { dialed: number; connected: number; talk: number; interested: number; dnp: number; emails: number; whatsapp: number; missed: number; scheduled: number };
export type Settings = { me: string; testMode: boolean; testEmail: string; testPhone: string; gmailAccount: string; lastDate: string; targetDate: string; expectedPct: number; signature: string; callers: Record<string, { link: string }>; templates: any };
export type Boot = { settings: Settings; callers: { name: string; link: string; count: number }[]; stats: Stats; active: Active; phones: number; total: number; names: { ok: number; fixed: number; check: number; suggest: number } };
export type Net = { hosted: boolean; saved: boolean; key: string; addresses: { name: string; url: string }[] };
export type Live = { type: string; [k: string]: any };

// The person using this browser.
export const desk = () => { try { return localStorage.getItem("desk") ?? ""; } catch { return ""; } };
export const setDesk = (n: string) => { try { localStorage.setItem("desk", n); } catch {} location.reload(); };
export async function api<T = any>(method: string, path: string, data?: Record<string, any>): Promise<T> {
  const get = method === "GET", q = get && data ? "?" + new URLSearchParams(Object.entries(data).filter(([, v]) => v !== "" && v != null).map(([k, v]) => [k, String(v)])) : "";
  const r = await fetch(`/api/${path}${q}`, { method, headers: { "x-desk": encodeURIComponent(desk()), ...(get ? {} : { "content-type": "application/json" }) }, body: get ? undefined : JSON.stringify(data ?? {}) });
  if (r.status === 401) location.reload(); const j = await r.json(); if (!r.ok) throw new Error(j.error ?? "Something went wrong"); return j;
}
const subs = new Set<(e: Live) => void>(); let sock: WebSocket | null = null;
export function startLive() {
  if (sock) return; const open = () => {
    sock = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/live?role=screen&desk=${encodeURIComponent(desk())}`);
    sock.onmessage = (m) => { const e = JSON.parse(m.data); subs.forEach((f) => f(e)); };
    sock.onclose = () => { subs.forEach((f) => f({ type: "offline" })); setTimeout(open, 1000); };
  }; open();
}
export function useLive(fn: (e: Live) => void) { const r = useRef(fn); r.current = fn; useEffect(() => { const f = (e: Live) => r.current(e); subs.add(f); return () => { subs.delete(f); }; }, []); }
/** A phone-sized screen, where the list and the details take turns. */
export const small = () => typeof window !== "undefined" && matchMedia("(max-width: 820px)").matches;
/** A real phone or tablet. It opens the email app, because phones cannot open filled-in Gmail tabs. */
export const touch = () => typeof window !== "undefined" && matchMedia("(pointer: coarse) and (hover: none)").matches;
export function openMail(m: { to: string; subject?: string; body: string }, account: string) {
  if (!touch()) return !!window.open(gmailUrl(m, account), "_blank");
  location.href = `mailto:${m.to}?subject=${encodeURIComponent(m.subject ?? "")}&body=${encodeURIComponent(m.body)}`; return true;
}
/** Lets the phone's back button close a full-screen panel. Returns the function for its on-screen back button. */
export function useBack(open: boolean, close: () => void) {
  const mine = useRef(false), shut = useRef(close); shut.current = close;
  useEffect(() => { if (open && small() && !mine.current) { mine.current = true; history.pushState({ panel: 1 }, ""); } if (!open && mine.current) { mine.current = false; if (history.state?.panel) history.back(); } }, [open]);
  useEffect(() => { const f = () => { if (mine.current) { mine.current = false; shut.current(); } }; addEventListener("popstate", f); return () => removeEventListener("popstate", f); }, []);
}
export const spaced = (n: string, kind?: string) => (kind !== "landline" && /^[6-9]/.test(n) ? `${n.slice(0, 5)} ${n.slice(5)}` : `0${n.slice(0, 3)} ${n.slice(3)}`);
export const mins = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m` : s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`);
export const shortDay = (iso: string) => (iso ? new Date(iso.length > 10 ? iso : iso + "T00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "");
export const clock = (t: number) => new Date(t).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
export const nice = (t: string) => (t && t.length > 4 && t === t.toUpperCase() ? t.toLowerCase().replace(/(^|[\s,./(-])([a-z])/g, (_, a, b) => a + b.toUpperCase()) : t);
export const num = (n: number | null | undefined) => (n == null ? "–" : n.toLocaleString("en-IN"));
export const TONE: Record<string, string> = { Interested: "good", "High Intent College": "great", "Not Interested": "bad", Others: "note", "DNP/Call later": "wait", Invalid: "bad", "Not the Right POC": "note" };
