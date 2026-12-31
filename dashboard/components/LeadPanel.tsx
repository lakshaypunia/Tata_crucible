"use client";
import { useEffect, useState } from "react";
import { api, nice, openMail, touch, num, shortDay, spaced, clock, mins, TONE, type Boot, type Lead } from "./api";
import { ChevronLeft, ChevronRight, Copy, Flame, Mail, MessageCircle, MessageSquareText, Phone, ThumbsDown, ThumbsUp, UserX } from "lucide-react";
import { compose, expected, waUrl } from "@/lib/compose.mjs";

const QUICK = ["Busy in a meeting", "Call after some time", "Exams going on", "Will share again", "Asked for details on email"];
export const Tag = ({ s }: { s: string }) => <span className={`tag ${TONE[s] ?? "none"}`}>{s || "Not called"}</span>;

export type Hero = { stage: "idle" | "calling" | "ringing"; line: React.ReactNode; prev?: () => void; next?: () => void };
export default function LeadPanel({ lead: l, boot, current, hero }: { lead: Lead; boot: Boot; current?: string | null; hero?: Hero }) {
  const s = boot.settings, [note, setNote] = useState(l.comment), [later, setLater] = useState(l.callLater ?? ""), [err, setErr] = useState(""), [edit, setEdit] = useState(false), [said, setSaid] = useState("");
  useEffect(() => { setNote(l.comment); setLater(l.callLater ?? ""); setErr(""); setEdit(false); setSaid(""); }, [l.id]);
  const run = (p: Promise<unknown>) => { setErr(""); return p.catch((e) => { setErr(e.message); throw e; }); };
  const result = (status: string, extra = {}) => run(api("POST", "result", { id: l.id, status, comment: note, callLater: later, ...extra })).catch(() => {});
  const send = (ch: "email" | "whatsapp") => {
    const m = compose(l, s, ch); if (m.problems.length) return setErr(m.problems.join(". ") + ".");
    if (!(ch === "email" ? openMail(m, s.gmailAccount) : window.open(waUrl(m.to, m.body), "_blank"))) return setErr("The browser blocked the new tab. Allow pop-ups for this page and try again.");
    run(api("POST", "messages", { ids: [l.id], channel: ch, state: "opened", tpl: m.tpl })).catch(() => {});
  };
  const copy = async () => { const m = compose(l, s, "whatsapp"); await navigator.clipboard.writeText(m.student ?? ""); setSaid("Student message copied. Paste it in the same chat."); };
  const mark = (ch: string) => api("POST", "messages", { ids: [l.id], channel: ch, state: "sent" });
  const exp = expected(l.strength ?? 0, l.reg, s.expectedPct);
  const facts = ([["Registered", l.reg], ["Last year", l.regLast], [l.strengthOk ? "Students" : "Students (estimate)", l.strength], ["Expected", l.strengthOk ? exp : null]] as [string, number | null][]).filter(([, v]) => v != null);
  return <article className={`panel ${hero?.stage ?? "idle"}`}>
    <header className="hero"><div className="herotop"><span className="line" role={hero?.stage === "ringing" ? "alert" : undefined}>{hero?.line || (l.row ? `${l.caller}'s sheet, row ${l.row}` : `Added by ${l.caller}`)}</span>{hero && <span className="steps"><button onClick={hero.prev} disabled={!hero.prev} aria-label="Previous lead" title="Previous lead (left arrow key)"><ChevronLeft size={20} /></button><button onClick={hero.next} disabled={!hero.next} aria-label="Next lead" title="Next lead (right arrow key)"><ChevronRight size={20} /></button></span>}</div>
      <h2>{l.college}</h2>{(l.contact || l.desig) && <p className="who">{[l.contact, nice(l.desig)].filter(Boolean).join(", ")}</p>}{(l.city || l.state) && <p>{[nice(l.city), nice(l.state)].filter(Boolean).join(", ")}</p>}
      {facts.length > 0 && <dl className="facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{num(v)}</dd></div>)}</dl>}</header>
    <div className="body"><div>
    {l.nameState === "check" && <p className="warn">This name needs checking, so messages say “your college” until it is confirmed.{l.suggest && <> Suggested: <b>{l.suggest}</b> <button className="link" onClick={() => api("PATCH", "lead", { id: l.id, nameOk: 1, useSuggest: 1 })}>Use it</button></>}</p>}
    <section><h3>Numbers</h3><ul className="nums">{l.phones.map((p) => <li key={p.n} className={current === p.n ? "cur" : ""}><span className="n">{spaced(p.n, p.kind)}</span>{p.kind === "landline" && <small>Landline</small>}
      <button className="call" aria-label={`Call ${spaced(p.n, p.kind)}`} onClick={() => run(touch() ? api("POST", "start", { id: l.id, number: p.n }).then((r) => { location.href = `tel:${r.call}`; }) : api("POST", "dial", { id: l.id, number: p.n })).catch(() => {})}><Phone size={17} />{touch() ? "Call" : "Call on phone"}</button>
      <span className="seg" role="group" aria-label={`Result for ${spaced(p.n, p.kind)}`}>{(["connected", "dnp", "invalid"] as const).map((x) => <button key={x} aria-pressed={p.state === x} className={x} onClick={() => run(api("POST", "number", { id: l.id, number: p.n, state: p.state === x ? "" : x })).catch(() => {})}>{x === "connected" ? "Connected" : x === "dnp" ? "DNP" : "Invalid"}</button>)}</span></li>)}{!l.phones.length && <li>No number in the sheet for this lead.</li>}</ul></section>
    <section><h3>Result <Tag s={l.status} /></h3><div className="results"><button className="good" onClick={() => result("Interested")}><ThumbsUp size={22} />Interested</button><button className="great" onClick={() => result("High Intent College")}><Flame size={22} />High intent</button><button className="bad" onClick={() => result("Not Interested")}><ThumbsDown size={22} />Not interested</button><button className="note" onClick={() => result("Others")}><MessageSquareText size={22} />Others</button><button className="note" onClick={() => result("Not the Right POC")}><UserX size={22} />Wrong person</button></div>
      <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Comment, saved with the result" rows={2} aria-label="Comment" />
      <div className="chips">{QUICK.map((q) => <button key={q} onClick={() => setNote(note ? `${note}, ${q.toLowerCase()}` : q)}>{q}</button>)}<label>Call again on <input type="datetime-local" value={later} onChange={(e) => setLater(e.target.value)} /></label></div></section>
    </div><div>
    <section><h3>Send details</h3><div className="send"><button className="main-btn" onClick={() => send("email")}><Mail size={18} />Open email</button><button className="main-btn" onClick={() => send("whatsapp")}><MessageCircle size={18} />Open WhatsApp</button><button onClick={copy}><Copy size={17} />Copy student message</button></div>
      <p className="sent">{(["email", "whatsapp"] as const).map((c) => { const m = l.msg?.[c]; return m ? <span key={c}>{c === "email" ? "Email" : "WhatsApp"} {m.state === "scheduled" ? `scheduled for ${shortDay(m.forDate)}` : m.state} {clock(m.at)}{m.state === "opened" && <button className="link" onClick={() => mark(c)}>Mark as sent</button>}</span> : null; })}</p></section>
    {(err || said) && <p className={err ? "err" : "said"} role="status">{err || said}</p>}
    {!!l.calls?.length && <section><h3>Calls</h3><ul className="log">{[...l.calls].reverse().map((c) => <li key={c.id}>{clock(c.at)} {c.dir === "in" ? "They called" : "You called"} {spaced(c.number)}, {c.outcome === "missed" ? "missed" : c.outcome || "no result yet"}{c.duration ? `, ${mins(c.duration)}` : ""}</li>)}</ul></section>}
    <section><button className="link" onClick={() => setEdit(!edit)} aria-expanded={edit}>{edit ? "Close details" : "Edit details"}</button>{edit && <Edit l={l} run={run} />}{l.raw !== l.college && <p className="where">Written in the sheet as “{l.raw}”</p>}</section></div></div>
  </article>;
}
function Edit({ l, run }: { l: Lead; run: (p: Promise<unknown>) => Promise<unknown> }) {
  const [f, set] = useState({ college: l.college, contact: l.contact, reg: l.reg ?? "", strength: l.strength ?? "", addPhone: "", addEmail: "" });
  const I = (k: keyof typeof f, n: string, t = "text") => <label>{n}<input type={t} value={f[k]} onChange={(e) => set({ ...f, [k]: e.target.value })} /></label>;
  const save = () => { const b: Record<string, unknown> = { id: l.id }; if (f.college !== l.college || l.nameState === "check") b.college = f.college; if (f.contact !== l.contact) b.contact = f.contact; if (String(f.reg) !== String(l.reg ?? "")) b.reg = f.reg; if (String(f.strength) !== String(l.strength ?? "") || (l.strength && !l.strengthOk)) b.strength = f.strength; if (f.addPhone) b.addPhone = f.addPhone; if (f.addEmail) b.addEmail = f.addEmail; run(api("PATCH", "lead", b)).then(() => set({ ...f, addPhone: "", addEmail: "" })).catch(() => {}); };
  return <div className="edit">{I("college", "College name")}{I("contact", "Contact name")}{I("strength", "Students (saving confirms it)", "number")}{I("reg", "Registered now", "number")}{I("addPhone", "Add a number", "tel")}{I("addEmail", "Add an email", "email")}<p className="where">{l.emails.join(", ") || "No email in the sheet"}{l.strengthFrom && <> · Students: {l.strengthFrom}</>}</p><button className="main-btn" onClick={save}>Save details</button></div>;
}
