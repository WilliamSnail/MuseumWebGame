// 公告的小程式：在遊戲以外的機器上，把公告送到 Firebase 的小入口（決定 0293、0299，docs/操作/公告從Homelab發.md）。
// Node 20 就能跑，不用裝任何套件。
//
//   node announce_remote.cjs 預覽 --file 稿.txt     檢查、印全文和編號，不發（不給 --file 就從標準輸入讀）
//   node announce_remote.cjs 發送 <編號>            發那一份
//   node announce_remote.cjs 更正 <原編號> <新稿的編號>
//   node announce_remote.cjs 撤回 <原編號>
//   node announce_remote.cjs 看狀態 [編號]
//   node announce_remote.cjs 定時                  看一次有沒有到時間的（timer 叫的）
//
// 位置用參數或環境變數給：--data ANNOUNCE_DATA（資料：repo 的另一份，只讀）、--state ANNOUNCE_STATE（已發紀錄、稿）、
//   --key-file ANNOUNCE_KEY_FILE（鑰匙，只從檔案讀，不印）、--url ANNOUNCE_URL（入口網址；不是本機的只准 https）
// 結束碼：0 做好了（或沒事可做）、1 用法或設定不對、2 沒發、3 不確定（不要換編號重發）
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const { sayMessage, footer, MAX } = require("./discord_post.cjs");
const A = require("./announce.cjs");

const OK = 0, USAGE = 1, NOT = 2, UNSURE = 3;
const LOCK_STALE_MS = 5 * 60000, LOCK_WAIT_MS = 60000, SEND_MS = 20000;
class Stop extends Error { constructor(msg, code = USAGE) { super(msg); this.code = code; } }
const say = s => process.stdout.write(s + "\n");

function options(argv, env) {
  const o = { rest: [] };
  const names = { "--data": "data", "--state": "state", "--key-file": "keyFile", "--url": "url", "--file": "file" };
  for (let i = 0; i < argv.length; i++) {
    if (names[argv[i]]) o[names[argv[i]]] = argv[++i];
    else o.rest.push(argv[i]);
  }
  o.data = o.data || env.ANNOUNCE_DATA; o.state = o.state || env.ANNOUNCE_STATE;
  o.keyFile = o.keyFile || env.ANNOUNCE_KEY_FILE; o.url = o.url || env.ANNOUNCE_URL;
  return o;
}
const need = (o, k, name) => { if (!o[k]) throw new Stop(`沒有給${name}`); return o[k]; };

// ---------- 紀錄 ----------
const readJSON = (f, dflt) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { return dflt; } };
function writeJSON(f, v) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + ".tmp", JSON.stringify(v, null, 1)); fs.renameSync(f + ".tmp", f); }
const sentFile = o => path.join(o.state, "sent.json");
const record = (o, id, state, text) => { const all = readJSON(sentFile(o), {}); all[id] = { state, at: new Date().toISOString(), head: String(text || "").split("\n")[0].slice(0, 60) }; writeJSON(sentFile(o), all); };
const draftFile = (o, id) => { if (!/^[0-9]{8}-[0-9a-f]{10}$/.test(id)) throw new Stop(`編號格式不對：${id}`, NOT); return path.join(o.state, "drafts", id + ".json"); };
function draft(o, id) { const d = readJSON(draftFile(o, id), null); if (!d || typeof d.text !== "string") throw new Stop(`沒有預覽過這個編號：${id}。先跑預覽`, NOT); return d; }

// ---------- 鎖：手動和定時一次只跑一個。程式沒了（或超過 5 分鐘）的鎖不算 ----------
function alive(pid) { try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; } }
async function withLock(o, fn) {
  const f = path.join(o.state, "lock"), t0 = Date.now();
  fs.mkdirSync(o.state, { recursive: true });
  for (;;) {
    try { fs.writeFileSync(f, String(process.pid), { flag: "wx" }); break; }
    catch (e) {
      if (e.code !== "EEXIST") throw e;
      let stale = false;
      try { const pid = Number(fs.readFileSync(f, "utf8")); stale = Date.now() - fs.statSync(f).mtimeMs > LOCK_STALE_MS || (pid > 0 && !alive(pid)); } catch (x) { continue; }
      if (stale) { try { fs.renameSync(f, f + ".old"); } catch (x) { /* 別人先收掉了 */ } continue; }
      if (Date.now() - t0 > LOCK_WAIT_MS) throw new Stop("另一個公告動作一直沒結束，這次沒發", NOT);
      await new Promise(r => setTimeout(r, 200));
    }
  }
  try { return await fn(); } finally { try { fs.unlinkSync(f); } catch (e) { /* 被當成殘留收掉了 */ } }
}

// ---------- 入口 ----------
function endpoint(o) {
  let u;
  try { u = new URL(need(o, "url", "入口網址")); } catch (e) { if (e instanceof Stop) throw e; throw new Stop("入口網址看不懂"); }
  const local = ["127.0.0.1", "localhost", "[::1]"].includes(u.hostname);
  if (u.protocol !== "https:" && !(local && u.protocol === "http:")) throw new Stop("不是本機的網址只准 https");
  return u.href;
}
function key(o) {
  let k;
  try { k = fs.readFileSync(need(o, "keyFile", "鑰匙檔"), "utf8").trim(); } catch (e) { if (e instanceof Stop) throw e; throw new Stop("讀不到鑰匙檔"); }
  if (!/^\S{16,200}$/.test(k)) throw new Stop("鑰匙檔的內容不像鑰匙（要壹行、16 個字以上）");
  return k;
}
// 回 { ok, state, reason, ... }。連不上＝沒發；其他出錯＝不確定。錯誤訊息不帶鑰匙
async function post(o, body) {
  const url = endpoint(o), k = key(o);
  try {
    const r = await fetch(url, { method: "POST", redirect: "error", headers: { Authorization: `Bearer ${k}`, "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(SEND_MS) });
    const j = await r.json().catch(() => null);
    return j && typeof j.state === "string" ? j : { ok: false, state: "unsure", reason: `入口回了看不懂的東西（${r.status}）` };
  } catch (e) {
    const code = (e.cause && e.cause.code) || "";
    if (["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN"].includes(code)) return { ok: false, state: "not_sent", reason: `連不上入口（${code}）` };
    return { ok: false, state: "unsure", reason: `送出去以後沒有回音（${code || e.name}）` };
  }
}
const codeOf = r => (r.ok ? OK : r.state === "unsure" || r.state === "sending" ? UNSURE : NOT);
const words = { sent: "發了", deleted: "撤回了", unsure: "不確定", sending: "不確定（還在送）", failed: "沒發", not_sent: "沒發", none: "沒有這一則" };
const tell = (what, id, r) => say(`${what} ${id}：${words[r.state] || r.state}${r.reason ? `。${r.reason}` : ""}`);

// ---------- 定時的資料（壞的不用，照上一次好的） ----------
function schedule(o) {
  const dir = need(o, "data", "資料位置"), file = path.join(dir, "content", "schedule", "announce.json"), good = path.join(o.state, "good_announce.json");
  if (!fs.existsSync(dir)) throw new Stop("資料位置不存在");
  try {
    const obj = JSON.parse(fs.readFileSync(file, "utf8")), list = A.parseSchedule(obj);
    writeJSON(good, obj);
    return { obj, list };
  } catch (e) {
    say(`預約公告的資料讀不懂，照上一次好的：${e.message}`);
    const obj = readJSON(good, null);
    return obj ? { obj, list: A.parseSchedule(obj) } : { obj: {}, list: [] };
  }
}
// 換手以後歸這裡發的（還沒換手就是空的）
function mine(o) {
  const { obj, list } = schedule(o), from = A.handoverAt(obj);
  if (from == null) return { from, entries: [] };
  const weeks = path.join(o.data, "content", "weeks");
  const all = [...(fs.existsSync(weeks) ? A.eventEntries(weeks) : []), ...list];
  return { from, entries: all.filter(e => A.ownerOf(e, from) === "external").sort((a, b) => a.atMs - b.atMs) };
}
// 入口的編號不收斜線之類的
const timedId = e => ("t-" + e.id).replace(/[^\p{L}\p{N}_-]/gu, "-").slice(0, 80);

async function tick(o) {
  const { from, entries } = mine(o);
  if (from == null) { say("定時：還沒換手，這裡不發。"); return OK; }
  const all = readJSON(sentFile(o), {}), done = entries.filter(e => ["sent", "unsure", "deleted", "late"].includes((all[timedId(e)] || {}).state)).map(e => e.id);
  const { due, late } = A.duePosts(entries, done, Date.now());
  late.forEach(e => { record(o, timedId(e), "late", e.text); say(`「${e.id}」過了發布時間太久（${e.at}），不發了。`); });
  let code = OK;
  for (const e of due) {
    const id = timedId(e), text = e.make ? e.make() : `${e.text}\n\n${footer()}`;
    // 沒記到「發了」的，每次都用同一個編號送：入口收過的只回狀態，不會重發
    const r = await post(o, { act: "send", kind: "timed", id, text });
    tell("定時", e.id, r);
    if (r.state === "sent" || r.state === "unsure") record(o, id, r.state, text);
    const c = codeOf(r);
    if (c === UNSURE || (c !== OK && code === OK)) code = c;
  }
  if (!due.length) say("定時：現在沒有到時間的。");
  return code;
}

// ---------- 五個動作 ----------
function preview(o) {
  const raw = (o.file ? fs.readFileSync(o.file, "utf8") : fs.readFileSync(0, "utf8")).replace(/\r\n/g, "\n").trim();
  if (!raw) throw new Stop("沒有文字", NOT);
  const room = MAX - footer().length - 2;
  if (raw.length > room) throw new Stop(`太長了，最多 ${room} 字，現在 ${raw.length} 字`, NOT);
  const text = sayMessage(raw);
  const day = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10).replace(/-/g, "");
  const id = `${day}-${crypto.createHash("sha256").update(text).digest("hex").slice(0, 10)}`;
  writeJSON(draftFile(o, id), { text });
  say(`${text}\n\n———\n編號：${id}（${text.length} 字）。還沒發。要發：發送 ${id}`);
  return OK;
}

async function run(argv, env) {
  const o = options(argv, env), [cmd, a, b] = o.rest;
  need(o, "state", "紀錄位置");
  if (cmd === "預覽") return preview(o);
  if (cmd === "定時") return withLock(o, () => tick(o));
  if (cmd === "發送" && a) return withLock(o, async () => {
    const { text } = draft(o, a), r = await post(o, { act: "send", kind: "manual", id: a, text });
    if (r.state === "sent" || r.state === "unsure") record(o, a, r.state, text);
    tell("發送", a, r);
    return codeOf(r);
  });
  if (cmd === "更正" && a && b) return withLock(o, async () => {
    const { text } = draft(o, b), r = await post(o, { act: "edit", id: a, text });
    tell("更正", a, r);
    return r.ok ? OK : codeOf(r);
  });
  if (cmd === "撤回" && a) return withLock(o, async () => {
    const r = await post(o, { act: "delete", id: a });
    if (r.state === "deleted") record(o, a, "deleted", "");
    tell("撤回", a, r);
    return codeOf(r);
  });
  if (cmd === "看狀態") {
    const r = await post(o, a ? { act: "status", id: a } : { act: "status" });
    const list = r.posts || (r.post ? [r.post] : []);
    list.forEach(p => say(`${p.id}　${words[p.state] || p.state}　${p.changed ? `（${p.changed === "unsure" ? "更正不確定" : "改過"}）` : ""}${String(p.text || "").split("\n")[0].slice(0, 60)}`));
    if (!list.length) say(r.ok ? (a ? "入口沒有這個編號。" : "入口還沒有發過。") : `看不到入口的紀錄：${r.reason}`);
    if (!a && o.data) {
      const { from, entries } = mine(o), next = entries.find(e => e.atMs > Date.now());
      say(from == null ? "定時：還沒換手，由 GitHub 發。" : next ? `下一則定時的：${next.id}（${next.at}）` : "定時：目前沒有排著的。");
    }
    return r.ok ? OK : codeOf(r);
  }
  throw new Stop("動作：預覽、發送 <編號>、更正 <原編號> <新編號>、撤回 <編號>、看狀態 [編號]、定時");
}

if (require.main === module) {
  run(process.argv.slice(2), process.env).then(c => { process.exitCode = c; }, e => {
    process.stdout.write(`${e.message}\n`);
    process.exitCode = e instanceof Stop ? e.code : UNSURE;
  });
}
module.exports = { run, timedId, LOCK_STALE_MS };
