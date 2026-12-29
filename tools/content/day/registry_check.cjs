// 故事設定追蹤表的檢查（翊文 12-06：「我們各種的故事設定都要有結構性方法追蹤並補足」）。node tools/content/day/registry_check.cjs [--report]
// 追蹤表在 content/story/registry.json：每個設定（人、物、地方、規矩、數字）一列，寫哪些字會出現、什麼時候收。
// 這支掃 content/weeks/ 每天的檔和帳本劇本的必寫句，算出每個設定哪幾天出現過，擋：
//   1. 欄位格式不對、id 重複；
//   2. 登記了卻從來沒出現（字寫錯了，或設定被忘了）；
//   3. 還沒收、收線的週已經過了（到期沒收）；
//   4. W49 起內容裡有 3 位數以上的數字，沒登記在任何設定的字裡（數字要追蹤）。
// 警告（只印出來）：只出現壹天的設定、收線那週沒有出現、離收線不到兩週卻壹直沒再出現。--report 印整張表。
const fs = require("fs"), path = require("path");
const { writeDay, fixedLines, noGrid } = require("./day_lib.cjs");
const ROOT = path.join(__dirname, "..", "..", "..");
const REG = path.join(ROOT, "content", "story", "registry.json");
const LEDGER = path.join(ROOT, "content", "story", "帳本.json");
const WEEKS = path.join(ROOT, "content", "weeks");

const KINDS = ["人", "物", "地方", "規矩", "數字"];
const STATUS = ["planted", "live", "paid", "dropped"]; // 種下、在用、收了、不收了
const NUM_FROM = "2026-W49";
const asList = v => (Array.isArray(v) ? v : []);
const squash = s => String(s).replace(/\s+/g, "");

// 一週一天的文字：{ "2026-W49 d3": "全部的字串接起來" }。每天的檔優先；沒有檔的天，用帳本劇本的必寫句
// 日期和 id（像 line 的 "season-2026-winter"）不是玩家看到的字，不算進去（12-07：季節線的 id 被當成數字 2026）
function readDays(weeksDir, ledger) {
  const out = {};
  const strs = (o, acc) => { if (typeof o === "string") { if (!o.includes("<") && !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(o) && !/^[a-z][a-z0-9_-]*$/.test(o)) acc.push(o); } else if (o && typeof o === "object") Object.entries(o).forEach(([k, x]) => strs(k === "cellarScene" || k === "cellarRoom" ? noGrid(x) : x, acc)); return acc; };
  if (weeksDir && fs.existsSync(weeksDir)) {
    for (const w of fs.readdirSync(weeksDir).filter(x => /^\d{4}-W\d{2}$/.test(x)).sort()) {
      for (let d = 1; d <= 7; d++) {
        const f = path.join(weeksDir, w, `d${d}.json`);
        if (fs.existsSync(f)) out[`${w} d${d}`] = squash(strs(JSON.parse(fs.readFileSync(f, "utf8")), []).join("|"));
      }
    }
  }
  const weeks = (ledger && ledger.extend && ledger.extend.weeks) || {};
  Object.keys(weeks).forEach(w => {
    const sc = weeks[w] && weeks[w].script;
    if (!sc || typeof sc !== "object") return;
    for (let d = 1; d <= 7; d++) {
      const key = `${w} d${d}`, day = sc["d" + d];
      if (!out[key] && day && Array.isArray(day.must)) out[key] = squash(fixedLines(day).map(m => m.text).join("|"));
    }
  });
  return out;
}

const dayKey = (k) => { const [w, d] = k.split(" "); return w + d; };
const weekOf = k => k.split(" ")[0];

// today：今天的 ISO 週名（例：2026-W50）。回傳 { errors, warnings, rows }
// due：到期沒收算錯（day:check 帶 --due）；不然只是警告，排程停了也不會讓 npm test 一直紅
function checkRegistry({ reg, days, today, readFile, due = false }) {
  const errors = [], warnings = [], rows = [];
  const E = (id, msg) => errors.push(`${id}：${msg}`), W = (id, msg) => warnings.push(`${id}：${msg}`);
  const list = asList(reg && reg.list);
  if (!list.length) E("registry", "list 是空的");
  const ids = new Set(), keys = Object.keys(days).sort((a, b) => dayKey(a).localeCompare(dayKey(b)));
  list.forEach((s, i) => {
    const id = (s && s.id) || `第 ${i + 1} 列`;
    if (!s || typeof s !== "object") { E(id, "要是物件"); return; }
    if (!/^[a-z][a-z0-9-]*$/.test(s.id || "")) E(id, "id 要是英文小寫、數字、-");
    else if (ids.has(s.id)) E(id, "id 重複"); else ids.add(s.id);
    if (typeof s.name !== "string" || !s.name.trim()) E(id, "要有 name");
    if (!KINDS.includes(s.kind)) E(id, `kind 要是 ${KINDS.join("、")}`);
    if (!STATUS.includes(s.status)) E(id, `status 要是 ${STATUS.join("、")}`);
    if (!Array.isArray(s.words) || !s.words.length || s.words.some(w => typeof w !== "string" || w.length < 2)) E(id, "words 要是至少壹個、兩個字以上的字串（內容裡找這些字）");
    const words = asList(s.words).map(squash);
    const ext = (Array.isArray(s.ext) && s.ext.length ? s.ext : asList(s.words)).map(squash);
    if (s.file !== undefined) { // 第 1 代的原設定：words 在那個檔裡找；ext 是之後每週內容裡往下延伸的字
      const text = typeof s.file === "string" && readFile ? readFile(s.file) : null;
      if (text === null || text === undefined) E(id, `file 不存在：${s.file}`);
      else words.filter(w => !squash(text).includes(w)).forEach(w => E(id, `原設定的檔 ${s.file} 裡找不到「${w}」`));
    }
    const hit = keys.filter(k => ext.some(w => days[k].includes(w)));
    rows.push({ id, name: s.name, kind: s.kind, status: s.status, payoff: s.payoff, hit });
    if (s.status === "dropped") { if (typeof s.reason !== "string" || !s.reason.trim()) E(id, "不收了要寫 reason"); return; }
    if (!hit.length && s.file !== undefined) { W(id, `原設定（${s.file}）從 W46 起的每週內容裡沒有往下延伸過（延伸的字：${ext.join("、")}）`); return; }
    if (!hit.length) { E(id, `登記了，內容和劇本裡一次都沒出現（words：${asList(s.words).join("、")}）`); return; }
    const p = String(s.payoff || "");
    const pw = /^(\d{4}-W\d{2})(?: d[1-7])?$/.exec(p);
    if (!pw && !/^不收：\S/.test(p)) { E(id, "payoff 要寫收線的週（例：2026-W51 或 2026-W51 d2），或「不收：原因」"); return; }
    if (s.status === "paid") return;
    if (pw) {
      if (today && pw[1] < today) (due ? E : W)(id, `收線的週 ${pw[1]} 已經過了，status 還是 ${s.status}（收了就改 paid、不收了就改 dropped 並寫 reason）`);
      if (!keys.some(k => weekOf(k) === pw[1])) { /* 那週還沒有內容也沒有劇本：不報 */ } else if (!hit.some(k => weekOf(k) === pw[1])) W(id, `收線的週 ${pw[1]} 的內容裡沒有出現（words：${asList(s.words).join("、")}）`);
    }
    if (hit.length === 1 && s.status === "live" && pw && weekOf(hit[0]) < today) W(id, `只在 ${hit[0]} 出現過壹次，之後沒有回收`);
  });
  // 數字：W49 起，內容裡 3 位數以上的數字要登記
  const allWords = list.flatMap(s => asList(s && s.words).map(squash));
  keys.filter(k => weekOf(k) >= NUM_FROM).forEach(k => {
    const text = days[k];
    (text.match(/[0-9]{3,}/g) || []).forEach(n => { if (!allWords.some(w => w.includes(n) || n.includes(w))) E(k, `數字 ${n} 沒有登記在追蹤表（content/story/registry.json 加壹列，kind 寫「數字」）`); });
  });
  return { errors, warnings, rows };
}

function checkAll(o = {}) {
  const reg = JSON.parse(fs.readFileSync(o.reg || REG, "utf8"));
  const ledger = JSON.parse(fs.readFileSync(o.ledger || LEDGER, "utf8"));
  const days = readDays(o.weeks || WEEKS, ledger);
  const readFile = f => { const p = path.join(ROOT, f); return fs.existsSync(p) && fs.statSync(p).isFile() ? fs.readFileSync(p, "utf8") : null; };
  return checkRegistry({ reg, days, today: o.today || todayWeek(), readFile, due: !!o.due });
}
function todayWeek() {
  const { load } = require("../../../test/load_shared.cjs"), G = load();
  return G.isoWeek(writeDay());
}

module.exports = { KINDS, STATUS, readDays, checkRegistry, checkAll };
if (require.main === module) {
  const r = checkAll({ due: process.argv.includes("--due") });
  if (process.argv.includes("--report")) {
    r.rows.forEach(x => console.log(`${x.status.padEnd(7)} ${x.kind} ${x.name}（${x.id}）：${x.hit.length} 天（${x.hit[0] || "—"} → ${x.hit[x.hit.length - 1] || "—"}），收：${x.payoff || "—"}`));
    console.log("");
  }
  r.warnings.forEach(x => console.log("警告 " + x));
  r.errors.forEach(x => console.log("✗ " + x));
  console.log(r.errors.length ? `設定追蹤表：${r.errors.length} 處沒過` : `設定追蹤表：都過了（${r.rows.length} 個設定，${r.warnings.length} 個警告）`);
  process.exit(r.errors.length ? 1 : 0);
}
