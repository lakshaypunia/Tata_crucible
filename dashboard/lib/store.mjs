// Everything is held in memory so screens update at once, and saved to storage a moment later.
import { EventEmitter } from "node:events";
import { randomBytes } from "node:crypto";
import { DEFAULTS, compose } from "./compose.mjs";
import { cleanRow, key, normStatus } from "./clean.mjs";

const HOT = ["Interested", "High Intent College"];
const day = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const uid = () => Date.now().toString(36) + randomBytes(3).toString("hex");
const last10 = (n) => String(n ?? "").replace(/\D/g, "").slice(-10);
const fail = (msg, code = 400) => Object.assign(new Error(msg), { code });

const MINE = ["signature", "gmailAccount", "testEmail", "testPhone"];   // MINE: kept separately for each person
export async function createStore(storage, { hosted = false } = {}) {
  const leads = new Map(), byNumber = new Map(), bus = new EventEmitter(); bus.setMaxListeners(100);
  const { leads: rows, base, state } = await storage.load();
  const newKey = () => (hosted ? randomBytes(12).toString("hex") : String(100000 + (randomBytes(4).readUInt32BE() % 900000)));
  const st = { settings: state.settings ?? base, calls: state.calls ?? [], messages: state.messages ?? [], sheet: state.sheet ?? [], pairKey: storage.key ? await storage.key(newKey) : newKey() };
  const S = st.settings = { ...structuredClone(DEFAULTS), ...st.settings, people: st.settings.people ?? {}, callers: st.settings.callers ?? {}, templates: st.settings.templates ?? structuredClone(DEFAULTS.templates) };
  // Settings as one person sees them.
  const mine = (d) => ({ ...S, people: undefined, me: d, ...Object.fromEntries(MINE.map((k) => [k, S.people[d]?.[k] ?? S[k] ?? ""])) });

  const index = (l) => { for (const p of l.phones) { const a = byNumber.get(p.n) ?? []; if (!a.includes(l.id)) a.push(l.id); byNumber.set(p.n, a); } };
  const fill = (list) => { leads.clear(); byNumber.clear(); for (const l of list) { leads.set(l.id, l); index(l); S.callers[l.caller] ??= { link: "" }; } };
  fill(rows);

  let timer = null, busy = false; const dirty = new Map(), active = new Map(), phones = new Map();
  const snapshot = () => ({ settings: S, calls: st.calls, messages: st.messages, sheet: st.sheet });
  const flush = async () => {
    clearTimeout(timer); timer = null; if (busy) return save(); busy = true; const batch = [...dirty.values()]; dirty.clear();
    try { await storage.save(batch, snapshot()); } catch (e) { console.error("Could not save, trying again:", e.message); for (const l of batch) if (!dirty.has(l.id)) dirty.set(l.id, l); setTimeout(save, 3000); } finally { busy = false; }
  };
  const save = () => { timer ??= setTimeout(flush, 400); };
  const emit = (type, data) => bus.emit("event", { type, at: Date.now(), ...data });   // events with a desk go only to that person
  const get = (id) => leads.get(id) ?? (() => { throw fail("That lead was not found", 404); })();
  const touch = (l) => { dirty.set(l.id, l); save(); emit("lead", { lead: view(l) }); };
  const setActive = (d, a) => { if (a) active.set(d, { ...a, at: Date.now() }); else active.delete(d); emit("active", { desk: d, active: activeView(d) }); };
  const activeView = (d) => { const a = active.get(d); return a ? { ...a, leads: (a.leadIds ?? []).map((i) => leads.get(i)).filter(Boolean).map(view) } : null; };

  const msgIndex = () => { const m = new Map(); for (const x of st.messages) { const k = x.leadId; const o = m.get(k) ?? {}; o[x.channel] = x; m.set(k, o); } return m; };
  let mi = msgIndex();
  const view = (l) => ({ ...l, msg: mi.get(l.id) ?? {}, calls: st.calls.filter((c) => c.leadId === l.id).slice(-6) });
  const light = (l) => ({ ...l, msg: mi.get(l.id) ?? {} });

  // What would be written in the caller's own tab of the Google Sheet.
  const sheetNote = (l) => { st.sheet = st.sheet.filter((x) => x.id !== l.id); if (l.row) st.sheet.push({ id: l.id, tab: l.caller, row: l.row, college: l.raw || l.college, status: l.status, comment: l.comment, date: l.last, at: Date.now() }); };

  // A new day starts each lead fresh. Wrong numbers stay marked as invalid.
  const fresh = (l) => { if (l.last !== day() && l.phones.some((p) => p.state === "dnp" || p.state === "connected")) { for (const p of l.phones) if (p.state !== "invalid") p.state = ""; touch(l); } };
  // What the phone really dials: landlines need the 0 in front, and test mode uses the test number.
  const dialled = (l, n, d) => { const testPhone = mine(d).testPhone; const real = !S.testMode || l.source === "manual"; if (!real && !testPhone) throw fail("Test mode is on. Add your test mobile in Setup on the laptop."); return { call: !real ? testPhone : l.phones.find((p) => p.n === n)?.kind === "landline" ? "0" + n : n, test: !real }; };

  const queues = {
    new: (l) => !l.status, later: (l) => !!l.callLater, dnp: (l) => l.status === "DNP/Call later" && l.last !== day(), hot: (l) => HOT.includes(l.status), all: () => true,
  };
  function search(q) {
    const digits = q.replace(/\D/g, ""), text = key(q);
    if (digits.length >= 4 && digits.length >= q.replace(/\s/g, "").length - 2) { const d = digits.slice(-10); return [...leads.values()].filter((l) => l.phones.some((p) => p.n.includes(d))); }
    const words = text.split(" ").filter(Boolean);
    return [...leads.values()].filter((l) => { const h = key(`${l.college} ${l.raw} ${l.contact} ${l.city} ${l.emails.join(" ")}`); return words.every((w) => h.includes(w)); });
  }
  function list(q) {
    let a = q.q ? search(q.q) : [...leads.values()];
    if (q.caller && q.caller !== "all") a = a.filter((l) => l.caller === q.caller);
    if (q.from) a = a.filter((l) => l.row >= +q.from); if (q.to) a = a.filter((l) => l.row <= +q.to);
    if (q.status) { const w = q.status.split("|"); a = a.filter((l) => w.includes(l.status || "Not called")); }
    if (q.queue) a = a.filter(queues[q.queue] ?? queues.all);
    if (q.name) a = a.filter((l) => l.nameState === q.name);
    if (q.lastFrom) a = a.filter((l) => l.last >= q.lastFrom); if (q.lastTo) a = a.filter((l) => l.last && l.last <= q.lastTo);
    if (q.maxReg) a = a.filter((l) => (l.reg ?? 0) <= +q.maxReg);
    if (q.channel && q.unsent === "1") a = a.filter((l) => !mi.get(l.id)?.[q.channel]);
    if (q.channel === "email" && q.has === "1") a = a.filter((l) => l.emails.length);
    if (q.queue === "later") a.sort((x, y) => (x.callLater < y.callLater ? -1 : 1)); else if (q.queue === "dnp" || q.queue === "hot") a.sort((x, y) => (x.last < y.last ? -1 : x.last > y.last ? 1 : x.row - y.row));
    else a.sort((x, y) => (x.caller === y.caller ? x.row - y.row : x.caller < y.caller ? -1 : 1));
    if (q.suggestFirst) a.sort((x, y) => (y.suggest ? 1 : 0) - (x.suggest ? 1 : 0));
    const size = Math.min(+(q.size ?? 50), 5000), page = +(q.page ?? 0);
    return { total: a.length, page, size, items: a.slice(page * size, page * size + size).map(light) };
  }
  function stats(caller) {
    const t = new Date(); t.setHours(0, 0, 0, 0); const c = st.calls.filter((x) => x.at >= +t && x.by === caller), m = st.messages.filter((x) => x.at >= +t && x.by === caller);
    const out = c.filter((x) => x.dir === "out");
    return { dialed: out.length, connected: out.filter((x) => x.outcome === "connected" || x.duration > 0).length, talk: c.reduce((a, x) => a + (x.duration || 0), 0), interested: new Set(c.filter((x) => HOT.includes(x.result)).map((x) => x.leadId)).size, dnp: c.filter((x) => x.outcome === "dnp").length, emails: m.filter((x) => x.channel === "email" && x.state !== "opened").length, whatsapp: m.filter((x) => x.channel === "whatsapp" && x.state !== "opened").length, missed: callbacks(caller).length, scheduled: st.messages.filter((x) => x.by === caller && x.state === "scheduled" && x.forDate >= day()).length };
  }
  const callbacks = (d) => { const seen = new Map(); for (const c of st.calls) { if (c.by !== d) continue; if (c.dir === "in" && c.outcome === "missed") seen.set(c.number, c); else if (seen.has(c.number)) seen.delete(c.number); } return [...seen.values()].reverse().map((c) => ({ ...c, lead: leads.has(c.leadId) ? light(leads.get(c.leadId)) : null })); };
  const statsOut = (d) => emit("stats", { desk: d, stats: stats(d) });

  const matches = (n, d) => [...(byNumber.get(n) ?? [])].sort((a, b) => (leads.get(b).caller === d) - (leads.get(a).caller === d));

  function numberState(l, number, state, comment) {
    const p = l.phones.find((x) => x.n === last10(number)); if (!p) throw fail("That number is not on this lead");
    p.state = state; l.last = day();
    const c = [...st.calls].reverse().find((x) => x.leadId === l.id && x.number === p.n && Date.now() - x.at < 36e5); if (c) c.outcome = state;
    const open = l.phones.filter((x) => !x.state);
    if (state !== "connected") {
      if (l.phones.every((x) => x.state === "invalid")) l.status = "Invalid"; else if (!l.phones.some((x) => x.state === "connected") && !open.length) l.status = "DNP/Call later";
    }
    if (comment) l.comment = comment;
    if (state !== "connected" && !open.length) sheetNote(l);
    return { next: open[0]?.n ?? null };
  }
  const routes = {
    "GET boot": (q, b, d) => ({ settings: mine(d), callers: Object.keys(S.callers).sort().map((n) => ({ name: n, link: S.callers[n].link, count: counts()[n] ?? 0 })), stats: stats(d), active: activeView(d), phones: phones.get(d) ?? 0, total: leads.size, names: nameCounts() }),
    "GET leads": (q, b, d) => list(q), "GET lead": (q, b, d) => view(get(q.id)),
    "GET ids": (q, b, d) => { const r = list({ ...q, size: 5000 }); return { total: r.total, items: r.items }; },
    "PATCH lead": (q, b, d) => {
      const l = get(b.id);
      for (const f of ["college", "contact", "desig", "city", "state", "comment", "callLater"]) if (f in b) l[f] = String(b[f] ?? "").slice(0, 400);
      if ("college" in b) { l.nameState = "fixed"; l.suggest = ""; }
      if (b.nameOk) { l.nameState = "fixed"; if (l.suggest && b.useSuggest) l.college = l.suggest; l.suggest = ""; }
      if ("strength" in b) { l.strength = Number(b.strength) > 0 ? Math.round(Number(b.strength)) : null; l.strengthOk = !!l.strength; l.strengthFrom = "Entered on the dashboard"; }
      if ("strengthOk" in b) { l.strengthOk = !!b.strengthOk && !!l.strength; }
      if ("reg" in b) l.reg = b.reg === "" || b.reg == null ? null : Math.max(0, Math.round(Number(b.reg)) || 0);
      if (b.addPhone) { const n = last10(b.addPhone); if (!/^\d{10}$/.test(n)) throw fail("Enter a 10-digit number"); if (!l.phones.some((p) => p.n === n)) l.phones.push({ n, kind: /^[6-9]/.test(n) ? "mobile" : "landline", state: "" }); index(l); }
      if (b.addEmail) { const e = String(b.addEmail).trim().toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) throw fail("Enter a valid email address"); l.emails = [e, ...l.emails.filter((x) => x !== e)]; }
      touch(l); return view(l);
    },
    "POST lead": (q, b, d) => {
      const n = last10(b.phone); if (!b.college?.trim()) throw fail("Enter the college name"); if (n && n.length !== 10) throw fail("Enter a 10-digit number");
      const caller = b.caller || S.me; S.callers[caller] ??= { link: "" };
      const l = { id: `new-${uid()}`, caller, row: 0, college: b.college.trim(), raw: b.college.trim(), nameState: "ok", suggest: "", state: b.state ?? "", city: b.city ?? "", contact: b.contact ?? "", desig: b.desig ?? "", phones: n ? [{ n, kind: "mobile", state: "" }] : [], emails: b.email ? [b.email.trim().toLowerCase()] : [], status: "", comment: "", last: "", reg: null, regLast: null, strength: null, strengthFrom: "", strengthOk: false, source: "manual" };
      leads.set(l.id, l); index(l); touch(l); return view(l);
    },
    "GET find": (q, b, d) => (byNumber.get(last10(q.number)) ?? []).map((i) => view(leads.get(i))),
    "GET index": (q, b, d) => { const o = {}; for (const [n, ids] of byNumber) { const a = ids.map((i) => leads.get(i)).filter((l) => !q.caller || q.caller === "all" || l.caller === q.caller || l.source === "manual"); if (a.length) o[n] = a.slice(0, 4).map((l) => [l.id, l.college]); } return o; },
    "POST open": (q, b, d) => { fresh(get(b.id)); setActive(d, { stage: "open", leadIds: [b.id], number: b.number ?? null }); return { ok: 1 }; },
    "POST close": (q, b, d) => { setActive(d, null); return { ok: 1 }; },
    "POST dial": (q, b, d) => { const l = get(b.id), n = last10(b.number); if (!phones.get(d)) throw fail("No phone is connected. Open the app on your phone first."); const c = dialled(l, n, d); fresh(l); setActive(d, { stage: "open", leadIds: [l.id], number: n }); emit("dial", { desk: d, id: l.id, number: n, call: c.call }); return { ok: 1 }; },
    "POST start": (q, b, d) => { const l = get(b.id), n = last10(b.number), dl = dialled(l, n, d); fresh(l); const c = { id: uid(), leadId: l.id, number: n, dir: "out", at: Date.now(), duration: null, outcome: "", by: d }; st.calls.push(c); save(); setActive(d, { stage: "calling", leadIds: [l.id], number: n, dir: "out" }); statsOut(d); return dl; },
    "POST number": (q, b, d) => { const l = get(b.id); if (!["connected", "dnp", "invalid", ""].includes(b.state)) throw fail("Unknown result"); const r = numberState(l, b.number, b.state, b.comment); touch(l); statsOut(d); const now = active.get(d); if (now?.leadIds?.includes(l.id)) setActive(d, { ...now, stage: "open", number: (b.state === "connected" ? null : r.next) ?? last10(b.number) }); return { ...r, lead: view(l) }; },
    "POST result": (q, b, d) => {
      const l = get(b.id), s = normStatus(b.status); if (!s) throw fail("Pick a result");
      l.status = s; if (b.comment != null) l.comment = String(b.comment).slice(0, 400); l.callLater = b.callLater ?? ""; l.last = day();
      const c = [...st.calls].reverse().find((x) => x.leadId === l.id); if (c && Date.now() - c.at < 36e5) c.result = s;
      sheetNote(l); touch(l); statsOut(d); return view(l);
    },
    "POST incoming": (q, b, d) => { const n = last10(b.number), ids = matches(n, d); if (!ids.length) return { match: 0 }; setActive(d, { stage: "ringing", leadIds: ids.slice(0, 5), number: n, dir: "in" }); return { match: ids.length }; },
    "POST ended": (q, b, d) => {
      const n = last10(b.number), ids = matches(n, d), test = S.testMode && n === mine(d).testPhone, dir = b.dir === "in" ? "in" : "out"; if (!ids.length && !test) return { match: 0 };
      const dur = Math.max(0, Math.round(+b.duration || 0)); let c = [...st.calls].reverse().find((x) => x.by === d && dir === "out" && x.dir === "out" && x.duration == null && (x.number === n || test) && Date.now() - x.at < 144e5);
      if (!c) { if (!ids.length) return { match: 0 }; c = { id: uid(), leadId: ids[0], number: n, dir, at: Date.now() - dur * 1000, duration: null, outcome: "", by: d }; st.calls.push(c); }
      c.duration = dur; if (dir === "in") c.outcome = dur ? "connected" : "missed"; else if (!c.outcome && dur) c.outcome = "answered";
      save(); emit("ended", { desk: d, call: c }); const now = active.get(d); if (now) setActive(d, { ...now, stage: "ended", duration: dur }); statsOut(d); return { match: 1, call: c };
    },
    "GET calls": (q, b, d) => st.calls.filter((c) => c.by === d).reverse().slice(0, 300).map((c) => ({ ...c, college: leads.get(c.leadId)?.college ?? "" })),
    "GET callbacks": (q, b, d) => callbacks(d),
    "POST done-callback": (q, b, d) => { for (const c of st.calls) if (c.by === d && c.number === last10(b.number) && c.outcome === "missed") c.outcome = "missed-done"; save(); statsOut(d); return { ok: 1 }; },
    "GET compose": (q, b, d) => compose(get(q.id), mine(d), q.channel ?? "email"),
    "POST messages": (q, b, d) => {
      if (!["opened", "sent", "scheduled", "clear"].includes(b.state)) throw fail("Unknown state"); if (b.state === "scheduled" && !/^\d{4}-\d\d-\d\d$/.test(b.forDate ?? "")) throw fail("Pick the date it is scheduled for");
      const ids = new Set(b.ids.filter((i) => leads.has(i))); st.messages = st.messages.filter((m) => !(ids.has(m.leadId) && m.channel === b.channel));
      if (b.state !== "clear") for (const id of ids) st.messages.push({ leadId: id, channel: b.channel, state: b.state, forDate: b.forDate ?? "", at: Date.now(), tpl: b.tpl ?? "", by: d });
      mi = msgIndex(); save(); emit("messages", { ids: [...ids] }); statsOut(d); return { count: ids.size, scheduled: stats(d).scheduled };
    },
    "GET stats": (q, b, d) => stats(d), "GET team": () => Object.keys(S.callers).sort().map((n) => ({ name: n, ...stats(n) })).filter((x) => x.dialed || x.connected || x.emails || x.whatsapp || x.missed), "GET sheet": (q, b, d) => [...st.sheet].reverse(),
    "PUT settings": (q, b, d) => {
      const p = (S.people[d] ??= {}); for (const k of MINE) if (k in b) p[k] = k === "testPhone" ? last10(b[k]) : String(b[k] ?? "").slice(0, 600);
      for (const k of ["testMode", "lastDate", "targetDate", "expectedPct", "templates"]) if (k in b) S[k] = b[k];
      if (b.callers) for (const [n, v] of Object.entries(b.callers)) { const link = String(v?.link ?? "").trim(); if (link && !/^https?:\/\/\S+$/.test(link)) throw fail(`${n}'s link must start with https://`); if (S.callers[n]) S.callers[n].link = link; }
      save(); emit("settings", {}); return mine(d);
    },
    // Loads the prepared list. Only allowed while there are no leads, so it can never wipe the team's work.
    "POST load-list": async (q, b) => {
      if (leads.size) throw fail("A lead list is already loaded."); if (!Array.isArray(b?.leads) || !b.leads.length || !b.leads[0].id || !b.leads[0].caller) throw fail("This is not the prepared lead list file.");
      Object.assign(S, { ...S, ...b.settings, callers: { ...S.callers, ...b.settings?.callers } }); fill(b.leads); ccSize = -1; await storage.replace(b.leads, b.settings ?? {}, snapshot()); emit("reload", {}); return { total: leads.size };
    },
    "POST import": (q, b, d) => importCsv(b.caller, b.csv),
  };
  let cc = null, ccSize = -1; const counts = () => { if (ccSize !== leads.size) { cc = {}; for (const l of leads.values()) cc[l.caller] = (cc[l.caller] ?? 0) + 1; ccSize = leads.size; } return cc; };
  const nameCounts = () => { const o = { ok: 0, fixed: 0, check: 0, suggest: 0 }; for (const l of leads.values()) { o[l.nameState]++; if (l.suggest) o.suggest++; } return o; };

  function importCsv(caller, csv) {
    if (!caller) throw fail("Choose whose sheet this is"); const rows = parse(csv ?? ""); if (rows.length < 2) throw fail("The file has no rows");
    const h = rows[0].map((x) => x.trim().toLowerCase()), at = (...n) => h.findIndex((x) => n.includes(x)), ic = at("college name", "college"); if (ic < 0) throw fail('No "College Name" column found in the first row');
    const called = h.indexOf("called"), is = h.findIndex((x, i) => x === "status" && i > (called < 0 ? 3 : called));
    const ix = { college: ic, state: at("state"), city: at("city"), name: at("name"), desig: at("designation"), email: at("email"), mobile: at("mobile number", "mobile", "phone"), valid: at("valid number"), newc: at("new email / new number"), newemail: at("new email"), newnum: at("new number"), status: is, fstatus: at("followup status", "follow up comment"), comments: at("comments"), fcom: at("followup-comments", "followup comm", "followup- comment", "follow up comment"), date: at("date") };
    let added = 0, updated = 0, moved = 0, check = 0; S.callers[caller] ??= { link: "" };
    // Match by college and contact details, not by row, so sorting the sheet or adding rows in the middle is safe.
    const mine = [...leads.values()].filter((l) => l.caller === caller && l.row), byRow = new Map(mine.map((l) => [l.row, l])), byName = new Map(), used = new Set(), found = new Map();
    for (const l of mine) { const k = key(l.raw); byName.set(k, [...(byName.get(k) ?? []), l]); }
    const incoming = rows.slice(1).flatMap((r, i) => { const o = { caller, row: i + 2 }; for (const [k, j] of Object.entries(ix)) o[k] = j < 0 ? "" : (r[j] ?? "").trim(); return o.college ? [cleanRow(o)] : []; });
    const shares = (a, b) => a.phones.some((p) => b.phones.some((x) => x.n === p.n)) || a.emails.some((e) => b.emails.includes(e)), bare = (a) => !a.phones.length && !a.emails.length;
    const take = (test) => { for (const n of incoming) if (!found.has(n)) { const o = test(n); if (o && !used.has(o.id)) { used.add(o.id); found.set(n, o); } } };
    const free = (n) => (byName.get(key(n.raw)) ?? []).filter((l) => !used.has(l.id));
    take((n) => { const o = byRow.get(n.row); return o && key(o.raw) === key(n.raw) && (shares(o, n) || (bare(o) && bare(n))) ? o : null; });
    take((n) => free(n).find((o) => shares(o, n)));
    take((n) => { const o = byRow.get(n.row); return o && key(o.raw) === key(n.raw) ? o : null; });
    take((n) => { const f = free(n).filter((o) => bare(o) || bare(n)); return f.length === 1 ? f[0] : null; });
    for (const n of incoming) {
      const old = found.get(n);
      if (old) {
        let ch = 0; for (const p of n.phones) if (!old.phones.some((x) => x.n === p.n)) { old.phones.push(p); ch = 1; } for (const e of n.emails) if (!old.emails.includes(e)) { old.emails.push(e); ch = 1; }
        const note = st.sheet.find((x) => x.id === old.id);   // set here in the app, so the app's result wins
        if (!note && n.status && (n.status !== old.status || (n.comment && n.comment !== old.comment))) { old.status = n.status; if (n.comment) old.comment = n.comment; if (n.last) old.last = n.last; ch = 1; }
        if (old.row !== n.row) { old.row = n.row; if (note) note.row = n.row; moved++; dirty.set(old.id, old); } if (ch) { updated++; dirty.set(old.id, old); index(old); } continue;
      }
      const id = `${caller}-${n.row}`, l = { ...n, id: leads.has(id) ? `${id}-${uid()}` : id, reg: null, regLast: null, strength: null, strengthFrom: "", strengthOk: false }; leads.set(l.id, l); dirty.set(l.id, l); index(l); added++; if (l.nameState === "check") check++;
    }
    const gone = mine.filter((l) => !used.has(l.id)).length;
    save(); emit("reload", {}); return { added, updated, moved, gone, check, rows: incoming.length };
  }
  function parse(t) { const out = []; let row = [], f = "", q = false; t = t.replace(/^\ufeff/, ""); const sep = t.slice(0, 2000).split("\n")[0].includes("\t") ? "\t" : ","; for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; } else if (c === '"') q = true; else if (c === sep) { row.push(f); f = ""; } else if (c === "\n") { row.push(f.replace(/\r$/, "")); out.push(row); row = []; f = ""; } else f += c; } if (f || row.length) { row.push(f); out.push(row); } return out; }

  // One lead for trying calls out, set as TEST_LEAD="College|mobile|whose sheet|contact". Added once.
  const addTestLead = (text) => { const [college, phone, caller, contact] = String(text ?? "").split("|").map((x) => x.trim()), n = last10(phone); if (!college || n.length !== 10 || !leads.size || (byNumber.get(n) ?? []).some((i) => leads.get(i).source === "manual")) return false; routes["POST lead"]({}, { college, phone: n, caller, contact }); return true; };
  const newest = () => { let l = null; for (const x of leads.values()) if (x.source === "manual") l = x; return l && view(l); };
  return { bus, flush, addTestLead, newest, size: () => leads.size, pairKey: st.pairKey, has: (d) => !!S.callers[d], setPhones: (d, n) => { if (n) phones.set(d, n); else phones.delete(d); emit("phones", { desk: d, phones: n }); },
    hello: (d) => ({ type: "hello", active: activeView(d), stats: stats(d), phones: phones.get(d) ?? 0, at: Date.now() }),
    // d is the person using the dashboard or phone.
    handle(method, name, q, b, d) { const f = routes[`${method} ${name}`]; if (!f) throw fail("Not found", 404); return f(q ?? {}, b ?? {}, d); } };
}
