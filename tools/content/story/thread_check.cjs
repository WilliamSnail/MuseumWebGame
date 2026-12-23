// 埋的梗有沒有追到、有沒有「看懂」（12-11 翊文：「埋的梗都有追到嗎，然後『看懂』嗎」「設計一套準確的方法並測試」）
//   npm run story:threads              全部列出來（舊帳只警告）
//   npm run story:threads -- --strict  有錯就 exit 1（npm test 用這個；FROM 以前的只算警告）
//   npm run story:threads -- --strict --due  收線週過了還沒寫看懂也算錯（day:check 用這個）。npm test 只印警告：那是「時間到了」，不是這個 PR 弄壞的，
//                                      不能讓所有人的 PR 在週一早上五點一起變紅（12-24）
//   npm run story:threads -- --date 2026-12-20   當成那天來算（測試、排程補跑用）
//
// 一條梗的一生：種下（dN 的 clue）→ 收線（帳本的謎 closed／registry 的 paid）→ 看懂（dN 的 understand 或固定的 UNDERSTAND_TEXT）。
// 以前各管各的：registry_check 只看字有沒有出現、week_check 只看 need 的線索存在、謎 closed 不要求看懂。這支把它們串起來，只查機械查得準的：
//   1 收線要有看懂：謎 closed 或 closeBy 已過 → 要有 u-<謎 id>，或 registry 有一列 mystery 指到它、understood 有東西
//     registry 的 paid → 要有 understood（看懂的 id），或 payoff 寫「不收：原因」
//   2 看懂拿得到：看懂的每條 need，照 shared/story/clues.js 的 clReachable：書永遠拿得到；房間、特展的畫只在同一個 ISO 週
//   3 線索有主：每條 clue 要被看懂用到、或在 revealBeats 的 clues、或在 registry 的 clues
//   4 registry 新欄位的 id 要對得上：mystery（帳本 mysteries）、clues（dN 的 clue）、understood（u-… 或固定條目）
//   5 信仰線（帳本 main.core.relics.line）：已經過了的那幾件要在 registry 有一列（words 有它的標題，或 reg 指到），走到「祂」那件要有看懂
// 舊帳：FROM 以前種下或收線的只警告（W46～W51 不是照這套寫的）；FROM 起是錯，npm test 會擋。
"use strict";
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..", "..");
const FROM = "2026-W52";
const list = v => (Array.isArray(v) ? v : (v && Array.isArray(v.list) ? v.list : []));
const isObj = x => !!x && typeof x === "object" && !Array.isArray(x);
const weekOf = s => { const m = String(s || "").match(/\d{4}-W\d{2}/); return m ? m[0] : ""; };

// lib：G.storyLibrary 的結果；ledger：帳本；registry：registry.json；fixedIds：UNDERSTAND_TEXT 的 id；today：YYYY-MM-DD；isoWeek：G.isoWeek
function threadIssues({ lib, ledger, registry, fixedIds = [], today, isoWeek, from = FROM }) {
  const errors = [], warnings = [], late = [], nowWeek = isoWeek(today);
  const say = (week, msg) => (week && week >= from ? errors : warnings).push(msg);
  // ---- 收集：線索從哪來、看懂在哪 ----
  const clues = new Map(), unders = new Map();
  Object.keys((lib && lib.weeks) || {}).sort().forEach(label => {
    const days = lib.weeks[label].days || {};
    Object.keys(days).sort().forEach(n => {
      const d = days[n]; if (!isObj(d)) return;
      const at = { label, n: +n, date: d.date || "" }, spot = `${label}/d${n}`;
      const add = (id, kind) => { if (typeof id === "string" && !clues.has(id)) clues.set(id, { ...at, kind, spot }); };
      list(d.books).forEach(b => isObj(b) && add(b.clue, "book"));
      list(d.adds).forEach(r => isObj(r) && add(r.clue, "room"));
      list(d.show && d.show.works).forEach(x => isObj(x) && add(x.clue, "work"));
      list(d.understand).forEach(u => { if (isObj(u) && typeof u.id === "string") unders.set(u.id, { ...at, need: list(u.need), spot }); });
    });
  });
  const fixed = new Set(fixedIds), hasUnder = id => unders.has(id) || fixed.has(id);
  const reg = list(registry), myst = list(ledger && ledger.mysteries);
  const mystIds = new Set(myst.map(m => m && m.id));
  const owned = new Set();
  unders.forEach(u => u.need.forEach(c => owned.add(c)));
  list(ledger && ledger.revealBeats).concat(list(ledger && ledger.revealBeatsArchive)).forEach(b => list(b && b.clues).forEach(c => owned.add(c)));
  reg.forEach(r => list(r && r.clues).forEach(c => owned.add(c)));

  // 2 看懂拿得到
  unders.forEach((u, id) => u.need.forEach(c => {
    const s = clues.get(c);
    if (!s) return; // 找不到的 week_check 已經擋
    if (s.kind !== "book" && isoWeek(s.date) !== isoWeek(u.date)) say(u.label, `${u.spot} 看懂「${id}」要的線索「${c}」在 ${s.spot} 的${s.kind === "room" ? "房間" : "特展的畫"}：過了那週玩家就拿不到，這條看懂可能永遠解不開（改放書，或看懂放同一週）`);
  }));
  // 3 線索有主
  clues.forEach((s, id) => { if (!owned.has(id)) say(s.label, `${s.spot} 的線索「${id}」沒有主：沒有看懂用到、不在 revealBeats、registry 也沒寫它的 clues（埋了沒人收）`); });
  // 1 謎收線要有看懂
  myst.forEach(m => {
    if (!isObj(m) || !m.id) return;
    const due = weekOf(m.closeBy), closed = m.status === "closed" || (due && due < nowWeek);
    if (!closed) return;
    const viaReg = reg.some(r => r && r.mystery === m.id && r.understood && hasUnder(r.understood));
    if (!unders.has(`u-${m.id}`) && !viaReg) (m.status !== "closed" && due >= from ? msg => late.push(msg) : msg => say(due || nowWeek, msg))(`謎「${m.id}」${m.status === "closed" ? "已經 closed" : `的 closeBy ${due} 已過`}，但沒有看懂（dN 沒有 u-${m.id}，registry 也沒有一列 mystery 指到它、寫了 understood）`);
  });
  // 1、4 registry
  reg.forEach(r => {
    if (!isObj(r) || !r.id) return;
    const due = weekOf(r.payoff), tag = `registry「${r.id}」`;
    if (r.mystery !== undefined && !mystIds.has(r.mystery)) errors.push(`${tag} 的 mystery「${r.mystery}」帳本沒有這個謎`);
    list(r.clues).forEach(c => { if (!clues.has(c)) say(due || nowWeek, `${tag} 的 clues「${c}」在 dN 找不到（還沒種，或 id 打錯）`); });
    const noPay = typeof r.payoff === "string" && r.payoff.startsWith("不收");
    if (r.understood !== undefined && !(typeof r.understood === "string" && (r.understood.startsWith("不收") || hasUnder(r.understood)))) say(due || nowWeek, `${tag} 的 understood「${r.understood}」找不到（dN 的 u-… 或固定的看懂都沒有）`);
    if (r.status === "paid" && !noPay && !(typeof r.understood === "string" && (r.understood.startsWith("不收") || hasUnder(r.understood)))) say(due, `${tag} 已經 paid，但沒寫 understood（由哪條看懂收；不收就寫「不收：原因」）`);
  });
  // 5 信仰線
  const relics = ledger && ledger.main && ledger.main.core && ledger.main.core.relics;
  list(relics && relics.line).forEach(x => {
    if (!isObj(x) || !x.week || x.week > nowWeek) return; // 還沒到的不查
    // 「放了」看內容裡有沒有出現標題，不看日期：排了沒寫不能讓全部測試變紅（12-11 檢查）
    // 只看每天的檔：週檔（week.json）會先寫到名字，那還不算放了（12-24）
    const name = (/[《〈]([^》〉]+)[》〉]/.exec(String(x.title || "")) || [])[1] || String(x.title || "");
    if (!JSON.stringify(Object.keys((lib && lib.weeks) || {}).filter(w => w >= x.week).map(w => lib.weeks[w].days)).includes(name)) { if (x.week < nowWeek) warnings.push(`信仰線 ${x.week}〈${x.title}〉排了，內容裡還沒看到（放到後面的週，或改信仰線）`); return; }
    const r = x.reg ? reg.find(y => y && y.id === x.reg) : reg.find(y => y && list(y.words).some(w => String(x.title || "").includes(w) || String(w).includes(x.title)));
    if (!r) say(x.week, `信仰線 ${x.week}〈${x.title}〉已經放了，但 registry 沒有一列追它（words 寫它的標題，或 line 寫 reg）`);
    else if (x.step === "祂" && !(r.understood && hasUnder(r.understood))) say(x.week, `信仰線走到「祂」（${x.week}〈${x.title}〉）要有一條看懂收（registry「${r.id}」的 understood）`);
  });
  return { errors, warnings, late, counts: { clues: clues.size, owned: [...clues.keys()].filter(id => owned.has(id)).length, understand: unders.size, mysteries: myst.length, registry: reg.length } };
}

function main(argv) {
  const G = require("../../../test/load_shared.cjs").load(), { readWeeks } = require("../day/week_check.cjs"), { writeDay } = require("../day/day_lib.cjs");
  const rd = f => JSON.parse(fs.readFileSync(path.join(ROOT, f), "utf8"));
  const i = argv.indexOf("--date"), today = i >= 0 ? argv[i + 1] : writeDay(); // 清晨五點以前寫的是等一下要打開的那天
  const opt = G.NUM.story && G.NUM.story.vote && G.NUM.story.vote.options;
  const lib = G.storyLibrary(readWeeks().files, opt ? opt[0] : undefined);
  const r = threadIssues({ lib, ledger: rd("content/story/帳本.json"), registry: rd("content/story/registry.json"), fixedIds: G.UNDERSTAND_TEXT.map(x => x.id), today, isoWeek: G.isoWeek });
  const c = r.counts;
  console.log(`追梗（${today}）：線索 ${c.clues} 條，有主 ${c.owned} 條；看懂 ${c.understand} 條；謎 ${c.mysteries} 個；registry ${c.registry} 列`);
  r.errors.forEach(x => console.log("  ✗ " + x));
  const due = argv.includes("--due") ? r.late : [];
  r.late.forEach(x => console.log((due.length ? "  ✗ " : "  警告（收線週過了，寫內容的人要補）") + x));
  if (argv.includes("--all")) r.warnings.forEach(x => console.log("  警告 " + x));
  else if (r.warnings.length) console.log(`  （舊帳 ${r.warnings.length} 條只警告，${FROM} 以前的；加 --all 列出來）`);
  const bad = r.errors.length + due.length;
  console.log(bad ? `✗ ${bad} 個錯（${FROM} 起的梗要追到、要能看懂）` : "✓ 沒有錯");
  return argv.includes("--strict") && bad ? 1 : 0;
}
module.exports = { threadIssues, FROM };
if (require.main === module) process.exit(main(process.argv.slice(2)));
