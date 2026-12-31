import { gunzipSync } from "node:zlib";
export const dynamic = "force-dynamic";
type Store = { handle(m: string, n: string, q: Record<string, string>, b: unknown, desk: string): unknown; has(d: string): boolean };
const run = async (req: Request, ctx: { params: Promise<{ path: string[] }> }) => {
  const g = globalThis as unknown as { __store: Store; __net: () => unknown };
  const { path } = await ctx.params, url = new URL(req.url), name = path.join("/");
  try {
    if (name === "network") return Response.json(g.__net());
    let body: unknown = null, desk = ""; try { desk = decodeURIComponent(req.headers.get("x-desk") ?? ""); } catch {}
    if (!g.__store.has(desk)) desk = "";
    if (req.method !== "GET") body = req.headers.get("x-packed") ? JSON.parse(gunzipSync(Buffer.from(await req.arrayBuffer()), { maxOutputLength: 80e6 }).toString()) : await req.json().catch(() => ({}));
    return Response.json((await g.__store.handle(req.method, name, Object.fromEntries(url.searchParams), body, desk)) ?? { ok: 1 });
  } catch (e) {
    const x = e as Error & { code?: unknown }, mine = typeof x.code === "number"; if (!mine) console.error(x);
    return Response.json({ error: mine ? x.message : "Something went wrong on the dashboard" }, { status: mine ? (x.code as number) : 500 });
  }
};
export { run as GET, run as POST, run as PATCH, run as PUT };
