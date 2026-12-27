import { revisions, reply } from "../../../cloud/revisions.js";

const lifetime = 30 * 86400;
const cookie = "__Host-tokyo-session";
const chunkSize = 512 * 1024;

async function hash(value) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2, "0")).join("");
}

function sessionCookie(value, age) {
  return reply(204, null, {
    "Set-Cookie": `${cookie}=${value}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=${age}`,
  });
}

function storage(db) {
  return {
    async read(id) {
      const rows = await db.prepare("SELECT data FROM chunks WHERE revision=? ORDER BY part").bind(id).raw();
      if (!rows.length) return null;
      return new Blob(rows.map(([data]) => new Uint8Array(data)));
    },
    async commit(id, bytes, insert, branch) {
      const writes = [insert];
      const chunk = db.prepare("INSERT INTO chunks(revision, part, data) VALUES (?, ?, ?)");
      for (let start = 0; start < bytes.length; start += chunkSize) {
        writes.push(chunk.bind(id, start / chunkSize, bytes.slice(start, start + chunkSize).buffer));
      }
      // Keep the most recent 20 revisions of each independent local slot.
      writes.push(db.prepare(`DELETE FROM revisions WHERE id IN (
        SELECT id FROM revisions WHERE branch=? ORDER BY created DESC, rowid DESC LIMIT -1 OFFSET 20
      )`).bind(branch));
      await db.batch(writes);
    },
  };
}

export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  const local = ["127.0.0.1", "localhost"].includes(url.hostname);
  if (!local && url.origin !== "https://train.akioi.dev") return reply(403);
  if (request.headers.get("X-Tokyo-Rail") !== "1") return reply(403);
  const origin = request.headers.get("Origin");
  if ((request.method !== "GET" || origin) && origin !== url.origin) return reply(403);
  const db = env.TRAIN_SAVES;
  if (!db) return reply(503);
  try {
    if (url.pathname === "/api/saves/login" && request.method === "POST") {
      if (Number(request.headers.get("Content-Length")) > 128) return reply(401);
      const key = await request.text();
      if (!/^[a-f0-9]{64}$/.test(key)) return reply(401);
      const owner = await db.prepare("SELECT singleton FROM owner WHERE digest=?").bind(await hash(key)).first();
      if (!owner) return reply(401);
      const token = crypto.randomUUID() + crypto.randomUUID();
      await db.batch([
        db.prepare("DELETE FROM sessions WHERE expires<=?").bind(Date.now()),
        db.prepare("INSERT INTO sessions VALUES (?, ?)").bind(await hash(token), Date.now() + lifetime * 1000),
      ]);
      return sessionCookie(token, lifetime);
    }
    const value = request.headers.get("Cookie")?.match(/(?:^|;\s*)__Host-tokyo-session=([a-f0-9-]{72})(?:;|$)/)?.[1];
    if (!value) return reply(401);
    const digest = await hash(value);
    if (url.pathname === "/api/saves/logout" && request.method === "POST") {
      await db.prepare("DELETE FROM sessions WHERE digest=?").bind(digest).run();
      return sessionCookie("", 0);
    }
    if (url.pathname !== "/api/saves") return reply(404);
    const session = await db.prepare("SELECT expires FROM sessions WHERE digest=? AND expires>?").bind(digest, Date.now()).first();
    if (!session) return reply(401);
    return await revisions(request, db, storage(db));
  } catch {
    return reply(503);
  }
}
