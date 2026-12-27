const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Cross-Origin-Resource-Policy": "same-origin",
};

export function reply(status, body = null, extra = {}) {
  return new Response(body, { status, headers: { ...headers, ...extra } });
}

function json(value) {
  return reply(200, JSON.stringify(value), { "Content-Type": "application/json" });
}

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const maxSize = 16 * 1024 * 1024;

export async function revisions(request, db, storage) {
  const params = new URL(request.url).searchParams;
  if (request.method === "GET") {
    if (!params.has("id")) {
      const list = await db.prepare("SELECT * FROM revisions ORDER BY created DESC, rowid DESC").all();
      return json(list.results);
    }
    const id = params.get("id");
    if (!uuid.test(id)) return reply(400);
    const row = await db.prepare("SELECT id FROM revisions WHERE id=?").bind(id).first();
    if (!row) return reply(404);
    const data = await storage.read(id);
    return data ? reply(200, data, { "Content-Type": "application/octet-stream" }) : reply(404);
  }
  if (request.method !== "POST") return reply(405);
  const branch = params.get("branch");
  let name;
  try { name = decodeURIComponent(request.headers.get("X-Save-Name") || ""); }
  catch { return reply(400); }
  const day = Number(params.get("day"));
  const digest = params.get("digest");
  if (!uuid.test(branch) || !name || name.length > 512 || !Number.isSafeInteger(day) ||
      !/^[a-f0-9]{64}$/.test(digest)) return reply(400);
  if (Number(request.headers.get("Content-Length")) > maxSize) return reply(413);
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length > maxSize) return reply(413);
  if (bytes[0] !== 31 || bytes[1] !== 139) return reply(400);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  const actual = Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, "0")).join("");
  if (actual !== digest) return reply(400);

  const latest = await db.prepare(
    "SELECT id, digest, name FROM revisions WHERE branch=? ORDER BY created DESC, rowid DESC LIMIT 1"
  ).bind(branch).first();
  if (latest?.digest === digest && latest.name === name) return json({ id: latest.id });
  const id = crypto.randomUUID();
  const insert = db.prepare(
    "INSERT INTO revisions(id, branch, name, day, created, digest) VALUES (?, ?, ?, ?, ?, ?)"
  ).bind(id, branch, name, day, Date.now(), digest);
  await storage.commit(id, bytes, insert, branch);
  return json({ id });
}
