// Runs the dashboard and the live connection to the phones on one port.
import { createServer } from "node:http";
import { networkInterfaces } from "node:os";
import { createHmac, createHash, timingSafeEqual } from "node:crypto";
import next from "next";
import { WebSocketServer } from "ws";
import { createStore } from "./lib/store.mjs";
import { openStorage } from "./lib/storage.mjs";
import { loginPage, setupPage } from "./lib/login.mjs";

const dev = process.argv.includes("--dev"), port = Number(process.env.PORT ?? 3000);
// Online, everyone signs in with the team password. On a laptop, that laptop is trusted and phones use a 6-digit code.
const hosted = !!process.env.RENDER || process.env.HOSTED === "1", password = process.env.TEAM_PASSWORD ?? "";
const locked = hosted && password.length < 10; if (locked) console.warn("\n  LOCKED: set TEAM_PASSWORD (10 characters or more). Nobody can sign in until then.\n");
if (hosted && !process.env.DATABASE_URL) console.warn("\n  WARNING: DATABASE_URL is not set. Changes will be lost when the server restarts.\n");

const storage = await openStorage(), store = (globalThis.__store = await createStore(storage, { hosted }));
if (process.env.TEST_LEAD && store.addTestLead(process.env.TEST_LEAD)) console.log("  Test lead added");
const addresses = () => Object.entries(networkInterfaces()).flatMap(([name, a]) => (a ?? []).filter((x) => x.family === "IPv4" && !x.internal).map((x) => ({ name, ip: x.address })))
  .sort((a, b) => /virtual|vethernet|vmware|wsl|docker/i.test(a.name) - /virtual|vethernet|vmware|wsl|docker/i.test(b.name) || !/^192\.168\./.test(a.ip) - !/^192\.168\./.test(b.ip));
globalThis.__net = () => ({ hosted, saved: storage.kind === "postgres" || !hosted, key: store.pairKey, addresses: hosted ? [] : addresses().map((a) => ({ name: a.name, url: `http://${a.ip}:${port}` })) });

const same = (a, b) => { const h = (x) => createHash("sha256").update(String(x)).digest(); return timingSafeEqual(h(a), h(b)); };
const sign = (exp) => createHmac("sha256", `${password}|${store.pairKey}`).update(`desk|${exp}`).digest("hex");
const cookie = (req, name) => new RegExp(`(?:^|; )${name}=([^;]+)`).exec(req.headers.cookie ?? "")?.[1];
const signedIn = (req) => { const [exp, mac] = (cookie(req, "desk_session") ?? "").split("."); return !!mac && Number(exp) > Date.now() && same(mac, sign(exp)); };
const local = (req) => !hosted && /^(::1|127\.|::ffff:127\.)/.test(req.socket.remoteAddress ?? "");
const proto = hosted ? "https" : "http", secure = hosted && process.env.INSECURE_COOKIES !== "1" ? "; Secure" : "";

const tries = new Map();   // slows down guessing
const who = (req) => (hosted ? String(req.headers["x-forwarded-for"] ?? "").split(",")[0].trim() : "") || req.socket.remoteAddress;
const blocked = (req) => ["all", who(req)].some((k) => { const t = tries.get(k); return t && Date.now() - t.at < 6e4 && t.n >= (k === "all" ? 60 : 10); });
const wrong = (req) => { if (tries.size > 5000) tries.clear(); for (const k of ["all", who(req)]) { const t = tries.get(k), old = !t || Date.now() - t.at >= 6e4; tries.set(k, { n: old ? 1 : t.n + 1, at: old ? Date.now() : t.at }); } };

function trusted(req) {   // stops other websites reaching in
  const host = req.headers.host ?? "", name = host.split(":")[0], ours = ["localhost", "127.0.0.1", process.env.RENDER_EXTERNAL_HOSTNAME, process.env.PUBLIC_HOST, ...(hosted ? [] : addresses().map((a) => a.ip))];
  if (!ours.includes(name)) return false;
  try { return !req.headers.origin || new URL(req.headers.origin).host === host; } catch { return false; }
}
function allowed(req) {
  if (local(req) || (hosted && signedIn(req))) return true;
  const code = req.headers["x-pair"] ?? new URL(req.url, "http://x").searchParams.get("pair") ?? cookie(req, "pair"); if (!code || blocked(req)) return false;
  if (same(code, store.pairKey)) return true; wrong(req); return false;
}
const text = (req, max) => new Promise((ok, no) => { let t = ""; req.on("data", (d) => { t += d; if (t.length > max) { no(new Error("too long")); req.destroy(); } }); req.on("end", () => ok(t)); req.on("error", no); });

const app = next({ dev, hostname: "localhost", port }), handle = app.getRequestHandler();
await app.prepare();
const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://x"), path = url.pathname, html = (code, body) => { res.writeHead(code, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" }); res.end(body); };
  if (path === "/healthz") return res.end("ok");
  res.setHeader("x-frame-options", "DENY"); res.setHeader("x-content-type-options", "nosniff"); res.setHeader("referrer-policy", "same-origin"); res.setHeader("x-robots-tag", "noindex, nofollow");
  if (!trusted(req)) { res.writeHead(403); return res.end("Not allowed"); }
  if (locked) return html(503, setupPage(!!process.env.DATABASE_URL));   // no password yet, so nothing is reachable
  if (hosted && path === "/login" && req.method === "POST") {
    if (blocked(req)) return html(429, loginPage("Too many tries. Wait a minute and try again."));
    const given = new URLSearchParams(await text(req, 2000).catch(() => "")).get("password") ?? "";
    if (!same(given, password)) { wrong(req); return html(401, loginPage("That password is not right.")); }
    const exp = Date.now() + 14 * 864e5; res.writeHead(303, { location: "/", "set-cookie": `desk_session=${exp}.${sign(exp)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${14 * 86400}${secure}` }); return res.end();
  }
  if (path === "/logout") { res.writeHead(303, { location: "/", "set-cookie": `desk_session=; Path=/; HttpOnly; Max-Age=0${secure}` }); return res.end(); }
  const open = path === "/phone" || path.startsWith("/phone/") || path.startsWith("/_next/static/") || path === "/favicon.ico";   // these hold no data
  if (!open && !allowed(req)) {
    if (path.startsWith("/api/")) { res.writeHead(401, { "content-type": "application/json" }); return res.end(JSON.stringify({ error: hosted && !req.headers["x-pair"] ? "You have been signed out. Refresh this page and sign in again." : hosted ? "This device is not paired. Scan the code in Setup on the dashboard." : "This device is not paired. Enter the pairing code from the dashboard." })); }
    return hosted ? html(200, loginPage("")) : html(401, "This dashboard opens only on the laptop that runs it. On a phone, open /phone.");
  }
  if (path === "/phone" || path === "/phone/") req.url = "/phone/index.html" + url.search;
  handle(req, res);
});
const deskOf = (v) => { try { v = decodeURIComponent(v ?? ""); } catch { v = ""; } return store.has(v) ? v : ""; };
const wss = new WebSocketServer({ noServer: true, maxPayload: 1024 }), upgrade = app.getUpgradeHandler();
server.on("upgrade", (req, sock, head) => {
  const url = new URL(req.url, "http://x"); if (url.pathname !== "/live") return dev ? upgrade(req, sock, head) : sock.destroy();
  if (locked || !trusted(req) || !allowed(req)) return sock.end("HTTP/1.1 401 Unauthorized\r\n\r\n");
  wss.handleUpgrade(req, sock, head, (ws) => { ws.role = url.searchParams.get("role") === "phone" ? "phone" : "screen"; ws.desk = deskOf(url.searchParams.get("desk")); ws.alive = true; wss.emit("connection", ws); });
});
const live = (f) => [...wss.clients].filter((c) => c.readyState === 1 && f(c)), count = (d) => store.setPhones(d, live((c) => c.role === "phone" && c.desk === d).length);
wss.on("connection", (ws) => { ws.send(JSON.stringify(store.hello(ws.desk))); if (ws.role === "phone") { count(ws.desk); const l = store.newest(); if (l) ws.send(JSON.stringify({ type: "lead", lead: l })); }   // lets the phone learn numbers added while it was away
  ws.on("pong", () => (ws.alive = true)); ws.on("close", () => ws.role === "phone" && count(ws.desk)); ws.on("error", () => {}); });
store.bus.on("event", (e) => {
  const m = JSON.stringify(e), to = live((c) => !("desk" in e) || c.desk === e.desk);
  if (e.type === "dial") to.filter((c) => c.role === "phone").at(-1)?.send(m);   // only the phone that connected last makes the call
  else for (const c of to) c.send(m);
});
setInterval(() => { for (const c of wss.clients) { if (!c.alive) { c.terminate(); continue; } c.alive = false; c.ping(); } }, 15000).unref();
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, async () => { await store.flush(); await storage.close(); process.exit(0); });
server.listen(port, "0.0.0.0", () => { console.log(`\n  ${store.size()} leads, saved in ${storage.kind}\n  Dashboard:      ${hosted ? `https://${process.env.RENDER_EXTERNAL_HOSTNAME ?? "your address"}` : `http://localhost:${port}`}`); if (hosted) return; for (const a of addresses()) console.log(`  Phone address:  ${proto}://${a.ip}:${port}   (${a.name})`); console.log(`  Pairing code:   ${store.pairKey}\n`); });
