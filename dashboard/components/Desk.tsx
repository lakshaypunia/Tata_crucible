"use client";
import { useCallback, useEffect, useState } from "react";
import { api, spaced, shortDay, useLive, type Boot, type Lead } from "./api";
import LeadPanel, { Tag } from "./LeadPanel";

const Q = [["dnp", "DNP"], ["new", "Not called"], ["later", "Call later"], ["hot", "Interested"]] as const;
export default function Desk({ boot, go }: { boot: Boot; go: (t: string) => void }) {
  const [caller, setCaller] = useState(boot.settings.me), [q, setQ] = useState("dnp"), [rows, setRows] = useState<Lead[]>([]), [total, setTotal] = useState(0), [pick, setPick] = useState(0), a = boot.active;
  const load = useCallback(() => api("GET", "leads", { caller, queue: q, size: 60 }).then((r) => { setRows(r.items); setTotal(r.total); }), [caller, q]);
  useEffect(() => { load(); }, [load]); useEffect(() => setPick(0), [a?.at]);
  useLive((e) => { if (e.type === "lead") setRows((r) => r.map((l) => (l.id === e.lead.id ? { ...l, ...e.lead } : l))); if (e.type === "reload") load(); });
  const lead = a?.leads?.[pick], stage = a?.stage;
  return <div className="desk">
    <aside className="queue"><label className="sel">Sheet<select value={caller} onChange={(e) => setCaller(e.target.value)}>{boot.callers.map((c) => <option key={c.name}>{c.name}</option>)}</select></label>
      <div className="seg" role="group" aria-label="Which leads">{Q.map(([k, n]) => <button key={k} aria-pressed={q === k} onClick={() => setQ(k)}>{n}</button>)}</div>
      <p className="count">{total.toLocaleString("en-IN")} leads</p>
      <ul>{rows.map((l) => <li key={l.id}><button className={lead?.id === l.id ? "on" : ""} onClick={() => api("POST", "open", { id: l.id })}><b>{l.college}</b><span>{l.contact || l.desig || "No contact name"}</span><span className="meta">Row {l.row}{l.last && ` · ${shortDay(l.last)}`}{l.callLater && ` · call ${new Date(l.callLater).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}`}</span></button></li>)}{!rows.length && <li className="none">Nothing in this list.</li>}</ul></aside>
    <div className="stage">
      {stage === "ringing" && <div className="ring" role="alert"><b>Incoming call from {spaced(a!.number ?? "")}</b><span>{a!.leads.length > 1 ? "This number is on more than one lead. Pick the right one." : a!.leads[0]?.college}</span></div>}
      {stage === "calling" && <div className="live"><b>Calling {spaced(a!.number ?? "")}</b><Timer from={a!.at} /></div>}
      {stage === "ended" && <div className="live over"><b>Call ended</b><span>{a!.duration ? `${Math.floor(a!.duration / 60)}m ${a!.duration % 60}s` : "Not picked up"}</span></div>}
      {a && a.leads.length > 1 && <div className="seg which" role="group" aria-label="Matching leads">{a.leads.map((l, i) => <button key={l.id} aria-pressed={pick === i} onClick={() => setPick(i)}>{l.college} <small>{l.caller} {l.row || ""}</small></button>)}</div>}
      {lead ? <LeadPanel lead={lead} boot={boot} current={a?.number} /> : <div className="empty"><h2>Pick a lead to start</h2><p>Choose one from the list, or tap Call on your phone. Its details open here straight away.</p>{!boot.phones && <button className="main-btn" onClick={() => go("setup")}>Connect a phone</button>}</div>}
    </div></div>;
}
function Timer({ from }: { from: number }) { const [, t] = useState(0); useEffect(() => { const i = setInterval(() => t((x) => x + 1), 1000); return () => clearInterval(i); }, []); const s = Math.max(0, Math.floor((Date.now() - from) / 1000)); return <span className="timer">{Math.floor(s / 60)}:{String(s % 60).padStart(2, "0")}</span>; }
