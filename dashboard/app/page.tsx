"use client";
import { useCallback, useEffect, useState } from "react";
import { ChartNoAxesColumn, Phone, PhoneCall, Search, Send, Settings, SpellCheck } from "lucide-react";
import { api, desk, setDesk, startLive, useLive, type Boot } from "@/components/api";
import Desk from "@/components/Desk"; import Leads from "@/components/Leads"; import Bulk from "@/components/Bulk"; import Names from "@/components/Names"; import Today from "@/components/Today"; import Setup from "@/components/Setup"; import { LoadList } from "@/components/Setup";

const TABS = [["desk", "Calling desk", Phone], ["bulk", "Bulk messages", Send], ["leads", "Find a lead", Search], ["names", "Check names", SpellCheck], ["today", "Today", ChartNoAxesColumn], ["setup", "Setup", Settings]] as const;
export default function Page() {
  const [boot, setBoot] = useState<Boot | null>(null), [tab, setTab] = useState("desk"), [err, setErr] = useState(""), [online, setOnline] = useState(true);
  const load = useCallback(() => api<Boot>("GET", "boot").then(setBoot).catch((e) => setErr(e.message)), []);
  const go = (t: string) => { setTab(t); history.replaceState(null, "", "#" + t); };
  useEffect(() => { const h = location.hash.slice(1); if (TABS.some(([k]) => k === h)) setTab(h); startLive(); load(); }, [load]);
  useLive((e) => {
    if (e.type === "offline") return setOnline(false);
    if (e.type === "hello") { setOnline(true); load(); }
    setBoot((b) => { if (!b) return b;
      if (e.type === "active") return { ...b, active: e.active }; if (e.type === "stats") return { ...b, stats: e.stats }; if (e.type === "phones") return { ...b, phones: e.phones };
      if (e.type === "lead" && b.active) return { ...b, active: { ...b.active, leads: b.active.leads.map((l) => (l.id === e.lead.id ? e.lead : l)) } }; return b; });
    if (e.type === "settings" || e.type === "reload") load();
    if (e.type === "active" && e.active?.stage === "ringing") go("desk");
  });
  if (!boot) return <main className="blank">{err ? <><h1>The dashboard could not start</h1><p>{err}</p></> : <p>Loading leads…</p>}</main>;
  if (!boot.total) return <main className="blank"><LoadList /></main>;
  if (!boot.settings.me) return <main className="blank who"><h1>Who is calling?</h1><p>Your calls, phone and signature are kept separately from everyone else's.</p><div>{boot.callers.map((c) => <button key={c.name} onClick={() => setDesk(c.name)}>{c.name}</button>)}</div></main>;
  const s = boot.settings, p = { boot, reload: load, go };
  return <div className="shell">
    <nav className="side" aria-label="Main">
      <div className="brand"><PhoneCall size={26} /><span>Campus Caller</span><small>{num(boot.total)} leads, {boot.callers.length} sheets</small></div>
      <div className="tabs">{TABS.map(([k, n, I]) => <button key={k} className={tab === k ? "on" : ""} aria-current={tab === k ? "page" : undefined} onClick={() => go(k)}><I size={20} strokeWidth={tab === k ? 2.5 : 2} /><span>{n.split(" ")[0]}<em> {n.split(" ").slice(1).join(" ")}</em></span>{k === "today" && boot.stats.missed > 0 && <b className="pip" aria-label={`${boot.stats.missed} to call back`}>{boot.stats.missed}</b>}</button>)}</div>
      <div className="links"><p className="me">{s.me} <button className="link" onClick={() => setDesk("")}>Change</button></p>
        <p className={online ? "ok" : "off"}>{online ? "Dashboard running" : "Dashboard stopped"}</p>
        <p className={boot.phones ? "ok" : "off"}>{boot.phones ? `${boot.phones} phone${boot.phones > 1 ? "s" : ""} connected` : "No phone connected"}</p>
      </div>
    </nav>
    <main className="main">
      {s.testMode && <div className="test"><span><b>Test mode.</b> {s.testEmail || s.testPhone ? <>Emails go to {s.testEmail || "nobody yet"} and calls go to {s.testPhone || "nobody yet"}, not to colleges.</> : <>No college will be called or emailed. Add your own test email and mobile to try it.</>}</span><button className="link" onClick={() => go("setup")}>{s.testEmail && s.testPhone ? "Change" : "Add them"}</button></div>}
      {tab === "desk" && <Desk {...p} />}{tab === "bulk" && <Bulk {...p} />}{tab === "leads" && <Leads {...p} />}{tab === "names" && <Names {...p} />}{tab === "today" && <Today {...p} />}{tab === "setup" && <Setup {...p} />}
    </main>
  </div>;
}
const num = (n: number) => n.toLocaleString("en-IN");
