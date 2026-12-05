// 退役的設定用語不要再當現行設定用（決定 0168，翊文 11-29：「今天的經驗再徹底思考壹次並檢查」）
//   1. 帳本 extend.weeks 2026-W49 以後的週：不准出現退役用語（字串裡寫了「0168」的是在說明改了什麼，不算）。
//   2. docs/規劃/ 還在用的規劃（舊的/、舊內容原文索引/、世界規則重塑.md 除外）：出現退役用語的檔，開頭 12 行要有「決定 0168」的提醒。
//   3. docs/規劃/劇情/ 的規劃（README、世界規則重塑除外）：不管有沒有用到，開頭 12 行都要有「決定 0168」的提醒。
//   4. content/schedule/README.md、content/README.md、AGENTS.md：寫到退役用語的那壹行要同時寫「0168」。
// 用法：node tools/content/day/term_check.cjs
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..", "..");
const RETIRED = [
  { re: /差[壹一]隻/, name: "差壹隻", now: "主線講「多壹個」" },
  { re: /借人補帳|靠借人|館與館.{0,4}補帳/, name: "館與館借人補帳", now: "外館是「博物館底下那壹座、比它早到壹點點」" },
];
const FROM_WEEK = "2026-W49";
// 這幾週還沒對齊，寫原因；對齊了就刪
const WEEK_ALLOW = {
  "2026-W52": "卷二週，舊的延伸世界內容還留在 conclusion、dread（延伸劇情世界 session 對齊卷二時清掉，11-29）",
  "2026-W53": "同上",
};
const DOC_SKIP = [/^docs\/規劃\/舊的\//, /^docs\/規劃\/劇情\/舊內容原文索引\//, /^docs\/規劃\/劇情\/世界規則重塑\.md$/];
const STORY_SKIP = [/README\.md$/, /世界規則重塑\.md$/, /舊內容原文索引\//, /理智/]; // 理智的兩份是機制，不是世界設定
const LINE_FILES = ["content/schedule/README.md", "content/README.md", "AGENTS.md"];
const hit = s => RETIRED.filter(t => t.re.test(s));
const hasHeader = text => text.split("\n").slice(0, 12).join("\n").includes("決定 0168");

function weekProblems(ledger) {
  const out = [], weeks = (ledger.extend && ledger.extend.weeks) || {};
  for (const k of Object.keys(weeks).filter(k => k >= FROM_WEEK && !WEEK_ALLOW[k]).sort()) {
    const walk = (o, p) => {
      if (typeof o === "string") { if (o.includes("0168") || o.includes("世界規則重塑")) return; /* 在說明改了什麼 */ hit(o).forEach(t => out.push(`帳本 extend.weeks.${k}${p}：用了「${t.name}」（${t.now}，決定 0168）`)); }
      else if (o && typeof o === "object") for (const x of Object.keys(o)) walk(o[x], p + "." + x);
    };
    walk(weeks[k], "");
  }
  return out;
}
function docProblems(files) { // files：{ 路徑: 文字 }
  const out = [];
  for (const [f, text] of Object.entries(files)) {
    if (/^docs\/規劃\//.test(f) && !DOC_SKIP.some(r => r.test(f))) {
      const used = hit(text);
      if (/^docs\/規劃\/劇情\//.test(f) && !STORY_SKIP.some(r => r.test(f)) && !hasHeader(text)) out.push(`${f}：劇情規劃開頭要提醒「以世界規則重塑為準（決定 0168）」`);
      else if (used.length && !hasHeader(text)) out.push(`${f}：用了「${used.map(t => t.name).join("、")}」，開頭 12 行要提醒以世界規則重塑為準（決定 0168）`);
    }
    if (LINE_FILES.includes(f)) text.split("\n").forEach((line, i) => { if (hit(line).length && !line.includes("0168")) out.push(`${f}:${i + 1}：用了「${hit(line).map(t => t.name).join("、")}」，這行要註明決定 0168`); });
  }
  return out;
}
function listDocs() {
  const out = {}, walk = d => { for (const n of fs.readdirSync(path.join(ROOT, d))) { const p = d + "/" + n; if (fs.statSync(path.join(ROOT, p)).isDirectory()) walk(p); else if (p.endsWith(".md")) out[p] = fs.readFileSync(path.join(ROOT, p), "utf8"); } };
  walk("docs/規劃");
  LINE_FILES.forEach(f => { out[f] = fs.readFileSync(path.join(ROOT, f), "utf8"); });
  return out;
}
function checkAll() {
  const ledger = JSON.parse(fs.readFileSync(path.join(ROOT, "content", "story", "帳本.json"), "utf8"));
  return [...weekProblems(ledger), ...docProblems(listDocs())];
}
module.exports = { RETIRED, FROM_WEEK, WEEK_ALLOW, hasHeader, weekProblems, docProblems, checkAll };
if (require.main === module) {
  const errs = checkAll();
  errs.forEach(x => console.log("✗ " + x));
  console.log(errs.length ? `退役用語：${errs.length} 處沒過` : "退役用語：都對");
  process.exit(errs.length ? 1 : 0);
}
