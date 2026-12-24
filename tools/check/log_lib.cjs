// 維護日誌共用：讀檔、解析開頭的欄位、檢查格式。log_check.cjs、log_index.cjs 都用這個。
// 格式見 docs/維護日誌/範本.md 和 AGENTS.md。
const fs = require("fs"), path = require("path");

const ROOT = path.join(__dirname, "..", "..");
const LOG_DIR = path.join(ROOT, "docs", "維護日誌");
const FIELDS = ["日期", "作者", "AI", "類型", "範圍", "PR", "版本", "測試", "狀態"]; // 必填；「相關」可以不填
const TYPES = ["新功能", "修正", "平衡", "內容", "文件", "伺服器"];
const STATES = ["待合併", "已上線", "本機完成", "還沒驗證"];
const HEADINGS = ["## 為什麼要改", "## 改了什麼", "## 怎麼確認的", "## 還沒做、要注意", "## 給下一個人"];
const NAME_RE = /^(\d{2})-(\d{2})_([^_]+)_(.+)\.md$/; // 月-日_作者_主題.md
// 日期：台灣時間寫到秒（2026-11-09 00:25:13，npm run now 印得出來）。這一天以前的舊日誌只有日期，照舊可以
const DATE_RE = /^(\d{4}-\d{2}-\d{2})( \d{2}:\d{2}:\d{2})?$/;
const TIME_FROM = "2026-11-09"; // 決定 0029
// 好不好玩審查（翊文 12-18：「好不好玩都要審查」）：這天起，新功能、平衡改到 shared/ 或 web/ 的日誌，「怎麼確認的」要有一行「- 好不好玩：…」
// 寫審查的結果（幾分、改了什麼），或「不適用：原因」（例如只改工具、看不到的程式）。做法：docs/操作/好不好玩審查.md
const FUN_FROM = "2026-12-19", FUN_TYPES = ["新功能", "平衡"], FUN_RE = /^- 好不好玩：\s*\S.{3,}/m;
const funNeeded = meta => { const d = String(meta.日期 || "").slice(0, 10); return d >= FUN_FROM && FUN_TYPES.includes(meta.類型) && Array.isArray(meta.範圍) && meta.範圍.some(p => /^(shared|web)\//.test(p)); };

// 所有日誌檔：docs/維護日誌/年份/*.md（範本.md、README.md 不算）
function listLogs() {
  if (!fs.existsSync(LOG_DIR)) return [];
  return fs.readdirSync(LOG_DIR, { withFileTypes: true })
    .filter(d => d.isDirectory() && /^\d{4}$/.test(d.name))
    .flatMap(d => fs.readdirSync(path.join(LOG_DIR, d.name)).filter(f => f.endsWith(".md")).map(f => path.join(LOG_DIR, d.name, f)))
    .sort();
}

// 解析開頭 --- 之間的「欄位: 值」；值是 [a, b] 的變成陣列；# 後面是註解
function parse(text) {
  const m = text.replace(/\r\n/g, "\n").match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) return null;
  const meta = {};
  for (const line of m[1].split("\n")) {
    const t = line.replace(/\s+#.*$/, "").trim();
    if (!t) continue;
    const i = t.indexOf(":");
    if (i < 0) continue;
    const k = t.slice(0, i).trim();
    let v = t.slice(i + 1).trim();
    if (/^\[.*\]$/.test(v)) v = v.slice(1, -1).split(",").map(s => s.trim()).filter(Boolean);
    meta[k] = v;
  }
  return { meta, body: m[2] };
}

// 檢查一篇，回傳問題清單（空的就是沒問題）
function check(file) {
  const rel = path.relative(ROOT, file).split(path.sep).join("/");
  const errs = [];
  const name = path.basename(file), year = path.basename(path.dirname(file));
  const nm = name.match(NAME_RE);
  if (!nm) errs.push(`${rel}：檔名要是「月-日_作者_主題.md」，例如 11-08_翊文_融合提示看不清楚.md`);
  const p = parse(fs.readFileSync(file, "utf8"));
  if (!p) return errs.concat(`${rel}：開頭要有 --- 包起來的欄位`);
  const { meta, body } = p;
  for (const f of FIELDS) if (meta[f] == null || meta[f] === "" || (Array.isArray(meta[f]) && !meta[f].length)) errs.push(`${rel}：缺少欄位「${f}」`);
  if (meta.類型 && !TYPES.includes(meta.類型)) errs.push(`${rel}：類型只能是 ${TYPES.join("／")}，現在是「${meta.類型}」`);
  if (meta.狀態 && !STATES.includes(meta.狀態)) errs.push(`${rel}：狀態只能是 ${STATES.join("／")}，現在是「${meta.狀態}」`);
  const dm = meta.日期 ? String(meta.日期).match(DATE_RE) : null;
  if (meta.日期 && !dm) errs.push(`${rel}：日期要寫成 2026-11-09 00:25:13（台灣時間，寫到秒；npm run now 印得出來）`);
  if (dm && !dm[2] && dm[1] >= TIME_FROM) errs.push(`${rel}：${TIME_FROM} 起日期要寫到秒，例如 ${dm[1]} 00:25:13（npm run now）`);
  if (dm && nm && dm[1] !== `${year}-${nm[1]}-${nm[2]}`) errs.push(`${rel}：日期 ${dm[1]} 跟資料夾、檔名（${year}-${nm[1]}-${nm[2]}）對不上`);
  if (meta.作者 && nm && meta.作者 !== nm[3]) errs.push(`${rel}：作者「${meta.作者}」跟檔名的「${nm[3]}」對不上`);
  if (meta.範圍 && !Array.isArray(meta.範圍)) errs.push(`${rel}：範圍要寫成 [檔案, 檔案]`);
  for (const h of HEADINGS) if (!body.includes(h)) errs.push(`${rel}：少了標題「${h}」`);
  if (funNeeded(meta) && !FUN_RE.test(body)) errs.push(`${rel}：${meta.類型}改到 shared／web，「怎麼確認的」要有一行「- 好不好玩：審查結果」或「- 好不好玩：不適用：原因」（docs/操作/好不好玩審查.md；doc:new 的 fun 欄）`);
  return errs;
}

// 動到這幾個資料夾就是改了程式，PR 要有日誌（log_check.cjs；12-24 起 functions/、tools/ 也算）
const isCodeChange = f => /^(shared|web|functions|tools|server|db)\//.test(f);
module.exports = { isCodeChange, ROOT, LOG_DIR, FIELDS, TYPES, STATES, HEADINGS, NAME_RE, DATE_RE, TIME_FROM, FUN_FROM, funNeeded, listLogs, parse, check };
