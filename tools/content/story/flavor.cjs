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
const { noGrid } = require("../day/day_lib.cjs");
const ROOT = path.join(__dirname, "..", "..", "..");

// 迷因的東西：手作坊的選項、稀有度、第 1 代的展品。改這張表就改了量法，改了要寫進日誌
const MEME = ["運動服", "腳跟", "蹲", "瓜子", "賓士", "祭司", "嘔吐", "吐", "帽子", "毛帽", "皇冠", "躺平", "比讚", "倒立", "微醺", "虹彩", "8+9", "莫斯科", "抱枕", "失敗作", "傳說級", "不可名狀", "雕像", "神像"];
const PEPE = /佩佩|祂/;
const RULE = /理智|檢定|\dD\d|扣[壹貳參肆伍陸柒捌玖拾一二三四五六七八九十\d]|神話值|擲/;
const LOOK = /看著你|看你|眨|在動|回頭|轉過來|盯|數你|數完你|跟著你|跟到|比你先到|等你/; // 東西反過來對你做事（舊規則 5、8）
const ASIDE = /^[（(].*[）)]$/;
// 門檻（草稿，延伸劇情世界可以改）：一天至少一句看得到佩佩的東西、一週至少一句括號、平均句長
const LIMIT = { avgLen: 20, asidesPerWeek: 1 };
const SKIP_KEY = /^(truth|understood|audit|note|why|answer|secret|src|id|type|need|when|key|clue|clues|art|img|icon|where|scene|free|dir|kind|stage)$/i;

function strings(x, key = "", out = []) {
  if (typeof x === "string") { if (/[\u4e00-\u9fff]/.test(x) && !SKIP_KEY.test(key)) out.push(x); }
  else if (Array.isArray(x)) x.forEach(v => strings(v, key, out));
  else if (x && typeof x === "object") for (const k of Object.keys(x)) if (!SKIP_KEY.test(k)) strings(k === "cellarScene" || k === "cellarRoom" ? noGrid(x[k]) : x[k], k, out);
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
// 「今天有佩佩的東西」只認佩佩本身（12-11 審查第 7 條：吐、雕像、帽子這類一般字太容易碰到，「他吐了口氣」不能算）
const PEPE_THING = /佩佩|祂|蹲|運動服|腳跟|瓜子|躺平|比讚|8\+9/;
const dayHasPepe = list => lines(list).some(l => PEPE_THING.test(l));
// 正文：書名、名字、標籤不算（書名叫《抱枕》不等於今天有佩佩）
const BODY_SKIP = /^(title|name|label|ask|from|who|hint)$/i;
const bodyStrings = (x, key = "", out = []) => {
  if (typeof x === "string") { if (!BODY_SKIP.test(key)) strings(x, key, out); }
  else if (Array.isArray(x)) x.forEach(v => bodyStrings(v, key, out));
  else if (x && typeof x === "object") for (const k of Object.keys(x)) if (!BODY_SKIP.test(k) && !SKIP_KEY.test(k)) bodyStrings(k === "cellarScene" || k === "cellarRoom" ? noGrid(x[k]) : x[k], k, out);
  return out;
};
// 一週的警告
function warn(days, m) {
  const out = [];
  for (const [d, list] of days) if (!dayHasPepe(list)) out.push(`${d} 整天沒有佩佩的東西`);
  if (m.asides.length < LIMIT.asidesPerWeek) out.push("整週沒有括號句");
  if (m.avgLen > LIMIT.avgLen) out.push(`平均每句 ${m.avgLen} 字（原味 11～13 字，超過 ${LIMIT.avgLen}）`);
  if (m.rule === 0) out.push("沒有一句提到理智、檢定、骰子（規則 15）");
  return out;
}
// 每天排程用（day:check、day:pr 叫這個）：今天的檔和這週到今天為止。只提醒，不擋
//   day：今天的 dN.json 物件；weekDays：{ 1: d1 物件, 2: … }（到今天為止）；weekday 1～7；relic：帳本 extend.weeks.<週>.relic（館藏日那件，決定 0192）
function relicTitle(relic) { const m = String(relic || "").match(/[《〈]([^》〉]+)[》〉]/); return m ? m[1] : ""; }
function dayFlavor({ day, weekDays = {}, weekday, relic }) {
  const today = strings(day || {}), m = measure(today);
  const wk = measure(Object.keys(weekDays).filter(k => +k <= weekday).flatMap(k => strings(weekDays[k] || {})));
  const out = [];
  if (!day) return { today: m, week: wk, warnings: out };
  if (!dayHasPepe(bodyStrings(day || {}))) out.push("今天整天沒有佩佩的東西（決定 0192：每天至少一樣，要在正文；只算佩佩、祂、蹲、運動服、腳跟、瓜子、躺平、比讚、8+9）");
  if (m.avgLen > LIMIT.avgLen) out.push(`今天平均每句 ${m.avgLen} 字（原味 11～13 字；說明牌、書盡量短）`);
  const t = relicTitle(relic);
  if (weekday === 3 && t && !today.some(s => s.includes(t))) out.push(`今天是館藏日（週三），帳本的「${t}」還沒放進今天的書或特展`);
  if (weekday === 7 && wk.asides.length < LIMIT.asidesPerWeek) out.push("這週到今天還沒有括號句（規則 14：你的反應比事情小）");
  if (weekday === 7 && wk.rule === 0) out.push("這週到今天沒有一句理智、檢定、骰子的字（規則 15：規則寫在說明牌上）");
  return { today: m, week: wk, warnings: out };
}
const flavorRow = (name, m) => `${name}：${m.lines} 句、平均 ${m.avgLen} 字、佩佩 ${m.pepe}%、迷因 ${m.meme}%、規則字 ${m.rule}%、括號 ${m.asides.length}`;
// ---- 信仰線（翊文 12-11：「讓每週三的館藏日一件一件疊起來：先只看到痕跡，再看到用具，再看到人，最後才用祂」「連結到我們的拓展世界觀」「文化部為什麼那麼神秘也可以連上來」）----
// 帳本 main.core.relics.line：[{ week: "2026-W52", title: "躺平經", step: "痕跡", links: ["m-sluice", "guard", "m-capital"], text: "說明牌四行（選填）" }]
//   step 只能照 LINE_STEPS 往前走，一次最多一步；「祂」這個字在走到「祂」之前不能出現。
//   links 掛到已經有的世界觀：設定追蹤表 registry.json 的 id、館外地圖 content/map/館外.json 的 id、交代人 taskGivers 的 id、謎 mysteries 的 id。
const LINE_STEPS = ["痕跡", "用具", "人", "祂"];
function worldIds(ledger, registry, map) {
  const ids = new Map(), add = (id, kind) => { if (id) ids.set(String(id), kind); };
  ((registry && registry.list) || []).forEach(x => add(x.id, "設定"));
  const spots = map && map.spots; (Array.isArray(spots) ? spots : Object.values(spots || {})).forEach(x => add(x && x.id, "館外"));
  const list = v => (Array.isArray(v) ? v : (v && v.list) || []);
  list(ledger && ledger.taskGivers).forEach(x => add(x && x.id, "交代人"));
  list(ledger && ledger.mysteries).forEach(x => add(x && x.id, "謎"));
  return ids;
}
function lineCheck(ledger, registry, map) {
  const R = ledger && ledger.main && ledger.main.core && ledger.main.core.relics, line = R && Array.isArray(R.line) ? R.line.slice().sort((a, b) => String(a.week).localeCompare(String(b.week))) : null;
  if (!line) return { line: null, errors: [], warnings: ["帳本還沒有 main.core.relics.line（信仰線；格式寫在 tools/content/story/flavor.cjs 的 lineCheck 上面）"], kinds: {} };
  const ids = worldIds(ledger, registry, map), errors = [], warnings = [], kinds = {};
  let prev = -1;
  for (const x of line) {
    const tag = `${x.week}〈${x.title}〉`, at = LINE_STEPS.indexOf(x.step);
    if (at < 0) { errors.push(`${tag}：step 要是 ${LINE_STEPS.join("／")}`); continue; }
    if (at > prev + 1) warnings.push(`${tag}：從「${LINE_STEPS[prev] || "（還沒開始）"}」跳到「${x.step}」，一次只走一步`);
    if (at < prev) warnings.push(`${tag}：從「${LINE_STEPS[prev]}」退回「${x.step}」（是回聲的話沒關係）`);
    if (at < LINE_STEPS.indexOf("祂") && /祂/.test(String(x.text || "") + x.title)) errors.push(`${tag}：還沒走到「祂」，不能出現「祂」`);
    const links = Array.isArray(x.links) ? x.links : [];
    if (!links.length) warnings.push(`${tag}：沒有掛到世界觀（links 空的）`);
    for (const id of links) { const k = ids.get(String(id)); if (!k) errors.push(`${tag}：links 的「${id}」找不到（設定追蹤表、館外地圖、交代人、謎都沒有）`); else (kinds[k] = kinds[k] || new Set()).add(String(id)); }
    prev = Math.max(prev, at);
  }
  return { line, errors, warnings, kinds: Object.fromEntries(Object.entries(kinds).map(([k, s]) => [k, [...s]])), reached: LINE_STEPS[prev] || null };
}
function lineAt(ledger, week) { const R = ledger && ledger.main && ledger.main.core && ledger.main.core.relics; return R && Array.isArray(R.line) ? R.line.find(x => x.week === week) || null : null; }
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
  { const rd = f => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, f), "utf8")); } catch (e) { return null; } };
    const L = lineCheck(rd("content/story/帳本.json"), rd("content/story/registry.json"), rd("content/map/館外.json"));
    console.log("信仰線（帳本 main.core.relics.line：痕跡 → 用具 → 人 → 祂）");
    if (L.line) { L.line.forEach(x => console.log(`  ${x.week}〈${x.title}〉${x.step}｜${(x.links || []).join("、")}`)); console.log(`  走到：${L.reached || "還沒開始"}；掛到的世界觀：${Object.entries(L.kinds).map(([k, v]) => k + " " + v.length).join("、") || "沒有"}`); }
    L.errors.forEach(x => console.log("    ✗ " + x)); L.warnings.forEach(x => console.log("    ⚠ " + x));
    bad += L.warnings.length; if (L.errors.length) bad += L.errors.length; }
  console.log(bad ? `共 ${bad} 個警告（門檻是草稿：tools/content/story/flavor.cjs 的 LIMIT）` : "沒有警告");
  return strict && bad ? 1 : 0;
}
module.exports = { measure, dayHasPepe, bodyStrings, PEPE_THING, warn, strings, dayFlavor, flavorRow, relicTitle, lineCheck, lineAt, worldIds, LINE_STEPS, MEME, LIMIT };
if (require.main === module) process.exit(main(process.argv.slice(2)));
