// Turns one raw calling-sheet row into a tidy lead: proper college name,
// separate phone numbers, separate emails, state and city the right way round.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
let ACR = new Set();
try { ACR = new Set(JSON.parse(readFileSync(join(here, "acronyms.json"), "utf8"))); } catch {}
export const setAcronyms = (list) => { ACR = new Set(list); };

const WORDS = ["engineering","technology","management","institute","institutes","institution","institutions","institutional","university","universities","college","colleges","science","sciences","commerce","polytechnic","education","educational","pharmacy","pharmaceutical","research","government","women","studies","technical","mahavidyalaya","academy","medical","nursing","agriculture","computer","applications","architecture","business","degree","autonomous","national","international","information","professional","memorial","vidyapeeth"];
const WORDSET = new Set(WORDS);
// Real words that look close to one above but must stay as they are.
const KEEP = new Set(["biosciences","bioengineering","pharma","technic","polytechnical","istituto","constitute","engineer","engineers","scientific","technological","technologies","institutional","universal","agricultural","computers","computing","nationals","graduate","collegiate","manager","managers","educare","academics","academia","academic","commercial","applied","professionals","pharmaceuticals","researchers"]);
const ALIAS = { engg:"Engineering", engg_:"Engineering", eng:"Engineering", enggineering:"Engineering", inst:"Institute", insti:"Institute", instt:"Institute", clg:"College", collage:"College", univ:"University", uni:"University", govt:"Government", gov:"Government", mgmt:"Management", mgt:"Management", edu:"Education", poly:"Polytechnic", tech:"Technology", sci:"Science", comm:"Commerce", mahavidhyalaya:"Mahavidyalaya", mahavidyalay:"Mahavidyalaya", mahavidhyalay:"Mahavidyalaya", mahavidyala:"Mahavidyalaya", uttranchal:"Uttaranchal", dept:"Department", womens:"Women's" };
const SMALL = new Set(["of","and","for","the","in","at","to","on","by","with","de","ki","ke"]);
const TITLES = { dr:"Dr.", st:"St.", smt:"Smt.", shri:"Shri", sri:"Sri", shree:"Shree", prof:"Prof.", ms:"MS", pt:"Pt.", km:"Km." };
const NOT_ACR = new Set(["dr","st","smt","mr","mrs","sh","bk","kd","nr","ltd","pvt","dist","shri","sri","km","pt"]);
const KIND = /\b(college|institute|university|polytechnic|school|mahavidyalaya|academy|campus|vidyapeeth|institution|institutions|institutes|faculty|vishwavidyalaya|vidyalaya|colleges|department|centre|center|sansthan|foundation|hospital|vidyapith|gurukul)\b/i;
const FAMOUS = /^(nit|iit|iim|iiit|iiitdm|iiitd|iiser|aiims|ihm|nid|nift|bits|vit|icfai|gitam|iittm|iift|ism|xlri|xim|isi|nlu|niper|dseu|srm)\b/i;
const JUNK = /^(dnp|na|n\/a|#n\/a|nan|test|call|interested|others?|invalid|-|\.)\b|dnp\/call/i;

function lev(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  let p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const c = [i];
    for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    p = c;
  }
  // Two swapped letters ("Buisness") count as one mistake.
  if (p[b.length] === 2 && a.length === b.length && [...a].sort().join("") === [...b].sort().join("")) return 1;
  return p[b.length];
}
function fixWord(w) {
  const l = w.toLowerCase();
  if (l.length < 6 || WORDSET.has(l) || KEEP.has(l)) return null;
  let best = null, bd = 9;
  for (const g of WORDS) {
    if (g.length < 6 || g[0] !== l[0]) continue;
    const d = lev(l, g);
    if (d < bd) { bd = d; best = g; }
  }
  const max = l.length >= 9 ? 2 : 1;
  if (bd > max) return null;
  if (best.replace(/s$/, "") === l.replace(/s$/, "")) return null;
  return best[0].toUpperCase() + best.slice(1);
}
const cap = (w) => w.replace(/(^|[-'’&/(])([a-z])/g, (m, a, b, i) => (/['’]/.test(a) && i > 0 && w.length - i <= 2 ? m : a + b.toUpperCase()));

function wordCase(word, i, shouting) {
  const m = word.match(/^([("'\[]*)(.*?)([)"'\],.:;]*)$/);
  let [, pre, core, post] = m;
  if (!core) return word;
  const low = core.toLowerCase(), bare = low.replace(/\./g, "");
  if (/^([a-z]\.)+[a-z]?$/i.test(core + (post.startsWith(".") ? "." : ""))) return pre + core.toUpperCase() + post;
  if (TITLES[bare] && !/[)]/.test(post) && !(bare === "ms" && !shouting)) return pre + TITLES[bare] + post.replace(/^\./, "");
  if (ALIAS[bare]) return pre + ALIAS[bare] + post.replace(/^\./, "");
  if (i > 0 && SMALL.has(low)) return pre + low + post;
  if (/^[a-z]+$/i.test(core)) {
    const f = fixWord(core);
    if (f) return pre + f + post;
    if (WORDSET.has(low)) return pre + cap(low) + post;
    if (ACR.has(low) || (core.length > 1 && core.length <= 6 && !/[aeiouy]/.test(low) && !NOT_ACR.has(low))) return pre + core.toUpperCase() + post;
    if (!shouting && core.length <= 7 && core === core.toUpperCase() && core.length > 1) return pre + core + post;
    if (shouting && core.length <= 2 && core.length > 1) return pre + core.toUpperCase() + post;
    if (!shouting && /[a-z][A-Z]/.test(core) && !/^[A-Z][a-z]+[A-Z][a-z]+$/.test(core)) return pre + cap(low) + post;
    if (/^[A-Z][a-z]+[A-Z][a-z]+$/.test(core)) return pre + core + post;
    return pre + cap(low) + post;
  }
  return pre + (shouting || core === low ? cap(low) : core) + post;
}

export function cleanName(raw) {
  const orig = String(raw ?? "").trim();
  let s = orig.replace(/[\u200e\u200f\ufeff]/g, "").replace(/\u00a0/g, " ").replace(/[’‘`]/g, "'").replace(/\s+/g, " ").trim();
  if (!s || JUNK.test(s)) return { name: "", status: "check" };
  s = s.split(" | ")[0];
  s = s.replace(/^\(?[A-Z]?-?\d{3,6}\s*[-:.)]?\s*(?=[A-Za-z])/i, "");                       // college codes such as 200094-
  s = s.replace(/[,;(\s]*\b(postal address|address|mob\.?|mobile|ph\.?\s*no|phone|e-?mail|www\.)\b.*$/i, "");
  s = s.replace(/[,\s]+(at\s*[/&.]?\s*(po|post)\b|a\/p\b|tal\b|tal[.&\-,]|taluka\b|tq\b|dist\b|dist[.\-]|district\b|po[.:]|near\b|opp\b|plot\b|survey\b).*$/i, "");
  s = s.replace(/(\b(?:college|institute|university|mahavidyala?ya?|mahavidhyala?ya?|polytechnic|school|campus)\b.*?)[,\s]+(vill(?:age)?|tehsil|teh|tah|distt|street number|post(?!\s*-?\s*grad))\b.*$/i, "$1");
  s = s.replace(/\b((?:[A-Za-z]\.)+)(?=[A-Za-z]{3,})/g, "$1 ").replace(/\b(Dr|Smt|St|Prof)\.(?=[A-Za-z])/gi, "$1. ").replace(/ n (?=[a-z])/g, " and ");
  s = s.replace(/\s*,\s*/g, ", ").replace(/([a-z])\.(?=[A-Z][a-z])/g, "$1. ").replace(/\s*&\s*/g, " & ").replace(/\s*\(\s*/g, " (").replace(/\s*\)/g, ")");
  s = s.replace(/[\s,;:\-–.]+$/g, (m) => (/\b[A-Z]$/.test(s.slice(0, -m.length)) && m === "." ? "." : "")).trim();
  const letters = s.replace(/[^A-Za-z]/g, "");
  const shouting = letters.length > 7 && letters === letters.toUpperCase() && /\s/.test(s);
  s = s.split(" ").map((w, i) => wordCase(w, i, shouting)).join(" ");
  // Drop address parts that follow the college name.
  const parts = s.split(", ");
  if (parts.length > 1) {
    const k = parts.findIndex((p) => KIND.test(p));
    if (k >= 0) {
      let end = k + 1;
      while (end < parts.length && /^(arts?|science|sciences|commerce|law|management|technology|engineering|humanities|pharmacy|education|and|&|research|studies|computer|music|agriculture)\b/i.test(parts[end])) end++;
      const tail = parts.slice(end).filter((p) => /^[A-Za-z .()'-]+$/.test(p) && p.split(" ").length <= 3 && !/\b(road|sector|area|phase|nagar|colony|marg|street|zone|chowk|bypass)\b/i.test(p));
      s = [...parts.slice(0, end), ...tail.slice(0, 1)].join(", ");
    }
  }
  s = s.replace(/\(\s*\)/g, "").replace(/\s+/g, " ").replace(/[\s,;:\-–]+$/, "").trim();
  if ((s.match(/\(/g) || []).length > (s.match(/\)/g) || []).length) s = s.replace(/\s*\([^()]*$/, "").trim() || s;
  const words = s.split(/\s+/);
  const vague = !KIND.test(s) && !(FAMOUS.test(s) && words.length > 1) && !/\b(engineering|management|technology|tech|mahila|studies|bschool)\b/i.test(s);
  const bad = vague || s.length > 95 || s.length < 4 || /\d{3,}|@|\bwww\b|\broad\b/i.test(s);
  return { name: s, status: bad ? "check" : s === orig ? "ok" : "fixed" };
}

export function phonesFrom(...fields) {
  const mob = [], land = [];
  for (const f of fields) {
    let t = String(f ?? "").replace(/^(\d+)\.0$/, "$1");
    if (!t || /^#/.test(t)) continue;
    t = t.replace(/(?<!\d)(?:\+?\s?91[\s-]*|0)?([6-9](?:[\s-]?\d){9})(?!\d)/g, (_, n) => { const d = n.replace(/\D/g, ""); if (!mob.includes(d)) mob.push(d); return " | "; });
    for (const m of t.matchAll(/(?:\+?91[\s-]+)?\(?0?\d{2,5}\)?[\s-]*\d{5,8}(?!\d)/g)) {
      let d = m[0].replace(/\D/g, "").replace(/^91(?=\d{10})/, "").replace(/^0+/, "");
      if (d.length === 10 && !land.includes(d) && !mob.includes(d)) land.push(d);
    }
  }
  const real = (n) => !/(\d)\1{6}/.test(n);   // 9999999999 and the like are fillers
  return [...mob.filter(real).map((n) => ({ n, kind: "mobile", state: "" })), ...land.filter(real).map((n) => ({ n, kind: "landline", state: "" }))];
}

const DOMFIX = { "gmail.co":"gmail.com","gmail.con":"gmail.com","gmail.cm":"gmail.com","gmial.com":"gmail.com","gamil.com":"gmail.com","gmai.com":"gmail.com","gmail.comm":"gmail.com","yahoo.co":"yahoo.com","yaho.com":"yahoo.com","rediffmail.co":"rediffmail.com","redifmail.com":"rediffmail.com" };
export function emailsFrom(...fields) {
  const out = [];
  for (const f of fields) for (const m of String(f ?? "").matchAll(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g)) {
    let e = m[0].toLowerCase().replace(/^[.\-_]+|[.\-]+$/g, "");
    const [u, d] = e.split("@"); e = `${u}@${DOMFIX[d] ?? d}`;
    if (!out.includes(e)) out.push(e);
  }
  return out;
}

const STATES = ["andhra pradesh","arunachal pradesh","assam","bihar","chhattisgarh","chattisgarh","goa","gujarat","haryana","himachal pradesh","jharkhand","karnataka","kerala","madhya pradesh","maharashtra","manipur","meghalaya","mizoram","nagaland","odisha","orissa","punjab","rajasthan","sikkim","tamil nadu","tamilnadu","telangana","tripura","uttar pradesh","up","uttarakhand","west bengal","delhi","new delhi","jammu and kashmir","jammu & kashmir","ladakh","puducherry","pondicherry","chandigarh","mp","ap","tn"];
const STFIX = { up:"Uttar Pradesh", mp:"Madhya Pradesh", ap:"Andhra Pradesh", tn:"Tamil Nadu", chattisgarh:"Chhattisgarh", orissa:"Odisha", tamilnadu:"Tamil Nadu", "new delhi":"Delhi", pondicherry:"Puducherry", "jammu & kashmir":"Jammu and Kashmir" };
const tidy = (v) => { const t = String(v ?? "").replace(/\s+/g, " ").trim(); return /^(#.*|na|n\/a|nan|-|none|general|admin|others?)$/i.test(t) ? "" : t; };
const isState = (v) => STATES.includes(v.toLowerCase());
const ROLE = /\b(principal|professor|placement|tpo|registrar|director|hod|dean|officer|coordinator|head|lecturer|training)\b/i;

const HOT = ["Interested", "High Intent College"];
export const STATUSES = ["Interested","High Intent College","Not Interested","Others","DNP/Call later","Invalid","Not the Right POC"];
export function normStatus(v) {
  const t = String(v ?? "").trim().toLowerCase();
  if (!t || t.startsWith("#")) return "";
  if (t.startsWith("high intent")) return "High Intent College";
  return STATUSES.find((s) => s.toLowerCase() === t) ?? (t.startsWith("dnp") ? "DNP/Call later" : "Others");
}

export function cleanRow(r) {
  const { name, status } = cleanName(r.college);
  let state = tidy(r.state), city = tidy(r.city);
  if (!isState(state) && isState(city)) [state, city] = [city, state];
  state = STFIX[state.toLowerCase()] ?? state;
  let contact = tidy(r.name), desig = tidy(r.desig);
  if (ROLE.test(contact) && desig && !ROLE.test(desig)) [contact, desig] = [desig, contact];
  if (ROLE.test(contact) && !desig) [contact, desig] = ["", contact];
  const first = normStatus(r.status), follow = normStatus(r.fstatus);
  const day = (v) => (/^\d{4}-\d\d-\d\d/.test(v ?? "") ? v.slice(0, 10) : "");
  return {
    caller: r.caller, row: r.row, college: name || String(r.college ?? "").trim(), raw: String(r.college ?? "").trim(), nameState: status, suggest: "",
    state, city, contact, desig,
    phones: phonesFrom(r.valid, r.newnum, r.newc, r.mobile), emails: emailsFrom(r.newemail, r.newc, r.email),
    // A follow-up that was not picked up does not undo an earlier "Interested".
    status: follow && !(HOT.includes(first) && ["DNP/Call later", "Others"].includes(follow)) ? follow : first, follow, comment: [tidy(r.comments), tidy(r.fcom)].filter(Boolean).join(" | "),
    last: [day(r.date), day(r.fdate)].sort().pop() ?? "",
  };
}
export const key = (s) => String(s ?? "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").replace(/\b(the|of|and)\b/g, " ").replace(/\s+/g, " ").trim();
