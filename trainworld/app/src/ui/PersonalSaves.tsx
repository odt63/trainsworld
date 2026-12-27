import { signal } from "@preact/signals";
import { useState } from "preact/hooks";
import { checkSave, listSlots, readStored } from "../workers/saveFile";

interface Revision {
  id: string;
  branch: string;
  name: string;
  day: number;
  created: number;
  digest: string;
}

const revisions = signal<Revision[]>([]);
const message = signal("");
const busy = signal(false);
const signedIn = signal(false);
const available = typeof window !== "undefined" &&
  (location.origin === "https://train.akioi.dev" || ["localhost", "127.0.0.1"].includes(location.hostname));
const endpoint = "/api/saves";
const enabled = "tokyo-cloud-enabled";

async function request(path = "", init: RequestInit = {}) {
  const response = await fetch(endpoint + path, {
    ...init, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(45000),
    headers: { "X-Tokyo-Rail": "1", ...init.headers },
  });
  if (response.status === 401) {
    signedIn.value = false;
    revisions.value = [];
    localStorage.removeItem(enabled);
    throw new Error("请使用个人密钥登录");
  }
  if (!response.ok) throw new Error(response.status === 413 ? "存档超过云端大小限制" : "云存档服务暂不可用");
  return response;
}

async function digest(bytes: Uint8Array) {
  const hash = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, "0")).join("");
}

async function refresh() {
  const data = await (await request()).json();
  if (!Array.isArray(data)) throw new Error("未连接云存档服务");
  revisions.value = data;
  signedIn.value = true;
}

// A browser slot owns its own remote history. Two devices never replace one another's work.
async function synchronize() {
  await refresh();
  let changed = false;
  let skipped = 0;
  for (const slot of await listSlots()) {
    if (slot.damaged || slot.unreadable) { skipped++; continue; }
    const key = "tokyo-cloud:" + JSON.stringify([slot.key, slot.origin]);
    let branch = localStorage.getItem(key);
    if (!branch) {
      branch = crypto.randomUUID();
      localStorage.setItem(key, branch);
    }
    const head = revisions.peek().find(item => item.branch === branch);
    if (head && localStorage.getItem(key + ":uploaded") === JSON.stringify([head.id, slot.at, slot.name])) continue;
    const stored = await readStored(slot.key);
    if (!stored || stored.damaged || stored.at !== slot.at || await checkSave(stored.bytes) !== "intact") {
      skipped++;
      continue;
    }
    if (stored.bytes.length > 16 * 1024 * 1024) { skipped++; continue; }
    const hash = await digest(stored.bytes);
    let id = head?.id;
    if (head?.digest !== hash || head.name !== slot.name) {
      const params = new URLSearchParams({ branch, day: String(stored.day), digest: hash });
      const response = await request("?" + params, {
        method: "POST", headers: { "X-Save-Name": encodeURIComponent(slot.name) }, body: stored.bytes as BodyInit,
      });
      id = (await response.json()).id;
      changed = true;
    }
    localStorage.setItem(key + ":uploaded", JSON.stringify([id, slot.at, slot.name]));
  }
  if (changed) await refresh();
  message.value = skipped ? `有 ${skipped} 个本地存档暂未同步` : "已同步 " + new Date().toLocaleTimeString();
}

async function perform(action: () => Promise<void>) {
  if (busy.peek()) return;
  busy.value = true;
  try {
    await action();
  } catch (error) {
    message.value = error instanceof Error && error.name === "Error" ? error.message : "同步中断，联网后重试";
  } finally {
    busy.value = false;
  }
}

function autoSync() {
  try {
    if (localStorage.getItem(enabled)) void perform(synchronize);
  } catch { /* Browser storage can be disabled. */ }
}

if (available) {
  window.addEventListener("online", autoSync);
  window.addEventListener("focus", autoSync);
  window.setInterval(autoSync, 60000);
  autoSync();
}

export function PersonalSaves({ open }: { open: (file: File) => void }) {
  const [history, setHistory] = useState("");
  const [expanded, setExpanded] = useState(false);
  async function restore(item: Revision, download: boolean) {
    const bytes = new Uint8Array(await (await request("?id=" + item.id)).arrayBuffer());
    if (await digest(bytes) !== item.digest) throw new Error("云端文件校验失败");
    const file = new File([bytes], item.name + ".save");
    if (!download) return open(file);
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  }
  if (!available) return null;
  const heads = revisions.value.filter((row, index, all) => all.findIndex(r => r.branch === row.branch) === index);
  return <div style={{ marginBlock: "0.5rem", maxHeight: "38vh", overflow: "auto" }}>
    <button class="btn text" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>个人云存档</button>
    <small role="status">{busy.value ? " 处理中…" : " " + message.value}</small>
    {expanded && (!signedIn.value ? <form onSubmit={event => {
      event.preventDefault();
      const input = event.currentTarget.querySelector("input")!;
      const key = input.value.trim();
      input.value = "";
      void perform(async () => {
        await request("/login", { method: "POST", body: key });
        localStorage.setItem(enabled, "1");
        signedIn.value = true;
        await synchronize();
      });
    }}>
      <p>登录后每分钟备份本浏览器的本地存档。每个槽位保留最近 20 版，每版上限 16 MiB。</p>
      <input type="password" aria-label="个人密钥" placeholder="个人密钥" autoComplete="current-password" required />
      <button class="btn text" disabled={busy.value}>登录并同步</button>
    </form> : <>
      <button class="btn text" disabled={busy.value} onClick={() => void perform(synchronize)}>立即同步</button>
      <button class="btn text" disabled={busy.value} onClick={() => void perform(async () => {
        await request("/logout", { method: "POST" });
        localStorage.removeItem(enabled);
        signedIn.value = false;
        revisions.value = [];
        message.value = "已退出";
      })}>退出登录</button>
      {!heads.length && <p>暂无云存档</p>}
      {heads.map(head => <div key={head.branch}>
        <strong>{head.name}</strong> <small>副本 {head.branch.slice(0, 6)}</small>
        <button class="btn text" onClick={() => setHistory(history === head.branch ? "" : head.branch)}>历史版本</button>
        {(history === head.branch ? revisions.value.filter(r => r.branch === head.branch) : [head]).map(row =>
          <div key={row.id}><small>第 {row.day} 天 · {new Date(row.created).toLocaleString()}</small>
            <button class="btn text" disabled={busy.value} onClick={() => void perform(() => restore(row, false))}>打开副本</button>
            <button class="btn text" disabled={busy.value} onClick={() => void perform(() => restore(row, true))}>下载</button>
          </div>)}
      </div>)}
    </>)}
  </div>;
}
