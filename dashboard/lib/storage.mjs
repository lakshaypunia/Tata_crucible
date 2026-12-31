// Where the data is kept: files on this laptop, or Postgres when DATABASE_URL is set.
import { readFileSync, writeFileSync, renameSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

export async function openStorage({ url = process.env.DATABASE_URL, dir = join(process.cwd(), "data") } = {}) {
  return url ? postgres(url) : files(dir);
}
function files(dir) {
  mkdirSync(dir, { recursive: true }); const main = join(dir, "leads.json"), file = join(dir, "changes.json");
  const write = (f, t) => { writeFileSync(f + ".tmp", t); renameSync(f + ".tmp", f); };
  return {
    kind: "files",
    async key(make) { const f = join(dir, "key.txt"); if (!existsSync(f)) write(f, make()); return readFileSync(f, "utf8").trim(); },
    async load() {
      const base = existsSync(main) ? JSON.parse(readFileSync(main, "utf8")) : { leads: [], settings: {} }, saved = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
      this.changed = saved.leads ?? {}; const m = new Map(base.leads.map((l) => [l.id, l])); for (const [id, l] of Object.entries(this.changed)) m.set(id, l);
      return { leads: [...m.values()], base: base.settings ?? {}, state: saved.state ?? {} };
    },
    async save(leads, state) { for (const l of leads) this.changed[l.id] = l; write(file, JSON.stringify({ state, leads: this.changed })); },
    async replace(leads, settings, state) { write(main, JSON.stringify({ leads, settings })); this.changed = {}; write(file, JSON.stringify({ state, leads: {} })); },
    async close() {},
  };
}
async function postgres(url) {
  const pg = (await import("pg")).default, at = new URL(url.trim()), inside = !at.hostname.includes(".") || at.hostname === "127.0.0.1";
  at.search = "";   // addresses from Neon end with ?sslmode=…, which is set below instead
  const pool = new pg.Pool({ connectionString: at.href, ssl: inside ? false : { rejectUnauthorized: true }, max: 3, connectionTimeoutMillis: 15000 });
  pool.on("error", (e) => console.error("Database connection dropped:", e.message));
  // Its own schema, so it never touches other apps that share the database.
  await pool.query("create schema if not exists campus_caller; create table if not exists campus_caller.leads (id text primary key, data jsonb not null); create table if not exists campus_caller.state (key text primary key, data jsonb not null)");
  const putLeads = async (c, leads) => { for (let i = 0; i < leads.length; i += 1000) await c.query("insert into campus_caller.leads (id, data) select x->>'id', x from jsonb_array_elements($1::jsonb) x on conflict (id) do update set data = excluded.data", [JSON.stringify(leads.slice(i, i + 1000))]); };
  const last = {}, putState = async (c, state) => { for (const [k, v] of Object.entries(state)) { const t = JSON.stringify(v); if (last[k] === t) continue; await c.query("insert into campus_caller.state (key, data) values ($1, $2::jsonb) on conflict (key) do update set data = excluded.data", [k, t]); last[k] = t; } };
  const together = async (f) => { const c = await pool.connect(); try { await c.query("begin"); await f(c); await c.query("commit"); } catch (e) { for (const k of Object.keys(last)) delete last[k]; await c.query("rollback").catch(() => {}); throw e; } finally { c.release(); } };
  return {
    kind: "postgres",
    // The key behind sign-ins and phone pairing. Set once, so two versions running side by side during an update always agree on it.
    async key(make) { await pool.query("insert into campus_caller.state (key, data) values ('access', to_jsonb($1::text)) on conflict (key) do nothing", [make()]); return (await pool.query("select data from campus_caller.state where key = 'access'")).rows[0].data; },
    async load() { const l = await pool.query("select data from campus_caller.leads"), s = await pool.query("select key, data from campus_caller.state"); return { leads: l.rows.map((r) => r.data), base: {}, state: Object.fromEntries(s.rows.map((r) => [r.key, r.data])) }; },
    save: (leads, state) => together(async (c) => { await putLeads(c, leads); await putState(c, state); }),
    replace: (leads, settings, state) => together(async (c) => { await c.query("delete from campus_caller.leads"); await putLeads(c, leads); await putState(c, state); }),
    close: () => pool.end(),
  };
}
