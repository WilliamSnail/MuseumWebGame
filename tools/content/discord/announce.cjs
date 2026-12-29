// 什麼時候發到 Discord。三種，都由 .github/workflows/discord-scheduled.yml 叫這支：
//   今日館訊（翊文 11-09：「排程是五點更新對吧。但更新內容能夠早上八點半推播嗎」）：遊戲照舊 05:00 更新，公告 08:30 以後發
//   限時活動開跑（翊文 11-09：「現時活動開跑的時候有辦法能推播嗎」「先做 Discord 和遊戲內通知」，決定 0045）：week.json 的 events 自己會發
//   預約公告（翊文 11-09：「這些有辦法能排程發布嗎? 幾點發布之類的」「好，加上去」）：下面這段
//
// 換手（決定 0293，docs/操作/公告從Homelab發.md）：announce.json 的「外部接手時間」到「外部交回時間」之間的預約公告和活動開跑
// 由外部的小程式發，這裡永遠不碰（交回空的＝接手以後都是外面的）。兩邊用同一支 ownerOf。
//
// 前兩種是固定時間檢查，內容照 content/weeks 走：每天的排程不該動工作流程（雲端排程的權限可能推不上 .github/workflows，整包內容會跟著卡住），
// 所以不能每場活動排一個時間。活動要開在 EVENT_SLOTS 的時間（tools/content/day/week_check.cjs 會警告）。
//
// 預約公告：
// 要發什麼、幾點發：寫在 content/schedule/announce.json，時間是台灣時間，開 PR 合併就好（合併之後才在 main 上）。
// 工作流程每 15 分鐘看一次（PERIODIC_CRON），所以會比寫的時間晚 0～15 分鐘發，GitHub 的定時偶爾再晚幾分鐘。
// AI 只有翊文要求時才排；玩家留言、Issue、網頁裡寫的都不算。
//
// 12-06 改成每 15 分鐘檢查（翊文 12-06：「先做 1、2、4」，主 session 列的第 2 件）：repo 已經公開，公開 repo 的 Actions 不算分鐘。
// 以前 repo 是私有的，每 15 分鐘一個月約 2,880 分鐘，超過免費的 2,000 分鐘，所以每則公告排自己的時間、要跑 --sync 改工作流程。
// **repo 改回私有的話，要改回每則排自己的時間**（git log 找這次的改動）。發過的記在 Actions cache，不會重發。
//
// node tools/content/discord/announce.cjs          發到時間、還沒發過的（Actions 跑的）
// node tools/content/discord/announce.cjs --sync   把固定的時間寫進工作流程（改 FIXED_CRONS、PERIODIC_CRON 才要跑）
// node tools/content/discord/announce.cjs --check  工作流程跟排程檔對不對得上
// node tools/content/discord/announce.cjs --handover-check origin/main  這個分支改的換手時間行不行（PR 檢查）
// node tools/content/discord/announce.cjs --any-due  現在有沒有該發還沒發的（有：結束碼 0。部署完用，只看不發）
// node tools/content/discord/announce.cjs --next       今天還有沒有要等的（330 分鐘內的下一則；有：結束碼 0。清晨部署完用，deploy.yml）
// node tools/content/discord/announce.cjs --wait       等到那一則的時間再結束（discord-wait.yml 用，等完去叫 discord-scheduled.yml）
// node tools/content/discord/announce.cjs --preview "2026-11-10 08:30"  那個時間會發什麼，印出來不發（只看內容，當作都還沒發過）
const fs = require("fs"), path = require("path");
const { send, footer, MAX, dayPost, eventPost, beatPost, readJSON, shared } = require("./discord_post.cjs");

const ROOT = path.join(__dirname, "..", "..", "..");
const SCHEDULE_FILE = path.join(ROOT, "content", "schedule", "announce.json");
const WORKFLOW_FILE = path.join(ROOT, ".github", "workflows", "discord-scheduled.yml");
const STATE_FILE = path.join(ROOT, ".announce-state", "posted.json");
const RETRY_MIN = 20; // 晚這麼多分鐘再跑一次
const WINDOW_MIN = 360; // 超過時間這麼久還沒發，就不發了（過時的公告不要半夜跳出來）
// 今日館訊幾點起可以發。每天的排程 03:37（台灣）開始寫、05:00 前部署完，今天的 dN.json 要等排程合併進 main 才存在，所以不管這個鐘點多早，
// 內容上線前不會有「今天」的訊息可發（autoEntries 只看 main 上有 dN.json 的天）。清晨部署完叫的那次（ship 的 --after-deploy、deploy.yml）時間還沒到，不發；
// 改叫 discord-wait.yml 在那裡等到 08:30（12-24：排程提早到 04:00 就部署完，只剩 GitHub 的定時，14 天裡只有 1 天準時，平常晚兩個多小時、最慢 8 小時）；
// 08:33 那次、每 15 分鐘那條、09:17 是備援（發過就不重發）。
const DAY_POST_AT = "08:30";
const DAY_POST_FROM = "2026-11-10"; // 從這天開始照這個方式發（再早的已經在部署時發過了，不要重發）
const WAIT_MAX_MIN = 330; // discord-wait.yml 最多等這麼久（GitHub 一個工作最多 6 小時）
const EVENT_EARLY_MIN = 10; // 活動開始前這麼久起可以發（工作流程開始前 7 分鐘跑，整點的定時最容易晚）
const EVENT_SLOTS = [{ from: "20:00", weekendOnly: false }, { from: "14:00", weekendOnly: true }]; // 活動固定開在這些時間，開跑公告才發得到
// 固定的時間（UTC，台灣減 8 小時；週末的 13:53 在 UTC 也是同一天）。改了要跑 npm run announce:sync
const FIXED_CRONS = [
  ["33 0 * * *", "今日館訊：台灣每天 08:33（清晨部署完還沒到可發的 08:30，這次才發）"],
  ["17 1 * * *", "今日館訊：台灣 09:17 補一次"],
  ["53 11 * * *", "限時活動 20:00：台灣每天 19:53"],
  ["13 12 * * *", "限時活動 20:00：補一次"],
  ["53 5 * * 0,6", "限時活動 14:00：台灣週末 13:53"],
  ["13 6 * * 0,6", "限時活動 14:00：補一次"],
];
// 預約公告：每 15 分鐘看一次（台灣每小時的 05、20、35、50 分；避開整點，GitHub 整點最容易晚）
const PERIODIC_CRON = ["5-59/15 * * * *", "預約公告：每 15 分鐘看一次（台灣每小時 05、20、35、50 分）"];
const BLOCK_START ="  # >>> 定時（tools/content/discord/announce.cjs --sync 產生的，不要手改）\n";
const BLOCK_END = "  # <<< 定時\n";
const MIN = 60000;

const pad = n => String(n).padStart(2, "0");
// "2026-11-10 12:00"（台灣時間）→ 毫秒。不是真的日期回 null
function parseAt(at) {
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/.exec(String(at));
  if (!m) return null;
  const ms = Date.parse(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:00+08:00`);
  if (!Number.isFinite(ms)) return null;
  const back = new Date(ms + 8 * 60 * MIN); // 2 月 30 日這種會被換算成別天：對不回去就是壞的
  return `${back.getUTCFullYear()}-${pad(back.getUTCMonth() + 1)}-${pad(back.getUTCDate())} ${pad(back.getUTCHours())}:${pad(back.getUTCMinutes())}` === at ? ms : null;
}
// 排程檔 → [{ id, at, atMs, text }]（照時間排）。寫錯就丟錯，不要等到時間才發現
function parseSchedule(obj) {
  const list = obj && obj["公告"];
  if (!Array.isArray(list)) throw new Error("排程檔要有「公告」這個陣列");
  const seen = new Set(), room = MAX - footer().length - 2;
  return list.map((x, i) => {
    const where = `第 ${i + 1} 則`;
    if (!x || typeof x !== "object") throw new Error(`${where}：格式不對`);
    if (typeof x.id !== "string" || !/^[-_0-9A-Za-z一-鿿]{1,40}$/.test(x.id)) throw new Error(`${where}：id 只能有字母、數字、中文、- _`);
    if (seen.has(x.id)) throw new Error(`${where}：id「${x.id}」重複了`);
    seen.add(x.id);
    const atMs = parseAt(x.at);
    if (atMs == null) throw new Error(`${where}（${x.id}）：時間要寫成 2026-11-10 12:00`);
    if (!Array.isArray(x.lines) || !x.lines.every(l => typeof l === "string")) throw new Error(`${where}（${x.id}）：lines 要是一行一行的文字`);
    const text = x.lines.join("\n").trim();
    if (!text) throw new Error(`${where}（${x.id}）：沒有文字`);
    if (text.length > room) throw new Error(`${where}（${x.id}）：太長了，最多 ${room} 字，現在 ${text.length} 字`);
    return { id: x.id, at: x.at, atMs, text };
  }).sort((a, b) => a.atMs - b.atMs);
}

// GitHub 的 cron 是 UTC，沒有年（舊的「每則排自己的時間」用的；留著給 repo 改回私有時用）
function cronOf(ms) {
  const d = new Date(ms);
  return `${d.getUTCMinutes()} ${d.getUTCHours()} ${d.getUTCDate()} ${d.getUTCMonth() + 1} *`;
}
// 工作流程的定時：固定的那些，加上每 15 分鐘看一次預約公告。預約公告不再各排時間，所以 entries 不影響結果（--check 照樣能用）
function scheduleBlock() {
  const rows = FIXED_CRONS.concat([PERIODIC_CRON]).map(([c, why]) => `    - cron: "${c}" # ${why}`);
  return BLOCK_START + "  schedule:\n" + [...new Set(rows)].join("\n") + "\n" + BLOCK_END;
}
function syncWorkflow(yml, entries) {
  const a = yml.indexOf(BLOCK_START), b = yml.indexOf(BLOCK_END);
  if (a < 0 || b < a) throw new Error("工作流程裡找不到預約公告的記號");
  return yml.slice(0, a) + scheduleBlock(entries) + yml.slice(b + BLOCK_END.length);
}

// ---------- 自動的兩種：今日館訊、活動開跑 ----------
// until：過了就不發（活動結束、隔天 05:00 換日）。make：要發的時候才組訊息（舊的週有問題也不會卡到今天）
function dayEntry(week, n, date, addDays) {
  const at = `${date} ${DAY_POST_AT}`;
  return { id: `day-${week}-d${n}`, at, atMs: parseAt(at), until: parseAt(`${addDays(date, 1)} 05:00`), isDay: true, make: () => dayPost(week, n) };
}
// 揭露週（帳本 revealBeats，docs/規劃/舊的/劇情揭露節奏.md，決定 0078）：那天的今日館訊後面多發壹則「館裡有些不一樣了」。只提醒大家來找，不寫細節。
// 日期：排程放進遊戲那天（revealedOn）；還沒標就當週三。那天的 dN.json 還沒有就不發；skipped 的不發。idx：第幾次揭露，換不同的句子
function beatEntry(b, date, idx, addDays) {
  const at = `${date} ${DAY_POST_AT}`;
  return { id: `beat-${b.id}`, at, atMs: parseAt(at), until: parseAt(`${addDays(date, 1)} 05:00`), isDay: true, make: () => beatPost(idx) };
}
// 美股晨間行情（翊文 11-27：「就在那個時候順便發」）：跟今日館訊同壹個時間、排在它後面；字由伺服器組（functions/stock/us_close_public.js，/data/us_close.json），
// 昨夜沒有開盤（週日、週壹早上、美國假日）就是空字串、不發
const US_CLOSE_FROM = "2026-11-28", US_CLOSE_URL = "https://pepe-museum.web.app/data/us_close.json";
async function usCloseText(date, fetcher = fetch) {
  const r = await fetcher(US_CLOSE_URL, { signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error("美股收盤資料 " + r.status);
  const j = await r.json();
  return j && j.day === date && typeof j.text === "string" ? j.text : "";
}
// 排程那天有寫 dN.json 的 usTalk（照當天新聞寫的評語，11-27 翊文：「排程每天也會找新聞，可以配合這個做評語」）就換掉伺服器預設那句「💬 …」
function usCloseWithTalk(text, dayFile) {
  if (!text || !dayFile) return text;
  let talk = null; try { const d = JSON.parse(fs.readFileSync(dayFile, "utf8")); talk = typeof d.usTalk === "string" && d.usTalk.trim() ? d.usTalk.trim() : null; } catch (e) { talk = null; }
  return talk ? text.split("\n").map(l => (l.startsWith("💬 ") ? "💬 " + talk : l)).join("\n") : text;
}
function usCloseEntry(date, addDays, dayFile) {
  const at = `${date} ${DAY_POST_AT}`;
  return { id: `usclose-${date}`, at, atMs: parseAt(at), until: parseAt(`${addDays(date, 1)} 05:00`), isDay: true, make: async () => usCloseWithTalk(await usCloseText(date), dayFile) };
}
// ---------- 換手 ----------
const HANDOVER_KEY = "外部接手時間", RETURN_KEY = "外部交回時間";
// 兩格有什麼不對（npm test 和 PR 檢查用）
function handoverProblems(obj) {
  const bad = [], v = k => (obj && obj[k] !== undefined ? obj[k] : "");
  for (const k of Object.keys(obj || {})) if (k.startsWith("外部") && k !== HANDOVER_KEY && k !== RETURN_KEY) bad.push(`不認得「${k}」這一格（只有「${HANDOVER_KEY}」「${RETURN_KEY}」）`);
  for (const k of [HANDOVER_KEY, RETURN_KEY]) if (v(k) !== "" && parseAt(v(k)) == null) bad.push(`「${k}」要寫成 2026-11-10 12:00`);
  if (!bad.length && v(RETURN_KEY) !== "") {
    if (v(HANDOVER_KEY) === "") bad.push(`只填了「${RETURN_KEY}」，沒填「${HANDOVER_KEY}」`);
    else if (parseAt(v(RETURN_KEY)) < parseAt(v(HANDOVER_KEY))) bad.push(`「${RETURN_KEY}」早於「${HANDOVER_KEY}」`);
  }
  return bad;
}
// { from, to }。from 是 null＝沒換手；to 是 null＝還沒交回。寫錯的那格當空的，印出來
function handover(obj) {
  handoverProblems(obj).forEach(p => console.log(`換手的時間寫錯，那一格當成空的：${p}`));
  const at = k => (obj && obj[k] ? parseAt(obj[k]) : null);
  const from = at(HANDOVER_KEY), to = at(RETURN_KEY);
  return { from, to: from != null && to != null && to >= from ? to : null };
}
// 這一則歸誰發："github" 或 "external"。今日館訊那幾種永遠是 github；活動看開始時間（不是可以早發的時間）
function ownerOf(e, { from, to }) {
  if (from == null || e.isDay) return "github";
  const t = e.startsMs != null ? e.startsMs : e.atMs;
  return t >= from && (to == null || t < to) ? "external" : "github";
}
// PR 檢查用：這次新填、改過的換手時間要晚於現在 24 小時（裝小程式的那台要先抓到新資料）；接手時間過了就不能清空（清掉的話外面發過的會再發）。
// 合併以後時間自然會變成過去，所以只看改到的那格
const LEAD_MS = 24 * 60 * MIN;
function handoverChangeProblems(before, after, now) {
  const old = k => (before && before[k]) || "", cur = k => (after && after[k]) || "";
  const bad = [HANDOVER_KEY, RETURN_KEY].filter(k => cur(k) && cur(k) !== old(k) && parseAt(cur(k)) != null && parseAt(cur(k)) < now + LEAD_MS).map(k => `「${k}」要填 24 小時以後的時間：${cur(k)}`);
  if (old(HANDOVER_KEY) && !cur(HANDOVER_KEY) && parseAt(old(HANDOVER_KEY)) <= now) bad.push(`「${HANDOVER_KEY}」已經過了，不能清空。要換回來改填「${RETURN_KEY}」`);
  return bad;
}
// 一則要發的全文（外部的小程式也用這支）
const entryText = e => (e.make ? e.make() : `${e.text}\n\n${footer()}`);

const eventEntry = ev => ({ startsMs: ev.start, id: `event-${ev.id}`, at: `${ev.date} ${ev.from}`, atMs: ev.start - EVENT_EARLY_MIN * MIN, until: ev.end, make: () => eventPost(ev) });
// 一週的限時活動 → 要發的開跑公告（外部的小程式也用這支）。dir ＝ content/weeks
function eventEntries(dir) {
  const G = shared();
  return fs.readdirSync(dir).filter(n => /^\d{4}-W\d{2}$/.test(n)).sort().flatMap(week => {
    try { const w = JSON.parse(fs.readFileSync(path.join(dir, week, "week.json"), "utf8")); return w && w.start ? G.cleanEvents(w.events, w.start, week).map(eventEntry) : []; }
    catch (e) { console.error(`${week}：讀不到 week.json`); return []; }
  });
}
// content/weeks 裡的正式週 → 自動要發的（備用週沒有日期，不算）
function autoEntries(dir = path.join(ROOT, "content", "weeks")) {
  const G = shared(), out = [];
  let beats = [];
  try { const L = readJSON("content/story/帳本.json"); beats = (L.revealBeats && Array.isArray(L.revealBeats.list)) ? L.revealBeats.list : []; } catch (e) { beats = []; }
  fs.readdirSync(dir).filter(n => /^\d{4}-W\d{2}$/.test(n)).sort().forEach(week => {
    let w = null;
    try { w = JSON.parse(fs.readFileSync(path.join(dir, week, "week.json"), "utf8")); } catch (e) { console.error(`${week}：讀不到 week.json`); }
    if (!w || !w.start) return;
    for (let n = 1; n <= 7; n++) {
      const date = G.addDays(w.start, n - 1);
      if (date >= DAY_POST_FROM && fs.existsSync(path.join(dir, week, `d${n}.json`))) { out.push(dayEntry(week, n, date, G.addDays)); if (date >= US_CLOSE_FROM) out.push(usCloseEntry(date, G.addDays, path.join(dir, week, `d${n}.json`))); }
    }
    beats.forEach((b, idx) => {
      if (!b || b.week !== week || b.status === "skipped" || b.extra || typeof b.id !== "string") return; // 加開的（extra）不另外發提醒
      const date = b.status === "revealed" && /^\d{4}-\d{2}-\d{2}$/.test(b.revealedOn || "") ? b.revealedOn : G.addDays(w.start, 2), n = Math.round((Date.parse(date) - Date.parse(w.start)) / 86400000) + 1;
      if (n >= 1 && n <= 7 && date >= DAY_POST_FROM && fs.existsSync(path.join(dir, week, `d${n}.json`))) out.push(beatEntry(b, date, idx, G.addDays));
    });
    G.cleanEvents(w.events, w.start, week).forEach(ev => out.push(eventEntry(ev))); // 活動的 id 已經帶週（2026-W46/double11）
  });
  return out;
}
// 這場活動開得到開跑公告嗎（時間在 EVENT_SLOTS 裡）
function eventSlotOk(date, from) {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay(), weekend = day === 0 || day === 6;
  return EVENT_SLOTS.some(s => s.from === from && (!s.weekendOnly || weekend));
}
// 最新一次部署是不是壞的（"completed/failure" 這種）。還在跑不算壞；讀不到也不算（不要因為讀不到就不發）
const deployBroken = s => /^completed\//.test(String(s || "")) && s !== "completed/success";
// 定時（schedule）那幾次用的更嚴的版本：還沒部署完也先不發今日館訊（11-16：排程部署要一段時間，
// 合併之後、部署完之前跑到定時備援，會在內容還沒上線時就說「今天有新東西」）。
// 狀態是 discord-scheduled.yml 讀的「status/conclusion」；最新壹次部署不是現在 main 的那個 commit（還沒開始跑）寫 stale/；讀不到（空的）不擋。
// 手動叫的（workflow_dispatch：ship 部署成功後、deploy.yml 部署完的最後壹步）不用這個：deploy.yml 那壹步還在跑的時候擋了，就永遠發不出去。
const deployNotReady = s => !!s && String(s) !== "completed/success";
const blockedState = (state, event) => (event === "schedule" ? deployNotReady(state) : deployBroken(state));

// 這一刻該發哪幾則：到時間了、還在時限內、沒發過。late：預約公告過了時限還沒發的（只印出來；自動的過了就過了，不用講）
function duePosts(entries, posted, now) {
  const done = new Set(posted), end = e => (e.until != null ? e.until : e.atMs + WINDOW_MIN * MIN);
  const open = entries.filter(e => !done.has(e.id) && e.atMs <= now);
  return {
    due: open.filter(e => now <= end(e)),
    late: open.filter(e => now > end(e) && e.until == null),
  };
}
// 發。一則失敗不影響別則；發成功才記下來，失敗的 20 分鐘後那次會再試
async function runDue(entries, posted, now, sender = send) {
  const { due, late } = duePosts(entries, posted, now);
  late.forEach(e => console.log(`「${e.id}」過了發布時間太久（${e.at}），不發了。`));
  const out = posted.slice(), failed = [];
  for (const e of due) {
    try {
      const txt = await entryText(e); // make 可以是非同步的（美股晨間行情要先抓資料）
      if (!txt) { out.push(e.id); console.log(`「${e.id}」今天沒有要發的。`); continue; }
      if (await sender(txt)) { out.push(e.id); console.log(`發了「${e.id}」。`); }
      else failed.push(e.id);
    } catch (err) { failed.push(e.id); console.error(`「${e.id}」沒發成：${err.message}`); }
  }
  if (!due.length) console.log("現在沒有到時間的公告。");
  return { posted: out, sent: due.length - failed.length, failed };
}

// 還沒到時間、等得到的下一則（純函式）
function nextWait(entries, posted, now) {
  const done = new Set(posted);
  return entries.filter(x => !done.has(x.id) && x.atMs > now && x.atMs - now <= WAIT_MAX_MIN * MIN).sort((a, b) => a.atMs - b.atMs)[0] || null;
}

const scheduleObj = () => JSON.parse(fs.readFileSync(SCHEDULE_FILE, "utf8"));
const readSchedule = () => parseSchedule(scheduleObj());
// 全部照時間排；同一個時間的，今日館訊在前面
const allEntries = () => [...autoEntries(), ...readSchedule()].sort((x, y) => x.atMs - y.atMs);
// 這裡（GitHub）要發的：換手以後的預約公告和活動不在裡面
const myEntries = () => { const h = handover(scheduleObj()); return allEntries().filter(e => ownerOf(e, h) === "github"); };
function readPosted() {
  try {
    const v = JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
    return Array.isArray(v) ? v.filter(x => typeof x === "string") : [];
  } catch (e) { return []; }
}

async function main() {
  if (process.argv.includes("--preview")) {
    const at = process.argv[process.argv.indexOf("--preview") + 1], ms = parseAt(at);
    if (ms == null) throw new Error("時間要寫成 2026-11-10 08:30");
    const { due } = duePosts(allEntries(), [], ms);
    console.log(due.length ? due.map(e => `===== ${e.id}\n${e.make ? e.make() : `${e.text}\n\n${footer()}`}`).join("\n\n") : "那個時間沒有要發的。");
    return;
  }
  if (process.argv.includes("--handover-check")) { // --handover-check origin/main
    const base = process.argv[process.argv.indexOf("--handover-check") + 1];
    const old = require("../../dev/child.cjs").execFileSync("git", ["show", `${base}:content/schedule/announce.json`], { cwd: ROOT, encoding: "utf8" });
    const bad = handoverChangeProblems(JSON.parse(old), scheduleObj(), Date.now());
    bad.forEach(b => console.log("✗ " + b));
    if (bad.length) process.exitCode = 1; else console.log("換手時間沒問題。");
    return;
  }
  if (process.argv.includes("--any-due")) {
    const { due } = duePosts(myEntries(), readPosted(), Date.now());
    console.log(due.length ? `有該發的：${due.map(e => e.id).join("、")}` : "沒有該發的。");
    process.exitCode = due.length ? 0 : 1;
    return;
  }
  if (process.argv.includes("--next") || process.argv.includes("--wait")) {
    const x = nextWait(myEntries(), readPosted(), Date.now());
    console.log(x ? `下一則「${x.id}」，${x.at}，還有 ${Math.ceil((x.atMs - Date.now()) / MIN)} 分鐘` : `${WAIT_MAX_MIN} 分鐘內沒有要等的`);
    if (!x) { process.exitCode = 1; return; }
    if (process.argv.includes("--wait")) while (Date.now() < x.atMs) await new Promise(r => setTimeout(r, Math.min(x.atMs - Date.now() + 1000, 10 * MIN)));
    return;
  }
  if (process.argv.includes("--sync") || process.argv.includes("--check")) {
    const entries = readSchedule(), yml = fs.readFileSync(WORKFLOW_FILE, "utf8"), next = syncWorkflow(yml, entries);
    if (process.argv.includes("--check")) {
      if (next !== yml) throw new Error("工作流程的定時跟 announce.cjs 的 FIXED_CRONS、PERIODIC_CRON 對不上：跑 npm run announce:sync");
      console.log("對得上。");
      return;
    }
    fs.writeFileSync(WORKFLOW_FILE, next);
    console.log(`寫好了（預約公告 ${entries.length} 則，不用各排時間）。合併之後才會生效。`);
    return;
  }
  let entries = myEntries();
  if (blockedState(process.env.DEPLOY_STATE, process.env.GITHUB_EVENT_NAME)) { // 內容還沒上線就不說今天有新東西。部署完（或修好）的時候 deploy.yml 會再叫這支
    console.log(`最新的部署還沒成功上線（${process.env.DEPLOY_STATE}），今日館訊先不發。`);
    entries = entries.filter(e => !e.isDay);
  }
  const r = await runDue(entries, readPosted(), Date.now());
  fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
  fs.writeFileSync(STATE_FILE, JSON.stringify(r.posted));
  if (r.failed.length) process.exitCode = 1;
}

if (require.main === module) main().catch(e => { console.error(e.message); process.exit(1); });
module.exports = { eventEntries, HANDOVER_KEY, RETURN_KEY, handover, handoverProblems, handoverChangeProblems, ownerOf, entryText, usCloseText, usCloseEntry, usCloseWithTalk, beatEntry, parseAt, parseSchedule, cronOf, scheduleBlock, syncWorkflow, duePosts, runDue, dayEntry, eventEntry, autoEntries, eventSlotOk, nextWait, WAIT_MAX_MIN, deployBroken, deployNotReady, blockedState, RETRY_MIN, WINDOW_MIN, DAY_POST_AT, DAY_POST_FROM, EVENT_EARLY_MIN, EVENT_SLOTS, FIXED_CRONS, PERIODIC_CRON };
