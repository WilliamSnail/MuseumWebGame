// ================================================================
//  公告的小入口：收發送、更正、撤回、查狀態（決定 0293，docs/操作/公告從Homelab發.md）
//  這支沒有任何相依：Functions（announce_in.js）接 Firestore 和 Discord，假的接收端和測試接記憶體，跑的是同一份判斷。
//  - 鑰匙只放 SHA-256，固定時間比。沒設鑰匙就全部拒絕。只發得到公告頻道，送來的資料不能指定頻道。
//  - 沒有每天幾則的上限（翊文 12-29）。
//  - 同一個編號只發一次；同編號、字不一樣就拒絕。Discord 明確說沒收（4xx）的可以用同一個編號再送。
//  - 逾時、斷線、5xx：記「不確定」，之後同一個編號只回狀態，不重發。
//  - 更正、撤回只動得到這裡自己發過的。
//  不寫進 discordOutbox：那邊一建文件就被 discordOutboxSend 撿去發。
// ================================================================
import { createHash, timingSafeEqual } from "node:crypto";

export const AN_MAX = 2000; // Discord 一則最多 2000 字
export const AN_STUCK_MS = 60000; // 停在「送出中」超過這麼久＝不知道有沒有送到
const ID = /^(?!__.*__$)[\p{L}\p{N}_-]{1,80}$/u; // __這種__ 是 Firestore 保留的
const HEX = /^[0-9a-f]{64}$/;
const sha = s => createHash("sha256").update(String(s), "utf8").digest("hex");

// cfg：{ hash, channel, token }。鑰匙對不對
export function anKeyOk(cfg, header) {
  const m = /^Bearer (\S{16,200})$/.exec(String(header || ""));
  const h = hashOf(cfg);
  return !!m && HEX.test(h) && timingSafeEqual(Buffer.from(sha(m[1]), "hex"), Buffer.from(h, "hex"));
}
const hashOf = cfg => String(cfg.hash || "").trim().toLowerCase(); // 貼成大寫也收
const ready = cfg => !!(cfg.token && cfg.channel && HEX.test(hashOf(cfg)));

const out = (status, ok, state, reason, extra) => ({ status, body: Object.assign({ ok, state, reason: reason || "" }, extra || {}) });
const stateOf = (d, now) => (d.state === "sending" && now - d.startedAt > AN_STUCK_MS ? "unsure" : d.state);
const view = (id, d, now) => ({ id, state: stateOf(d, now), kind: d.kind, at: d.at, text: d.text, changed: d.changed || "" });

// Discord 的結果：sent｜failed（明確沒收）｜unsure（不知道）
async function call(discord, ...args) {
  try { return { state: "sent", data: await discord(...args) }; }
  catch (e) {
    const s = e && e.status;
    return { state: s >= 400 && s < 500 && s !== 408 ? "failed" : "unsure", status: s || 0 };
  }
}

// req：{ method, auth, body }
// deps：{ cfg, store: { tx(fn({ get(path), set(path, obj) })), list(col, n) → [{ id, data }] }, discord(method, path, body, docId), now() }
export async function anHandle(req, deps) {
  const { cfg, store, discord } = deps, now = deps.now();
  if (!ready(cfg)) return out(503, false, "not_sent", "這個入口還沒設定");
  if (req.method !== "POST") return out(405, false, "not_sent", "只收 POST");
  if (!anKeyOk(cfg, req.auth)) return out(401, false, "not_sent", "鑰匙不對");
  const b = req.body && typeof req.body === "object" ? req.body : {}, col = "discordPosts";
  const channel = `/channels/${encodeURIComponent(cfg.channel)}/messages`;
  if (b.act === "status") {
    if (b.id !== undefined) {
      if (!ID.test(String(b.id))) return out(400, false, "none", "編號格式不對");
      const d = await store.tx(t => t.get(`${col}/${b.id}`));
      return d ? out(200, true, stateOf(d, now), "", { post: view(b.id, d, now) }) : out(200, true, "none", "沒有這個編號");
    }
    return out(200, true, "none", "", { posts: (await store.list(col, 10)).map(x => view(x.id, x.data, now)) });
  }
  if (!["send", "edit", "delete"].includes(b.act)) return out(400, false, "not_sent", "不認得的動作");
  const id = String(b.id || "");
  if (!ID.test(id)) return out(400, false, "not_sent", "編號格式不對");
  const text = typeof b.text === "string" ? b.text.trim() : "";
  if (b.act !== "delete" && (!text || text.length > AN_MAX)) return out(400, false, "not_sent", text ? `太長了，最多 ${AN_MAX} 字` : "沒有文字");
  const path = `${col}/${id}`, body = { content: text, allowed_mentions: { parse: [] } }, docId = `announce-${id}`;

  if (b.act === "send") {
    const kind = b.kind === "timed" ? "timed" : "manual";
    const plan = await store.tx(async t => {
      const d = await t.get(path);
      if (d) {
        if (d.hash !== sha(text) && d.first !== sha(text)) return out(409, false, stateOf(d, now), "這個編號用過了，字不一樣");
        if (d.state !== "failed") return out(200, stateOf(d, now) === "sent", stateOf(d, now), "這個編號送過了，沒有再送");
      }
      t.set(path, { state: "sending", kind, text, hash: sha(text), first: sha(text), at: now, startedAt: now, messageId: "" });
      return null;
    });
    if (plan) return plan;
    const r = await call(discord, "POST", channel, body, docId), mid = r.data && r.data.id ? String(r.data.id) : "";
    const state = r.state === "sent" && !mid ? "unsure" : r.state;
    await store.tx(async t => {
      const d = await t.get(path);
      t.set(path, Object.assign({}, d, { state, messageId: mid }));
    });
    if (state === "sent") return out(200, true, "sent");
    return out(200, false, state, state === "failed" ? `Discord 不收（${r.status}），沒有發出去` : "不知道有沒有發出去，先看頻道，不要換編號重發");
  }

  // 更正、撤回：只動自己發過、而且知道是哪一則的
  const plan = await store.tx(async t => {
    const d = await t.get(path);
    if (!d) return out(404, false, "none", "沒有發過這個編號");
    if (b.act === "delete" && d.state === "deleted") return out(200, true, "deleted", "已經撤回了");
    if (d.state !== "sent" || !d.messageId) return out(409, false, stateOf(d, now), "這一則不是確定發出去的，不能改");
    if (b.act === "edit" && d.hash === sha(text) && d.changed !== "unsure") return out(200, true, "sent", "字一樣，沒有改");
    return { messageId: d.messageId };
  });
  if (plan.body) return plan;
  let r = await call(discord, b.act === "edit" ? "PATCH" : "DELETE", `${channel}/${encodeURIComponent(plan.messageId)}`, b.act === "edit" ? body : undefined, docId);
  if (b.act === "delete" && r.status === 404) r = { state: "sent" }; // 本來就不在了
  await store.tx(async t => {
    const d = await t.get(path);
    if (r.state === "sent") t.set(path, Object.assign({}, d, b.act === "edit" ? { text, hash: sha(text), changed: "edited" } : { state: "deleted" }));
    else if (r.state === "unsure") t.set(path, Object.assign({}, d, { changed: "unsure" }));
  });
  if (r.state === "sent") return out(200, true, b.act === "edit" ? "sent" : "deleted");
  return out(200, false, r.state, r.state === "failed" ? `Discord 不收（${r.status}），沒有改到` : "不知道有沒有改到，先看頻道");
}
