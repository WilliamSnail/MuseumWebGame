// 明天看這裡（翊文 12-20：「寫的時候留下明天要參照的事情……明天跑的時候就能更好參照」「目前是不是流程太複雜導致可能寫的故事和書本不清楚」；決定 0203）
// 每天寫完留壹張 carry 給明天，明天開工先看。取代以前每天要分開填的 hooks、ties、ones、world、sideRefs、subthemes.touched。
// 存在帳本 weeks.<週>.carry.dN：
//   one    今天那件事：「因為…，今天…，回不去的是…」（一天一件事）
//   names  今天新出現、或換了叫法的東西：[{ name, means }]，means 是給第一次看的人的半句白話。明天照這個叫法寫
//   facts  今天之後就成立的事（誰不見了、東西在哪、數到幾）。這週每天的 facts 合起來就是這週的事實表
//   open   還沒收的線（整份，不是只有今天新的）。最多 OPEN_MAX 條：要開新的，先收壹條或寫「先放著」
//   next   明天要接什麼
// 用法：
//   npm run day:carry -- show [--date D]
//        開工先看：昨天的 carry（週一看上週 d7）、這週到昨天的事實和叫法、還開著的線、昨天讀者不懂的字、說法這週用了幾次、送讀者前的四點自查
//   npm run day:carry -- save [--date D] --one "因為…，今天…，回不去的是…" --fact "…" [--fact …] --next "…"
//                             [--name "叫法=白話交代"]… [--keep-open] [--open "線"]… [--close "線"]…
//        寫今天的 carry（重跑會整張換掉）；順便寫帳本 ones、hooks 今天那行（舊的工具還在讀）。
//        --keep-open 先抄昨天的 open，再加 --open、刪 --close（--close 寫線的開頭幾個字就好）
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..", "..");
const FILE = path.join(ROOT, "content", "story", "帳本.json");
const CARRY_FROM = "2026-12-21"; // 這天起 day:check --strict 擋今天的 carry（W51 d7 手補第壹張）
const OPEN_MAX = 5;
const ONE_LINE = /因為.{2,}今天.{2,}回不去的是.{2,}/;
const PLACEHOLDER = "待寫";
const asList = x => Array.isArray(x) ? x : [];
const str = x => typeof x === "string" && x.trim().length > 0;

// 昨天是哪壹週的第幾天（G：shared 的 addDays、isoWeek、weekDayNo）
function prevDay(G, date) { const d = G.addDays(date, -1); return { date: d, week: G.isoWeek(d), n: G.weekDayNo(d) }; }
function carryOf(ledger, week, n) { const w = ledger && ledger.weeks && ledger.weeks[week]; const c = w && w.carry && w.carry["d" + n]; return c && typeof c === "object" ? c : null; }

// 壹張 carry 合不合格：回傳錯誤字串陣列
function carryErrors(c) {
  if (!c) return ["還沒寫"];
  const E = [];
  if (!str(c.one) || !ONE_LINE.test(c.one)) E.push("one 要寫成「因為…，今天…，回不去的是…」（今天只有壹件事；寫不出「因為」就是流水帳）");
  if (!asList(c.facts).filter(str).length) E.push("facts 至少壹條：今天之後就成立的事（誰不見了、東西在哪、數到幾）");
  if (!str(c.next)) E.push("next 要寫：明天要接什麼");
  if (!Array.isArray(c.names)) E.push("names 要是陣列（今天沒有新叫法就給空陣列）");
  else c.names.forEach((x, i) => { if (!x || !str(x.name) || !str(x.means)) E.push(`names 第 ${i + 1} 筆要有 name 和 means（給第壹次看的人的半句白話）`); });
  if (!Array.isArray(c.open)) E.push("open 要是陣列：還沒收的線，整份");
  else if (c.open.length > OPEN_MAX) E.push(`open 有 ${c.open.length} 條，最多 ${OPEN_MAX} 條：要開新的線，先收壹條或寫「先放著」`);
  if (JSON.stringify(c).includes(PLACEHOLDER)) E.push(`還有「${PLACEHOLDER}」`);
  return E;
}

// 這週 d1～d(upto) 的事實和叫法（照天排）
function weekSoFar(ledger, week, upto) {
  const facts = [], names = [];
  for (let k = 1; k <= upto; k++) {
    const c = carryOf(ledger, week, k);
    if (!c) continue;
    asList(c.facts).filter(str).forEach(f => facts.push(`d${k}：${f}`));
    asList(c.names).forEach(x => x && str(x.name) && names.push(`d${k}：${x.name}＝${x.means || ""}`));
  }
  return { facts, names };
}

// 開工先看的那張（純函式，測試用）。ticRows：這週到昨天每天的 tic 次數 [{ n, rows: [{ name, n, max }] }]；reads：day_reads.json
function showText({ ledger, G, date, ticRows = [], reads = {} }) {
  const n = G.weekDayNo(date), week = G.isoWeek(date), y = prevDay(G, date), yc = carryOf(ledger, y.week, y.n), L = [];
  L.push(`今天 ${date}（${week} d${n}）。先讀完這張再寫；寫完用 day:carry -- save 留給明天。`);
  L.push("");
  L.push(`【昨天留的（${y.week} d${y.n}）】`);
  if (!yc) {
    L.push("  ★昨天沒有 carry（昨天走備援、或還沒用這個流程）：看帳本 weeks 的 hooks、ones 最後壹行，和昨天的 dN.json。");
    const h = asList(ledger && ledger.weeks && ledger.weeks[y.week] && ledger.weeks[y.week].hooks).filter(str).pop();
    if (h) L.push(`  hooks 最後壹行：${h}`);
  } else {
    L.push(`  那件事：${yc.one || "（沒寫）"}`);
    L.push(`  今天要接：${yc.next || "（沒寫）"}`);
    if (asList(yc.names).length) { L.push("  昨天的叫法（照用，第壹次出現補半句交代）："); yc.names.forEach(x => x && L.push(`    ${x.name}＝${x.means}`)); }
  }
  const open = asList(yc && yc.open);
  L.push("");
  L.push(`【還開著的線】${open.length} 條（最多 ${OPEN_MAX}）`);
  open.forEach(o => L.push(`  ・${o}`));
  if (open.length >= OPEN_MAX) L.push("  ★已經滿了：今天要開新的線，先收壹條或寫「先放著」");
  if (n > 1) {
    const s = weekSoFar(ledger, week, n - 1);
    L.push("");
    L.push(`【這週到昨天的事實】${s.facts.length ? "" : "（還沒有）"}`);
    s.facts.forEach(f => L.push(`  ${f}`));
    if (s.names.length) { L.push("【這週用過的叫法】"); s.names.forEach(x => L.push(`  ${x}`)); }
  }
  const r = reads[`${y.week}/d${y.n}`];
  if (r && asList(r.unknownWords).length) { L.push(""); L.push(`【昨天漏看玩家看不懂的字】${r.unknownWords.join("、")}（今天再出現就補交代，或換成前幾天的叫法）`); }
  if (ticRows.length) {
    L.push(""); L.push("【說法這週用了幾次（壹天的上限在括號）】");
    const tot = {};
    ticRows.forEach(d => d.rows.forEach(t => { tot[t.name] = tot[t.name] || { n: 0, max: t.max }; tot[t.name].n += t.n; }));
    L.push("  " + Object.entries(tot).map(([k, v]) => `${k} ${v.n}（${v.max}）`).join("｜"));
  }
  L.push("");
  L.push("【送讀者前自己對四點】");
  L.push("  1 叫法：前幾天出現過的東西用前幾天的叫法；新東西第壹次出現補半句交代");
  L.push("  2 怪事：今天只有壹件事。其他的字不是在講這件事，就寫成普通的日常");
  L.push(`  3 線：今天新開的線算進 open，最多 ${OPEN_MAX} 條；讀者問過的線接了沒`);
  L.push("  4 說法：上面的次數，今天別再多用");
  return L.join("\n");
}

// 寫今天的 carry（會改 ledger；回傳做了什麼）
function saveCarry(ledger, G, date, o) {
  const { putDayLine } = require("./ledger.cjs");
  const n = G.weekDayNo(date), week = G.isoWeek(date), y = prevDay(G, date), yc = carryOf(ledger, y.week, y.n);
  let open = o.keepOpen ? asList(yc && yc.open).slice() : [];
  asList(o.close).forEach(c => { open = open.filter(x => !String(x).startsWith(c)); });
  asList(o.open).forEach(x => { if (!open.includes(x)) open.push(x); });
  const names = asList(o.name).map(s => { const i = String(s).search(/[=＝]/); return i < 0 ? { name: String(s).trim(), means: "" } : { name: s.slice(0, i).trim(), means: s.slice(i + 1).trim() }; });
  const c = { one: o.one || "", names, facts: asList(o.fact), open, next: o.next || "" };
  ledger.weeks = ledger.weeks || {};
  const rec = ledger.weeks[week] = ledger.weeks[week] || {};
  rec.carry = rec.carry || {};
  rec.carry["d" + n] = c;
  const done = [`weeks.${week}.carry.d${n} 寫好了`];
  if (str(c.one)) done.push(putDayLine(ledger, `weeks.${week}.ones`, n, c.one));
  if (str(c.next)) done.push(putDayLine(ledger, `weeks.${week}.hooks`, n, c.next));
  return { carry: c, done, errors: carryErrors(c) };
}

// 指令列：--name a --name b 收成陣列
function parseArgs(argv) {
  const o = { cmd: argv[0] }, many = ["fact", "name", "open", "close"];
  for (let i = 1; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--keep-open") { o.keepOpen = true; continue; }
    if (!a.startsWith("--")) continue;
    const k = a.slice(2), v = argv[i + 1]; i++;
    if (many.includes(k)) (o[k] = o[k] || []).push(v); else o[k] = v;
  }
  return o;
}

function ticRowsFor(ledger, week, upto) {
  const { ticCounts } = require("./tic_check.cjs"), script = ((ledger.extend && ledger.extend.weeks && ledger.extend.weeks[week]) || {}).script || {}, out = [];
  for (let k = 1; k <= upto; k++) {
    const f = path.join(ROOT, "content", "weeks", week, `d${k}.json`);
    if (fs.existsSync(f)) out.push({ n: k, rows: ticCounts(JSON.parse(fs.readFileSync(f, "utf8")), (script["d" + k] || {}).must) });
  }
  return out;
}

function main() {
  const o = parseArgs(process.argv.slice(2)), { load } = require("../../../test/load_shared.cjs"), G = load();
  const date = o.date || G.taipeiDay(Date.now()), ledger = JSON.parse(fs.readFileSync(FILE, "utf8"));
  if (o.cmd === "show") {
    let reads = {}; try { reads = JSON.parse(fs.readFileSync(path.join(ROOT, "content", "story", "day_reads.json"), "utf8")); } catch (e) { /* 還沒有試讀紀錄 */ }
    const n = G.weekDayNo(date);
    console.log(showText({ ledger, G, date, reads, ticRows: n > 1 ? ticRowsFor(ledger, G.isoWeek(date), n - 1) : [] }));
    return;
  }
  if (o.cmd === "save") {
    const r = saveCarry(ledger, G, date, o);
    fs.writeFileSync(FILE, JSON.stringify(ledger, null, 2)); // 帳本原本就是縮排 2、結尾沒有換行
    r.done.forEach(x => console.log(x));
    console.log(JSON.stringify(r.carry, null, 2));
    if (r.errors.length) { console.log("還不合格（day:check --strict 會擋）："); r.errors.forEach(e => console.log("  " + e)); process.exitCode = 1; }
    return;
  }
  console.log("用法：npm run day:carry -- show [--date D]｜save [--date D] --one … --fact … --next … [--name 叫法=交代] [--keep-open] [--open 線] [--close 線]");
  process.exitCode = 1;
}
if (require.main === module) main();
module.exports = { CARRY_FROM, OPEN_MAX, ONE_LINE, prevDay, carryOf, carryErrors, weekSoFar, showText, saveCarry, parseArgs };
