// 佩佩克蘇魯的「原味」量測（12-11 翊文：「把味道量測做成 repo 裡的工具，這個劇情要知道」）
//   為什麼：W46～W50 佩佩從畫面上消失（第 1 代 43% 的句子提到佩佩，W50 剩 2%），句子從 11 字變 28 字，
//           冷靜到荒謬的括號一句都沒有。世界規則 13～16（迷因當真、反應比事情小、規則寫在牌上、佩佩是那個不可名狀）補的就是這一半。
//   npm run story:flavor                        第 1～3 代的基準 ＋ 每週（已出的 dN.json、帳本裡還沒出的週劇本）
//   npm run story:flavor -- --week 2026-W51     只看這週（加上基準方便對照）
//   npm run story:flavor -- --asides            順便列出括號句（讀口氣用；帳本的劇本可能有還沒上線的字，不要貼到外面）
//   npm run story:flavor -- --strict            有警告就 exit 1（門檻還沒定，先不放進 npm test）
//   npm run story:flavor -- --text 檔案.txt     量一段草稿（一行一句），寫樣稿時用
// 只算玩家看得到的字：帳本的 truth、understood、audit、note… 這些欄位不算。
"use strict";
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..", "..");

// 迷因的東西：手作坊的選項、稀有度、第 1 代的展品。改這張表就改了量法，改了要寫進日誌
const MEME = ["運動服", "腳跟", "蹲", "瓜子", "賓士", "祭司", "嘔吐", "吐", "帽子", "毛帽", "皇冠", "躺平", "比讚", "倒立", "微醺", "虹彩", "8+9", "莫斯科", "抱枕", "失敗作", "傳說級", "不可名狀", "雕像", "神像"];
const PEPE = /佩佩|祂/;
const RULE = /理智|檢定|\dD\d|扣[壹貳參肆伍陸柒捌玖拾一二三四五六七八九十\d]|神話值|擲/;
const LOOK = /看著你|看你|眨|在動|回頭|轉過來|盯/;
const ASIDE = /^[（(].*[）)]$/;
// 門檻（草稿，延伸劇情世界可以改）：一天至少一句看得到佩佩的東西、一週至少一句括號、平均句長
const LIMIT = { avgLen: 20, asidesPerWeek: 1 };
const SKIP_KEY = /^(truth|understood|audit|note|why|answer|secret|src|id|type|need|when|key|clue|clues|art|img|icon|where|scene|free|dir|kind|stage)$/i;

function strings(x, key = "", out = []) {
  if (typeof x === "string") { if (/[\u4e00-\u9fff]/.test(x) && !SKIP_KEY.test(key)) out.push(x); }
  else if (Array.isArray(x)) x.forEach(v => strings(v, key, out));
  else if (x && typeof x === "object") for (const k of Object.keys(x)) if (!SKIP_KEY.test(k)) strings(x[k], k, out);
  return out;
}
function lines(list) { return list.flatMap(s => String(s).split("\n")).map(s => s.trim()).filter(Boolean); }
const memeOf = l => MEME.filter(w => l.includes(w));
// 量一組句子（純函式，測試用）
function measure(list) {
  const L = lines(list), n = L.length || 1, meme = {};
  let memeLines = 0;
  for (const l of L) { const hit = memeOf(l); hit.forEach(w => { meme[w] = (meme[w] || 0) + 1; }); if (hit.length) memeLines++; }
  const pct = k => Math.round(100 * k / n);
  return {
    lines: L.length, avgLen: +(L.reduce((a, l) => a + l.length, 0) / n).toFixed(1),
    pepe: pct(L.filter(l => PEPE.test(l)).length), meme: pct(memeLines), rule: pct(L.filter(l => RULE.test(l)).length), look: pct(L.filter(l => LOOK.test(l)).length),
    asides: L.filter(l => ASIDE.test(l)), top: Object.entries(meme).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([w, k]) => w + k),
  };
}
// 一天有沒有看得到佩佩的東西
const dayHasPepe = list => lines(list).some(l => PEPE.test(l) || memeOf(l).length > 0);
// 一週的警告
function warn(days, m) {
  const out = [];
  for (const [d, list] of days) if (!dayHasPepe(list)) out.push(`${d} 整天沒有佩佩的東西`);
  if (m.asides.length < LIMIT.asidesPerWeek) out.push("整週沒有括號句");
  if (m.avgLen > LIMIT.avgLen) out.push(`平均每句 ${m.avgLen} 字（原味 11～13 字，超過 ${LIMIT.avgLen}）`);
  if (m.rule === 0) out.push("沒有一句提到理智、檢定、骰子（規則 15）");
  return out;
}
// 舊文字當基準：從 js 檔兩個標記之間抓雙引號字串
function grab(file, from, to) {
  const s = fs.readFileSync(path.join(ROOT, file), "utf8"), a = s.indexOf(from);
  if (a < 0) return [];
  const b = to ? s.indexOf(to, a + 1) : -1, part = s.slice(a, b < 0 ? s.length : b);
  return [...part.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map(x => x[1].split("\\n").join("\n")).filter(x => /[\u4e00-\u9fff]/.test(x));
}
function baselines() {
  return [
    ["第 1 代 展品＋起源", grab("shared/core/config.js", "export const EXHIBITS", "export const GEN_TEXT")],
    ["第 2 代 章 1-3＋禁書＋新展品", grab("shared/core/content.js", "export const STORY_CHAPTERS", "export const COMMISSION_POOL")],
  ];
}
// 每週：已經出的 dN.json 優先；還沒出的天用帳本的劇本
function weeks(only) {
  const out = [], wdir = path.join(ROOT, "content", "weeks");
  let ledger = {};
  try { ledger = JSON.parse(fs.readFileSync(path.join(ROOT, "content", "story", "帳本.json"), "utf8")).extend.weeks || {}; } catch (e) { ledger = {}; }
  const names = new Set([...(fs.existsSync(wdir) ? fs.readdirSync(wdir).filter(d => /^\d{4}-W\d\d$/.test(d)) : []), ...Object.keys(ledger).filter(w => ledger[w] && ledger[w].script)]);
  for (const w of [...names].sort()) {
    if (only && w !== only) continue;
    const days = [], src = [];
    for (let i = 1; i <= 7; i++) {
      const f = path.join(wdir, w, `d${i}.json`);
      if (fs.existsSync(f)) { days.push([`d${i}`, strings(JSON.parse(fs.readFileSync(f, "utf8")))]); src.push("出"); continue; }
      const sc = ledger[w] && ledger[w].script && ledger[w].script[`d${i}`];
      if (sc) { days.push([`d${i}`, strings(sc)]); src.push("稿"); }
    }
    if (days.length) out.push({ week: w, days, src: src.join("") });
  }
  return out;
}
function row(name, m) {
  return `${name}｜${m.lines} 句｜平均 ${m.avgLen} 字｜佩佩 ${m.pepe}%｜迷因 ${m.meme}%｜規則字 ${m.rule}%｜回頭看 ${m.look}%｜括號 ${m.asides.length}｜${m.top.join(" ")}`;
}
function main(argv) {
  const has = k => argv.includes(k), val = k => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
  const asides = has("--asides"), strict = has("--strict"), only = val("--week"), text = val("--text");
  const print = (name, m) => { console.log(row(name, m)); if (asides) m.asides.forEach(a => console.log("    " + a)); };
  if (text) {
    const list = fs.readFileSync(path.resolve(text), "utf8").split("\n");
    const m = measure(list); print("草稿", m); warn([["草稿", list]], m).forEach(x => console.log("  ⚠ " + x));
    return 0;
  }
  console.log("基準（原味）");
  for (const [name, list] of baselines()) print("  " + name, measure(list));
  console.log("每週（出＝已經出的 dN.json，稿＝帳本裡的劇本）");
  let bad = 0;
  for (const w of weeks(only)) {
    const m = measure(w.days.flatMap(d => d[1])), ws = warn(w.days, m);
    print(`  ${w.week} [${w.src}]`, m);
    ws.forEach(x => console.log("    ⚠ " + x));
    bad += ws.length;
  }
  console.log(bad ? `共 ${bad} 個警告（門檻是草稿：tools/content/story/flavor.cjs 的 LIMIT）` : "沒有警告");
  return strict && bad ? 1 : 0;
}
module.exports = { measure, dayHasPepe, warn, strings, MEME, LIMIT };
if (require.main === module) process.exit(main(process.argv.slice(2)));
