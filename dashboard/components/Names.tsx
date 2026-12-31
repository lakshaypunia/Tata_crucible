"use client";
import { useCallback, useEffect, useState } from "react";
import { api, num, type Boot, type Lead } from "./api";
export default function Names({ boot, reload }: { boot: Boot; reload: () => void }) {
  const [caller, setCaller] = useState("all"), [rows, setRows] = useState<Lead[]>([]), [total, setTotal] = useState(0), [v, setV] = useState<Record<string, string>>({});
  const load = useCallback(() => api("GET", "leads", { caller, name: "check", suggestFirst: 1, size: 40 }).then((r) => { setRows(r.items); setTotal(r.total); setV({}); }), [caller]); useEffect(() => { load(); }, [load]);
  const ok = async (l: Lead) => { await api("PATCH", "lead", { id: l.id, college: (v[l.id] ?? (l.suggest || l.college)).trim() }); setRows((r) => r.filter((x) => x.id !== l.id)); setTotal((t) => t - 1); if (rows.length < 8) load(); reload(); };
  const c = boot.names;
  return <div className="page"><div className="head"><h1>Check names</h1><label className="sel">Sheet<select value={caller} onChange={(e) => setCaller(e.target.value)}><option value="all">Everyone</option>{boot.callers.map((x) => <option key={x.name}>{x.name}</option>)}</select></label></div>
    <p className="lead">{num(c.fixed)} names were tidied automatically and {num(c.ok)} were already fine. These {num(total)} are too short or unclear to put in a message. Until you confirm one, its message says “your college”.</p>
    <ul className="names">{rows.map((l) => <li key={l.id}><div><b>{l.raw}</b><small>{l.caller} {l.row} · {l.emails[0] ?? "no email"}{l.city && ` · ${l.city}`}</small></div><input aria-label={`Proper name for ${l.raw}`} value={v[l.id] ?? (l.suggest || l.college)} onChange={(e) => setV({ ...v, [l.id]: e.target.value })} onKeyDown={(e) => e.key === "Enter" && ok(l)} /><span className="where">{l.suggest ? "Suggested from the same email domain" : ""}</span><button className="main-btn" onClick={() => ok(l)}>Confirm</button></li>)}</ul>{!rows.length && <p className="none">All names here are confirmed.</p>}</div>;
}
