"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, PhoneCall } from "lucide-react";
import { api, small, spaced, shortDay, useBack, useLive, type Boot, type Lead } from "./api";
import LeadPanel from "./LeadPanel";

const Q = [["dnp", "DNP"], ["new", "Not called"], ["later", "Call later"], ["hot", "Interested"]] as const;
export default function Desk({ boot, go }: { boot: Boot; go: (t: string) => void }) {
  const [caller, setCaller] = useState(boot.settings.me), [q, setQ] = useState("dnp"), [rows, setRows] = useState<Lead[]>([]), [total, setTotal] = useState(0), [pick, setPick] = useState(0), [n, setN] = useState(60), [quick, setQuick] = useState<Lead | null>(null), [full, setFull] = useState(false), a = boot.active;
  const trail = useRef<{ ids: string[]; at: number }>({ ids: [], at: -1 }), spot = useRef(-1);
  // On a phone the list and the lead take turns. A live call brings the lead forward.
  useBack(full, () => setFull(false)); const from = useRef(0); useEffect(() => { if (a?.stage === "ringing" || a?.stage === "calling") setFull(true); }, [a?.stage, a?.at]);
  useEffect(() => { if (!small()) return; if (full) scrollTo(0, 0); else scrollTo(0, from.current); }, [full]);
  const load = useCallback(() => api("GET", "leads", { caller, queue: q, size: n }).then((r) => { setRows(r.items); setTotal(r.total); }), [caller, q, n]);
  useEffect(() => { setN(60); spot.current = -1; }, [caller, q]);
  useEffect(() => { load(); }, [load]); useEffect(() => setPick(0), [a?.at]);
  useLive((e) => { if (e.type === "lead") setRows((r) => r.map((l) => (l.id === e.lead.id ? { ...l, ...e.lead } : l))); if (e.type === "reload") load(); });
  // The chosen lead shows at once. The phone follows a moment later, so holding a key down does not flood it.
  const wait = useRef<ReturnType<typeof setTimeout> | null>(null), list = useRef<HTMLUListElement>(null), panel = useRef<HTMLDivElement>(null);
  const lead = quick && a?.leads?.[0]?.id !== quick.id ? quick : a?.leads?.[pick], stage = lead === quick && quick ? "open" : a?.stage;
  const open = (id?: string) => { if (!id) return; setQuick(rows.find((l) => l.id === id) ?? null); if (wait.current) clearTimeout(wait.current); wait.current = setTimeout(() => api("POST", "open", { id }).catch(() => setQuick(null)), 110); };
  useEffect(() => { if (!quick) return; if (a?.leads?.some((l) => l.id === quick.id) || a?.stage === "ringing" || a?.stage === "calling") return setQuick(null); const x = setTimeout(() => setQuick(null), 5000); return () => clearTimeout(x); }, [quick, a]);
  // Previous walks back through the leads you opened. Next goes on down the list.
  const t = trail.current;
  if (lead && t.ids[t.at] !== lead.id) { const back = t.at > 0 && t.ids[t.at - 1] === lead.id, on = t.ids[t.at + 1] === lead.id; if (back) t.at--; else if (on) t.at++; else { t.ids = [...t.ids.slice(0, t.at + 1), lead.id].slice(-300); t.at = t.ids.length - 1; } }
  const here = rows.findIndex((l) => l.id === lead?.id); if (here >= 0) spot.current = here; const after = t.ids[t.at + 1] ?? rows[spot.current + 1]?.id;
  useEffect(() => { list.current?.querySelector(".on")?.scrollIntoView({ block: "nearest" }); panel.current?.scrollTo({ top: 0 }); if (full && small()) scrollTo(0, 0); if (here >= rows.length - 4 && here >= 0 && rows.length < total) setN(rows.length + 100); }, [lead?.id]);
  // Up and down follow the list. Left and right do the same as the arrows on the lead.
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    const el = e.target as HTMLElement; if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable) return;
    const to = { ArrowDown: rows[spot.current + 1]?.id, ArrowUp: rows[spot.current - 1]?.id, ArrowRight: after, ArrowLeft: t.at > 0 ? t.ids[t.at - 1] : undefined }; if (!(e.key in to)) return;
    e.preventDefault(); if (stage !== "calling" && stage !== "ringing") open(to[e.key as keyof typeof to]);
  };
  useEffect(() => { const f = (e: KeyboardEvent) => keys.current(e); addEventListener("keydown", f); return () => removeEventListener("keydown", f); }, []);
  const line = stage === "ringing" ? <b>Incoming call from {spaced(a!.number ?? "")}</b> : stage === "calling" ? <><b>Calling {spaced(a!.number ?? "")}</b><Timer from={a!.at} /></> : stage === "ended" ? <b>{a!.duration ? `Talked for ${Math.floor(a!.duration / 60)}m ${a!.duration % 60}s` : "Not picked up"}</b> : null;
  return <div className={`desk ${full && lead ? "full" : ""}`}>
    <aside className="queue"><label className="sel">Sheet<select value={caller} onChange={(e) => setCaller(e.target.value)}>{boot.callers.map((c) => <option key={c.name}>{c.name}</option>)}</select></label>
      <div className="seg" role="group" aria-label="Which leads">{Q.map(([k, n]) => <button key={k} aria-pressed={q === k} onClick={() => setQ(k)}>{n}</button>)}</div>
      <p className="count">{total.toLocaleString("en-IN")} leads<span><kbd>↑</kbd> <kbd>↓</kbd> to move</span></p>
      <ul ref={list}>{rows.map((l) => <li key={l.id}><button className={lead?.id === l.id ? "on" : ""} onClick={() => { from.current = scrollY; open(l.id); setFull(true); }}><b>{l.college}</b><span>{l.contact || l.desig || "No contact name"}</span><span className="meta">Row {l.row}{l.last && `, last called ${shortDay(l.last)}`}{l.callLater && `, call ${new Date(l.callLater).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}`}</span></button></li>)}{!rows.length && <li className="none">Nothing in this list.</li>}{rows.length < total && <li><button className="more" onClick={() => setN(n + 100)}>Show more</button></li>}</ul></aside>
    <div className="stage" ref={panel}><button className="only-small backto" onClick={() => setFull(false)}><ArrowLeft size={20} />All leads</button>
      {a && !(quick && lead === quick) && a.leads.length > 1 && <div className="which" role="group" aria-label="Matching leads"><p>This number is on {a.leads.length} leads. Pick the right one.</p>{a.leads.map((l, i) => <button key={l.id} aria-pressed={pick === i} onClick={() => setPick(i)}>{l.college} <small>{l.caller} {l.row || ""}</small></button>)}</div>}
      {lead ? <LeadPanel lead={lead} boot={boot} current={a?.number} hero={{ stage: stage === "ringing" ? "ringing" : stage === "calling" ? "calling" : "idle", line, prev: t.at > 0 ? () => open(t.ids[t.at - 1]) : undefined, next: after ? () => open(after) : undefined }} /> : <div className="empty"><PhoneCall size={44} /><h2>Pick a lead to start</h2><p>Choose one from the list, or tap Call on your phone. Its details open here straight away.</p>{!boot.phones && <button className="main-btn" onClick={() => go("setup")}>Connect a phone</button>}</div>}
    </div></div>;
}
function Timer({ from }: { from: number }) { const [, t] = useState(0); useEffect(() => { const i = setInterval(() => t((x) => x + 1), 1000); return () => clearInterval(i); }, []); const s = Math.max(0, Math.floor((Date.now() - from) / 1000)); return <span className="timer">{Math.floor(s / 60)}:{String(s % 60).padStart(2, "0")}</span>; }
