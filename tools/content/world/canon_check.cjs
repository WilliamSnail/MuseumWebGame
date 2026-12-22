// 世界擴展準則的檢查（docs/規劃/劇情/世界擴展準則.md 第柒節；翊文 11-29：照規矩、有邏輯地拓展世界觀）
// 1. 定案事實清單：編號照順序、原句在那個檔裡找得到、看得到／規則欄合格、不用退役的詞
// 2. 帳本：FROM 這週起、有 script 的週，要寫「規則 N」、vol、ladder（同壹卷往深壹次最多壹階）、grow（不能連四週往下挖）
// 用法：node tools/content/world/canon_check.cjs
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..", "..");
const DOC = path.join(ROOT, "docs", "規劃", "劇情", "世界擴展準則.md");
const LEDGER = path.join(ROOT, "content", "story", "帳本.json");

const { scriptReadErrors } = require("../story/read_check.cjs");
const { fixedLines } = require("../day/day_lib.cjs");
const { phenomenonErrors } = require("../story/book_web.cjs");
const registryList = () => JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "..", "content", "story", "registry.json"), "utf8")).list;
const FROM = "2026-W50";
const SEEN = ["開場", "當週", "要解開", "地下", "觸發"];
const LADDER = ["看見", "被看", "被數", "被借"]; // 只記玩家的「你」；被請進去只給角色和結局，不算
const GROW = ["往下挖", "往外長"];
const MAX_DOWN = 3; // 往下挖最多連續幾週
const RULES = 16;   // 世界規則重塑.md 第壹節有幾條
// 決定 0168 退役的詞（事實清單不能用）
const RETIRED = ["差壹隻", "差一隻"];

// 原始檔和原句比對前的整理：JS／JSON 字串裡的 \n、可以點的字 [[字|動作]]、空白都拿掉
const squash = s => String(s).replace(/\\n/g, "").replace(/\[\[([^|\]]+)\|[^\]]*\]\]/g, "$1").replace(/\s+/g, "");

// 清單那張表（兩個註解中間）。回傳 [{ id, quote, file, seen, rules, since }]
function parseFacts(md) {
  const m = /<!-- 事實清單[^>]*-->([\s\S]*?)<!-- \/事實清單 -->/.exec(md);
  if (!m) return null;
  return m[1].split(/\r?\n/).filter(l => /^\|\s*F/.test(l)).map(l => {
    const c = l.split("|").slice(1, -1).map(x => x.trim());
    return { id: c[0], quote: c[1], file: String(c[2] || "").replace(/`/g, ""), seen: c[3], rules: c[4], since: c[5], cells: c.length };
  });
}

// read(file) 回傳檔案內容；沒有這個檔回傳 null
function checkFacts(md, read) {
  const errors = [], rows = parseFacts(md);
  if (!rows) return ["找不到事實清單（<!-- 事實清單 --> 到 <!-- /事實清單 -->）"];
  if (!rows.length) return ["事實清單是空的"];
  rows.forEach((r, i) => {
    const E = msg => errors.push(`${r.id}：${msg}`);
    if (r.cells !== 6) return E(`要有 6 欄（現在 ${r.cells}；原句裡不能有直線符號）`);
    const want = "F" + String(i + 1).padStart(2, "0");
    if (r.id !== want) E(`編號要照順序，這壹列應該是 ${want}`);
    if (!SEEN.includes(r.seen)) E(`「看得到」要是 ${SEEN.join("、")}`);
    const nums = String(r.rules).split("、").map(Number);
    if (!nums.every(n => Number.isInteger(n) && n >= 1 && n <= RULES)) E(`規則要是 1～${RULES}，用「、」隔開`);
    if (!r.since) E("要寫「定於」");
    RETIRED.filter(w => r.quote.includes(w)).forEach(w => E(`用了退役的詞「${w}」（決定 0168）`));
    const text = r.file ? read(r.file) : null;
    if (text === null) return E(`檔案不存在：${r.file}`);
    const hay = squash(text);
    const parts = String(r.quote).split("／").map(squash).filter(Boolean);
    if (!parts.length) E("原句是空的");
    parts.filter(p => !hay.includes(p)).forEach(p => E(`${r.file} 裡找不到原句「${p}」（照原始檔抄，壹和一不能混）`));
  });
  return errors;
}

// 原味（世界擴展準則〈原味〉）
const FLAVOUR_FROM = "2026-W51", FLAVOUR = /佩佩|運動服|腳跟|蹲|瓜子|帽|賓士|抱枕|牠/;

const READ_FROM = "2026-W52";

// 原味：每天一定要照放的句子（必寫句和補句）至少一樣佩佩的東西，整週至少一句括號裡的「你」。草稿給讀者讀之前也查（read_check --script）
function flavourIssues(script) {
  const out = [], E = x => out.push(x);
  const days = Object.keys(script).filter(d => /^d[1-7]$/.test(d)), text = d => fixedLines(script[d]).map(m => m.text).join(""); // 補句（add）也是一定要照放的，一起算
  days.filter(d => !FLAVOUR.test(text(d))).forEach(d => E(`script.${d} 看不到佩佩的東西（運動服、腳跟貼地、蹲、瓜子、帽、賓士、抱枕、牠）：見 世界擴展準則〈原味〉`));
  if (days.length && !days.some(d => /[(（]你/.test(text(d)))) E("整週沒有半句括號裡的「你」（原味第 3 條）");
  return out;
}
function checkLedger(L) {
  const errors = [];
  const weeks = (L && L.extend && L.extend.weeks) || {};
  const deepest = {}; // vol → 目前到哪壹階
  let down = 0;
  for (const k of Object.keys(weeks).sort()) {
    const w = weeks[k], E = msg => errors.push(`extend.weeks.${k}：${msg}`);
    const must = k >= FROM && w.script !== undefined;
    if (must) {
      const note = String((w.script && w.script.note) || "");
      const nums = [];
      note.replace(/規則\s*(\d+(?:\s*[、,，]\s*\d+)*)/g, (_, list) => { list.split(/[、,，]/).forEach(n => nums.push(Number(n))); return ""; });
      if (!nums.length) E("script.note 要寫這週的新設定對到哪條規則（例如「規則 4、6」，看 世界規則重塑.md）");
      nums.filter(n => n < 1 || n > RULES).forEach(n => E(`script.note 的「規則 ${n}」不存在（只有 1～${RULES}）`));
      if (!Number.isInteger(w.vol) || w.vol < 1) E("要寫 vol（第幾卷，整數）");
      if (!LADDER.includes(w.ladder)) E(`要寫 ladder（${LADDER.join("、")}）`);
      if (!GROW.includes(w.grow)) E(`要寫 grow（${GROW.join("、")}）`);
    }
    // 原味（12-11）：W52 起每天一定要照放的句子至少壹樣佩佩的東西，整週至少壹句括號裡的「你」
    if (k >= FLAVOUR_FROM && w.script !== undefined) {
      flavourIssues(w.script).forEach(E);
    }
    // 試讀（12-11 翊文：「我們有流程做試讀嗎」）：W52 起的劇本要有五位讀者的分數、寫改審滿三輪、定稿後沒再改
    if (k >= READ_FROM && w.script !== undefined) scriptReadErrors(w.script, k).forEach(E);
    // 這週的現象（12-18）：多本書各講一面
    if (w.script !== undefined) phenomenonErrors(k, w.script, registryList()).forEach(E);
    // 有寫的週（包括更早、自願寫的）都算進歷史
    if (LADDER.includes(w.ladder) && Number.isInteger(w.vol)) {
      const n = LADDER.indexOf(w.ladder), last = deepest[w.vol];
      if (must && last !== undefined && n > last + 1) E(`ladder「${w.ladder}」比同壹卷走到過的「${LADDER[last]}」深了不只壹階（不跳）`);
      deepest[w.vol] = Math.max(n, last === undefined ? n : last);
    }
    down = w.grow === "往下挖" ? down + 1 : 0;
    if (must && down > MAX_DOWN) E(`已經連續 ${down} 週往下挖（最多 ${MAX_DOWN} 週，這週改往外長）`);
  }
  return errors;
}

function checkAll(root = ROOT) {
  const read = f => { const p = path.join(root, f); return fs.existsSync(p) && fs.statSync(p).isFile() ? fs.readFileSync(p, "utf8") : null; };
  const md = fs.readFileSync(path.join(root, path.relative(ROOT, DOC)), "utf8");
  const L = JSON.parse(fs.readFileSync(path.join(root, path.relative(ROOT, LEDGER)), "utf8"));
  return { errors: checkFacts(md, read).concat(checkLedger(L), require("../story/event_check.cjs").checkAll(root)), facts: (parseFacts(md) || []).length };
}

module.exports = { FROM, SEEN, LADDER, GROW, MAX_DOWN, RULES, RETIRED, squash, parseFacts, checkFacts, flavourIssues, checkLedger, checkAll };
if (require.main === module) {
  const { errors, facts } = checkAll();
  errors.forEach(x => console.log("✗ " + x));
  console.log(errors.length ? `世界擴展準則：${errors.length} 處沒過` : `世界擴展準則：都過了（定案事實 ${facts} 條）`);
  process.exit(errors.length ? 1 : 0);
}
