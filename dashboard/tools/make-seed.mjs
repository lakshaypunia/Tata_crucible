// Builds data/leads.json from the raw sheet export (used once; daily rows come in through Import).
import { readFileSync, writeFileSync } from "node:fs";
import { cleanRow, setAcronyms, key, cleanName } from "../lib/clean.mjs";
const S = process.argv[2]; const J = (f) => JSON.parse(readFileSync(`${S}/${f}.json`, "utf8"));
const rows = J("rows"), now = J("now"), last = J("last"), known = J("known");
// Learn which short words are really abbreviations (written in capitals inside normally written names).
const up = {}, ti = {};
for (const { college } of rows) { const L = String(college).replace(/[^A-Za-z]/g, ""); if (L === L.toUpperCase()) continue;
  for (const w of String(college).match(/[A-Za-z]+/g) ?? []) if (w.length > 1 && w.length <= 7) { const k = w.toLowerCase(); if (w === w.toUpperCase()) up[k] = (up[k] ?? 0) + 1; else ti[k] = (ti[k] ?? 0) + 1; } }
const common = new Set("of and for the in at to arts law road art new city dev sai om sant jain sant shri rama guru vidya campus delhi pune degree women girls boys college school nagar state post home book music social hotel group law rural tamil nadu goa punjab india indian high smart".split(" "));
const acr = Object.keys(up).filter((k) => !common.has(k) && up[k] >= 3 && up[k] >= (ti[k] ?? 0) * 0.6);
// In names typed fully in capitals, short words never seen in normal writing are abbreviations too.
const inCaps = {}; for (const { college } of rows) { const L = String(college).replace(/[^A-Za-z]/g, ""); if (L !== L.toUpperCase()) continue; for (const w of String(college).match(/[A-Z]+/g) ?? []) if (w.length > 1 && w.length <= 5) inCaps[w.toLowerCase()] = 1; }
for (const k of Object.keys(inCaps)) if (!ti[k] && !common.has(k) && !acr.includes(k)) acr.push(k);
for (const x of JSON.parse(readFileSync(new URL("./more-acronyms.json", import.meta.url), "utf8"))) if (!acr.includes(x)) acr.push(x);   // added after reading the list
writeFileSync(new URL("../lib/acronyms.json", import.meta.url), JSON.stringify(acr.sort())); setAcronyms(acr);
const table = (a) => { const m = new Map(); const seen = new Map(); for (const [n, v] of a) { const e = n.trim().toLowerCase(); seen.set(e, Math.max(seen.get(e) ?? 0, v)); } for (const [n, v] of seen) m.set(key(n), (m.get(key(n)) ?? 0) + v); return m; };
const N = table(now), P = table(last), KN = new Map();
for (const k of known) for (const n of [k.raw, k.name, ...k.aliases]) if (!KN.has(key(n))) KN.set(key(n), k);
const reg = (T, names) => { const ks = [...new Set(names.map(key))].filter((k) => T.has(k)); return ks.length ? ks.reduce((a, k) => a + T.get(k), 0) : null; };
const out = rows.map((r) => {
  const l = cleanRow(r); const k = KN.get(key(l.raw)) ?? KN.get(key(l.college));
  if (k) { l.nameState = k.name === l.raw ? "ok" : "fixed"; l.college = k.name; }
  const names = [l.raw, l.college, ...(k?.aliases ?? [])];
  l.reg = reg(N, names); l.regLast = reg(P, names);
  const n = (v) => (/^\d+(\.0)?$/.test(v ?? "") ? parseInt(v) : null); l.reg ??= n(r.reg); l.regLast ??= n(r.prev);
  l.strength = k?.strength ?? null; l.strengthFrom = k ? k.source.replace(/^Published: /, "") || "Estimate, not checked" : ""; l.strengthOk = !!k?.source;
  l.id = `${l.caller}-${l.row}`; return l;
});
// Suggest a proper name for vague ones from other rows that use the same college email domain.
const FREE = /^(gmail|yahoo|rediffmail|hotmail|outlook|live|ymail|icloud|rediff|nic|gov|aol|msn|googlemail)\./;
const dom = new Map(), doms = (l) => l.emails.map((e) => e.split("@")[1]).filter((d) => !FREE.test(d) && !/(\.gov\.in|nic\.in)$/.test(d));
for (const l of out) if (l.nameState !== "check") for (const d of new Set(doms(l))) { const m = dom.get(d) ?? new Map(); m.set(l.college, (m.get(l.college) ?? 0) + 1); dom.set(d, m); }
for (const l of out) if (l.nameState === "check") for (const d of doms(l)) { const m = dom.get(d); if (!m || m.size > 3) continue; const [[n, c]] = [...m].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length); if (m.size === 1 || c > 1) { l.suggest = n; break; } }
writeFileSync(new URL("../data/leads.json", import.meta.url), JSON.stringify({ settings: JSON.parse(readFileSync(`${process.argv[2]}/settings.json`, "utf8")), leads: out }));
const c = (f) => out.reduce((a, l) => ((a[f(l)] = (a[f(l)] ?? 0) + 1), a), {});
console.log(out.length, c((l) => l.nameState), "suggest", out.filter((l) => l.suggest).length, "acr", acr.length, "phones", c((l) => Math.min(l.phones.length, 4)), "emails", c((l) => Math.min(l.emails.length, 3)), "reg", out.filter((l) => l.reg != null).length, "strength", out.filter((l) => l.strengthOk).length, out.filter((l) => l.strength).length);
if (process.argv[3]) { const pick = (s, n) => out.filter((l) => l.nameState === s).filter((_, i, a) => i % Math.floor(a.length / n) === 0).slice(0, n);
  for (const l of pick("fixed", 90)) console.log("F", JSON.stringify(l.raw), "=>", l.college);
  for (const l of pick("check", 60)) console.log("C", JSON.stringify(l.raw), "=>", l.college, l.suggest ? "?? " + l.suggest : ""); }
