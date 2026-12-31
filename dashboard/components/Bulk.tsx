"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { api, openMail, touch, useBack, num, shortDay, useLive, type Boot, type Lead } from "./api";
import { Tag } from "./LeadPanel";
import { compose, waUrl, templateFor } from "@/lib/compose.mjs";

const ST = ["Interested", "High Intent College", "Others", "DNP/Call later", "Not Interested"];
type Ch = "email" | "whatsapp";
export default function Bulk({ boot, reload, go }: { boot: Boot; reload: () => void; go: (t: string) => void }) {
  const [one] = useState(touch), [look, setLook] = useState(false); useBack(look, () => setLook(false));   // phones open one email at a time, in the email app
  const s = boot.settings, [ch, setCh] = useState<Ch>("email"), [f, setF] = useState({ caller: s.me, from: "", to: "", status: ["Interested", "High Intent College"], lastFrom: "", lastTo: "", maxReg: "" }), [hide, setHide] = useState(true);
  const [rows, setRows] = useState<Lead[]>([]), [skip, setSkip] = useState<Set<string>>(new Set()), [sel, setSel] = useState<string | null>(null), [n, setN] = useState(20), [mode, setMode] = useState<"sent" | "scheduled">("sent"), [date, setDate] = useState(() => { const d = new Date(Date.now() + 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }), [batch, setBatch] = useState<string[]>([]), [say, setSay] = useState(""), [bad, setBad] = useState(false), [link, setLink] = useState(""), [page, setPage] = useState(1);
  const load = useCallback(() => api("GET", "ids", { ...f, status: f.status.join("|") || "none" }).then((r) => { setRows(r.items); setPage(1); }), [f]);
  useEffect(() => { const t = setTimeout(load, 200); return () => clearTimeout(t); }, [load]);
  useLive((e) => { if (e.type === "messages" || e.type === "reload") load(); if (e.type === "lead") setRows((r) => r.map((l) => (l.id === e.lead.id ? { ...l, ...e.lead } : l))); });
  const msg = useMemo(() => new Map(rows.map((l) => [l.id, compose(l, s, ch)])), [rows, s, ch]);
  const seen = useMemo(() => rows.filter((l) => !hide || !l.msg?.[ch] || batch.includes(l.id)), [rows, hide, ch, batch]);
  const ready = seen.filter((l) => !l.msg?.[ch] && !skip.has(l.id) && !msg.get(l.id)!.problems.length), take = ready.slice(0, ch === "email" && !one ? n : 1);
  const noLink = [...new Set(rows.map((l) => l.caller))].filter((c) => !s.callers[c]?.link), cur = rows.find((l) => l.id === sel) ?? take[0] ?? seen[0], cm = cur && msg.get(cur.id)!;
  const set = (k: string, v: unknown) => { setF({ ...f, [k]: v }); setBatch([]); };
  const mark = async (state: string, ids = batch) => { try { await api("POST", "messages", { ids, channel: ch, state, forDate: state === "scheduled" ? date : "" }); setBad(false); if (state !== "opened") { setSay(state === "clear" ? "Marks removed." : `${ids.length} marked as ${state === "sent" ? "sent" : `scheduled for ${shortDay(date)}`}.`); setBatch([]); } } catch (e) { setBad(true); setSay((e as Error).message); } };
  const open = () => {
    const done: string[] = []; let blocked = 0;
    for (const l of take) { const m = msg.get(l.id)!; if ((ch === "email" ? openMail(m, s.gmailAccount) : window.open(waUrl(m.to, m.body), "wa"))) done.push(l.id); else blocked++; }
    if (done.length) { setBatch(done); mark("opened", done); }
    setBad(!!blocked); setSay(blocked ? `${blocked} tabs were blocked. Click the pop-up icon at the right of the address bar, choose “Always allow”, then click the button again for the rest.` : "");
  };
  const saveLink = async (c: string) => { if (!/^https?:\/\/\S+$/.test(link)) { setBad(true); return setSay("Paste the full link, starting with https://"); } await api("PUT", "settings", { callers: { ...s.callers, [c]: { link } } }); setLink(""); setSay(`${c}'s link saved.`); setBad(false); reload(); };
  const slots = boot.stats.scheduled;
  return <div className="page">
    <div className="head"><h1>Bulk messages</h1><div className="seg" role="group" aria-label="Channel">{(["email", "whatsapp"] as Ch[]).map((c) => <button key={c} aria-pressed={ch === c} onClick={() => { setCh(c); setBatch([]); setSay(""); }}>{c === "email" ? "Email" : "WhatsApp"}</button>)}</div></div>
    <div className="filters">
      <label>Whose sheet<select value={f.caller} onChange={(e) => set("caller", e.target.value)}><option value="all">Everyone</option>{boot.callers.map((c) => <option key={c.name} value={c.name}>{c.name} ({num(c.count)})</option>)}</select></label>
      <label>From row<input type="number" min={2} value={f.from} placeholder="First" onChange={(e) => set("from", e.target.value)} /></label><label>To row<input type="number" min={2} value={f.to} placeholder="Last" onChange={(e) => set("to", e.target.value)} /></label>
      <label>Called from<input type="date" value={f.lastFrom} onChange={(e) => set("lastFrom", e.target.value)} /></label><label>Called to<input type="date" value={f.lastTo} onChange={(e) => set("lastTo", e.target.value)} /></label>
      <label>Registered, at most<input type="number" min={0} value={f.maxReg} placeholder="Any" onChange={(e) => set("maxReg", e.target.value)} /></label>
      <div className="checks" role="group" aria-label="Status">{ST.map((x) => <label key={x}><input type="checkbox" checked={f.status.includes(x)} onChange={() => set("status", f.status.includes(x) ? f.status.filter((y) => y !== x) : [...f.status, x])} />{x}</label>)}<label><input type="checkbox" checked={hide} onChange={() => setHide(!hide)} />Hide ones already done</label></div>
    </div>
    {noLink.length > 0 && <div className="warn linkfix"><span>{noLink.length === 1 ? <><b>{noLink[0]}</b> has no registration link saved, so these messages cannot be opened yet.</> : <><b>{noLink.length} people</b> have no registration link saved: {noLink.slice(0, 5).join(", ")}{noLink.length > 5 && "…"}. Their leads are skipped.</>}</span>{noLink.length === 1 ? <><input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://internshala.com/i/…" aria-label={`${noLink[0]}'s registration link`} /><button onClick={() => saveLink(noLink[0])}>Save link</button></> : <button onClick={() => go("setup")}>Add links</button>}</div>}
    <div className="act">
      {ch === "email" ? <>{!one && <label>Open <select value={n} onChange={(e) => setN(+e.target.value)}>{[5, 10, 20].map((x) => <option key={x}>{x}</option>)}</select> at a time</label>}
        <div className="seg" role="group" aria-label="Send now or schedule"><button aria-pressed={mode === "sent"} onClick={() => setMode("sent")}>Send now</button><button aria-pressed={mode === "scheduled"} onClick={() => setMode("scheduled")}>Schedule</button></div>
        {mode === "scheduled" && <label>for <input type="date" value={date} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setDate(e.target.value)} /></label>}</> : <span className="where">WhatsApp opens one chat at a time.</span>}
      <button className="main-btn big" disabled={!take.length || batch.length > 0} onClick={open}>{!take.length ? "Nothing ready to open" : ch === "email" ? (one ? "Open next email" : `Open ${take.length} tab${take.length > 1 ? "s" : ""}`) : "Open next chat"}</button>
      <span className="where">{num(ready.length)} ready{mode === "scheduled" && ch === "email" && `. Gmail holds 100 scheduled emails at once, ${slots} used here`}</span>
    </div>
    {batch.length > 0 && <div className="batch" role="status"><p><b>{batch.length} opened.</b> {ch === "email" ? (mode === "scheduled" ? (one ? `In Gmail: three dots, Schedule send, ${shortDay(date)}. Then come back here.` : `In each tab: arrow next to Send, Schedule send, ${shortDay(date)}. Then come back here.`) : one ? "Press Send in your email app, then come back here." : "Press Send in each tab, then come back here.") : "Send the message, then paste the student message in the same chat."}</p><div>{ch === "whatsapp" && cm && <button onClick={() => navigator.clipboard.writeText(compose(rows.find((l) => l.id === batch[0])!, s, "whatsapp").student ?? "").then(() => setSay("Student message copied."))}>Copy student message</button>}<button className="main-btn" onClick={() => mark(ch === "email" ? mode : "sent")}>{ch === "email" && mode === "scheduled" ? `Mark as scheduled for ${shortDay(date)}` : "Mark as sent"}</button><button className="link" onClick={() => mark("clear")}>I did not send these</button></div></div>}
    {say && <p className={bad ? "err" : "said"} role="status">{say}</p>}
    <div className="split">
      <div className="tablebox cards sendlist"><table><thead><tr><th><span className="sr">Include</span></th><th>Row</th><th>College</th><th>{ch === "email" ? "Email" : "Mobile"}</th><th className="r">Reg.</th><th>Message</th><th>Progress</th></tr></thead><tbody>
        {seen.slice(0, page * 60).map((l) => { const m = msg.get(l.id)!, x = l.msg?.[ch]; return <tr key={l.id} className={`${cur?.id === l.id ? "on" : ""} ${take.includes(l) ? "next" : ""}`} onClick={() => { setSel(l.id); if (innerWidth <= 820) setLook(true); }}>
          <td><input type="checkbox" aria-label={`Include ${l.college}`} checked={!skip.has(l.id)} onClick={(e) => e.stopPropagation()} onChange={() => { const k = new Set(skip); k.has(l.id) ? k.delete(l.id) : k.add(l.id); setSkip(k); }} /></td>
          <td className="where">{f.caller === "all" ? `${l.caller} ` : ""}{l.row || "–"}</td><td><button className="rowbtn">{l.college}</button>{l.nameState === "check" && <small className="amber">Check name</small>}</td><td className="ell">{ch === "email" ? l.emails[0] ?? "–" : l.phones.find((p) => p.kind === "mobile")?.n ?? "–"}</td><td className="r">{num(l.reg)}</td><td>{m.tpl === "numbers" ? "With numbers" : "Simple"}</td>
          <td>{x ? <span className={`prog ${x.state}`}>{x.state === "scheduled" ? `Scheduled ${shortDay(x.forDate)}` : x.state === "sent" ? "Sent" : "Opened"}</span> : m.problems.length ? <span className="amber">{m.problems[0]}</span> : <span className="where">Ready</span>}</td></tr>; })}
      </tbody></table>{!seen.length && <p className="none">No leads match. Widen the rows or tick another status.</p>}{seen.length > page * 60 && <button className="more" onClick={() => setPage(page + 1)}>Show more of {num(seen.length)}</button>}</div>
      {cur && cm && <aside className={`preview over ${look ? "open" : ""}`} aria-label="Message preview"><button className="only-small backto" onClick={() => setLook(false)}><ArrowLeft size={20} />All messages</button><p className="pt"><b>{cur.college}</b> <Tag s={cur.status} /></p><dl><dt>To</dt><dd>{cm.to || "–"}{cm.test && " (test)"}</dd>{"subject" in cm && <><dt>Subject</dt><dd>{(cm as { subject: string }).subject}</dd></>}<dt>Link</dt><dd>{s.callers[cur.caller]?.link || `${cur.caller}'s link is missing`}</dd></dl><pre>{cm.body}</pre>{templateFor(cur) === "simple" && <p className="where">{cur.nameState === "check" ? "The name is not confirmed, so the simple message is used." : !cur.strength ? "Student strength is not known, so the simple message is used." : !cur.strengthOk ? "Student strength is an estimate, so the simple message is used. Confirm it under Find a lead to include the numbers." : "Registrations are not known, so the simple message is used."}</p>}</aside>}
    </div></div>;
}
