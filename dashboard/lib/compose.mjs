// Builds the email or WhatsApp message for one lead. Shared by the dashboard and the phone app.
const ord = (d) => (d > 3 && d < 21 ? "th" : ["th", "st", "nd", "rd"][d % 10] ?? "th");
export const niceDate = (iso) => { if (!iso) return ""; const [y, m, d] = iso.slice(0, 10).split("-").map(Number); return `${d}${ord(d)} ${["January","February","March","April","May","June","July","August","September","October","November","December"][m - 1]}`; };
export const indian = (n) => Number(n).toLocaleString("en-IN");
export function expected(strength, reg, pct = 30) {
  if (!strength) return null;
  const p = reg && reg >= strength * 0.25 ? Math.max(pct, 40) : pct, x = (strength * p) / 100;
  return x >= 500 ? Math.round(x / 50) * 50 : Math.round(x / 10) * 10;
}
export function templateFor(lead) {
  return lead.strengthOk && lead.strength && lead.reg != null && lead.nameState !== "check" ? "numbers" : "simple";
}
export function compose(lead, s, channel = "email", kind) {
  const tpl = kind ?? templateFor(lead), link = s.callers?.[lead.caller]?.link ?? "";
  const days = Math.max(0, Math.ceil((new Date(`${s.lastDate}T23:59:59`) - new Date()) / 864e5));
  const v = {
    college: lead.nameState === "check" || !lead.college ? "your college" : lead.college,
    strength: lead.strength ? indian(lead.strength) : "", registrations: lead.reg == null ? "" : (lead.reg < 200 ? "only " : "") + indian(lead.reg),
    expected: lead.strength ? indian(expected(lead.strength, lead.reg, s.expectedPct)) : "",
    last_date: niceDate(s.lastDate), target_date: niceDate(s.targetDate), days_left: days, link, signature: s.signature, contact: lead.contact || "Sir/Ma'am",
    // Only thanks people we have really spoken to.
    opening: ["Interested", "High Intent College", "Others"].includes(lead.status) ? (channel === "email" ? "Thank you for your interest in the Tata Crucible Campus Quiz." : "Thank you for speaking with me about the *Tata Crucible Campus Quiz*.") : (channel === "email" ? "I am writing to share the Tata Crucible Campus Quiz with your students." : "I am sharing details of the *Tata Crucible Campus Quiz* for your students."),
  };
  const T = s.templates[channel];
  const fill = (t) => t.replace(/\{(\w+)\}/g, (m, k) => (k === "student_message" ? fill(T.student) : k in v ? String(v[k]) : m));
  const real = !s.testMode || lead.source === "manual";
  const problems = [];
  if (!link) problems.push(`No registration link saved for ${lead.caller}`);
  if (channel === "email") {
    const to = real ? lead.emails[0] ?? "" : s.testEmail;
    if (!to) problems.push(real ? "No email address" : "Add your test email in Setup");
    return { tpl, to, subject: (real ? "" : "[TEST] ") + fill(T[tpl].subject), body: fill(T[tpl].body), problems, test: !real };
  }
  const mob = lead.phones.find((p) => p.kind === "mobile" && p.state === "connected") ?? lead.phones.find((p) => p.kind === "mobile" && p.state !== "invalid");
  const to = real ? mob?.n ?? "" : s.testPhone;
  if (!to) problems.push(real ? "No mobile number" : "Add your test mobile in Setup");
  return { tpl, to, body: fill(T[tpl].body), student: fill(T.student), problems, test: !real };
}
export const gmailUrl = (m, account) => `https://mail.google.com/mail/?${account ? `authuser=${encodeURIComponent(account)}&` : ""}view=cm&fs=1&to=${encodeURIComponent(m.to)}&su=${encodeURIComponent(m.subject)}&body=${encodeURIComponent(m.body)}`;
export const waUrl = (to, text) => `https://wa.me/91${to}${text ? `?text=${encodeURIComponent(text)}` : ""}`;

const STUDENT_MAIL = `Dear Students,

Registrations are open for the Tata Crucible Campus Quiz 2026-27, and registration is free.

Register here: {link}
Last date: {last_date}

What you can win:
- Internship opportunities with the TATA Group
- Cash prizes up to Rs 2.5 lakh
- Taj vouchers and mentoring from TATA
- A certificate for every participant

Open to all full-time UG and PG students aged 18+, from any stream. Registration and the prelims are online, so you can take part from home.

Regards,
Team Internshala`;
export const DEFAULTS = {
  me: "", testMode: true, testEmail: "", testPhone: "", gmailAccount: "",
  campaign: "Tata Crucible Campus Quiz 2026-27", lastDate: "2027-01-31", targetDate: "2027-01-10", expectedPct: 30,
  signature: "Thanks & Regards,\nTeam Internshala",
  callers: {},
  templates: {
    email: {
      numbers: { subject: "Tata Crucible Campus Quiz: please share with students of {college}", body: `Dear Sir/Ma'am,

{opening}

{college} has around {strength} students, and we have received {registrations} registrations so far. We are aiming for around {expected} from your college by {target_date}.

Yours is a prestigious college, and Tata is one of the biggest names in India, so this is a great opportunity for your students. Registration is free and open till {last_date}.

Could you please forward the message below to your students?

{signature}

----------

{student_message}` },
      simple: { subject: "Tata Crucible Campus Quiz: please share with students of {college}", body: `Dear Sir/Ma'am,

{opening}

We would love to see more students from {college} take part. Tata is one of the biggest names in India, so this is a great opportunity for them. Registration is free and open till {last_date}, and we are aiming to complete most registrations by {target_date}.

Could you please forward the message below to your students?

{signature}

----------

{student_message}` },
      student: STUDENT_MAIL,
    },
    whatsapp: {
      numbers: { body: `Hello Sir/Ma'am,

{opening}

*{college}* has around *{strength}* students, and we have received *{registrations}* registrations so far. We are aiming for around *{expected}* by *{target_date}*.

Registration is *free*, and registration and the prelims are *online*, so students can take part from home. The last date is *{last_date}*.

Please share the next message in your student groups. Thank you!` },
      simple: { body: `Hello Sir/Ma'am,

{opening}

We would love to see more students from *{college}* take part. Registration is *free*, and registration and the prelims are *online*, so students can take part from home. The last date is *{last_date}*.

Please share the next message in your student groups. Thank you!` },
      student: `🏆 *TATA CRUCIBLE CAMPUS QUIZ 2026–27* 🏆

Put your curiosity to work! 🧠🔥
One free registration could take you all the way to the *National Finale*.

👉 *Register now:* {link}
⏰ *Last date: {last_date}*

*What's in it for you?*
💼 Internship opportunities with the *TATA Group*
💰 Cash prizes up to *₹2.5 lakh*
🏨 Taj vouchers + mentoring from TATA
📜 Certificate for *every participant*

✅ All full-time UG & PG students (18+), any stream
🏠 Registration and prelims are online, so take part from home

Register now, then tag your smartest friend and challenge them to beat you! 😎`,
    },
  },
};
