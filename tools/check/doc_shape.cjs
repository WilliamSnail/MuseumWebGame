// 兩份狀態頁的寫法（11-27，翊文同意參考 hub 寫法；npm test 會擋）：
//   docs/現況.md：要有「## 現況」，底下的條列 3～6 行（一頁看完，不寫成流水帳；照日期的紀錄寫進維護日誌）。
//   docs/未來更新.md：「## 」段落裡最外層的每一項（行首「- 」）都要用狀態開頭：⬜ 還沒開始、🔶 做到一半、⏳ 等人或等時間、✅ 做完（做完應該刪掉）。
//     寫「還差」「剩下面幾件」的，底下要真的有那幾項（12-25）。
//     等著的要寫哪天看或等什麼、一行不能太長：tools/dev/road_due.cjs（12-24）。
//     〈現況〉每行 300 字元以內（12-28：一直往同一行後面接，六行長成一大片）。
//   已上線的規劃（狀態：已上線）：不能還留著「還沒寫、還沒部署、還要做」這種句子（12-28：46 個過期的地方，最多的就是這種，只改了開頭的狀態）。
//     真的還沒做的搬進路線圖；要留著當紀錄，寫「當時」。
//   規則、操作、工具這些照著做的文件：同一份裡不能有幾乎一樣的兩行、編號不能重複（12-28：坑記了兩次，只改到一邊）。
//   AGENTS.md：六千字元以內（12-18 翊文定一萬，12-23 精簡後改小；細節放 docs/，這份只留規矩和指路）。
// 怎麼查出來的：docs/規則/踩過的坑.md〈文件為什麼沒跟著改〉。
// 用法：node tools/check/doc_shape.cjs（有問題 exit 1）
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..");
const MARKS = ["⬜", "🔶", "⏳", "✅"], AGENTS_MAX = 6000, LINE_MAX = 300;

// 回傳問題清單（字串）
function checkStatus(text) {
  const L = text.split("\n"), i = L.findIndex(l => l.trim() === "## 現況");
  if (i < 0) return ["docs/現況.md：要有「## 現況」那一段（3～6 行）"];
  let n = 0; const long = [];
  for (let k = i + 1; k < L.length && !/^## /.test(L[k]); k++) if (/^- /.test(L[k])) { n++; if ([...L[k]].length > LINE_MAX) long.push(`docs/現況.md:${k + 1}：這行 ${[...L[k]].length} 字元，要在 ${LINE_MAX} 以內（換掉舊的，不要一直往後接；細節寫進日誌）`); }
  return n >= 3 && n <= 6 ? long : [`docs/現況.md：〈現況〉有 ${n} 行，要 3～6 行（多的寫進維護日誌或 docs/未來更新.md）`];
}
function checkTodo(text, file = "docs/未來更新.md") {
  const out = [];
  let inSec = false;
  text.split("\n").forEach((l, k) => {
    if (/^## /.test(l)) { inSec = !/^## 現況/.test(l); return; }
    if (!inSec || !/^- /.test(l)) return;
    if (!MARKS.some(m => l.startsWith("- " + m))) out.push(`${file}:${k + 1}：開頭要寫狀態（${MARKS.join(" ")}）：${l.slice(0, 40)}`);
  });
  return out.concat(parentIssues(text, file), require("../dev/road_due.cjs").issues(text, file));
}
// 上面那行寫「還差」「剩下面幾件」，底下的小項卻刪光了、或件數對不上（12-25：小項做完一行一行刪，上面那行沒人收，掛了兩行）
const CN = "零一二三四五六七八九十", REST = /(?:還差|剩下面(?:這些)?|剩下面?([一兩二三四五六七八九十])件)$/;
function parentIssues(text, file = "docs/未來更新.md") {
  const L = text.split("\n"), deep = l => /^\s*/.exec(l)[0].length, out = [];
  L.forEach((l, k) => {
    if (!/^\s*- (⬜|🔶|⏳)/u.test(l)) return;
    const m = REST.exec(l.split("｜")[0].trim()); if (!m) return;
    let n = 0, d = null; for (let j = k + 1; j < L.length && /^\s*- /.test(L[j]) && deep(L[j]) > deep(l); j++) { if (d === null) d = deep(L[j]); if (deep(L[j]) === d) n++; }
    const want = m[1] ? (m[1] === "兩" ? 2 : CN.indexOf(m[1])) : 0, at = `${file}:${k + 1}`, what = l.trim().slice(0, 40);
    if (!n) out.push(`${at}：寫「${m[0]}」，底下已經沒有小項了。都做完就整行刪掉：${what}`);
    else if (want && want !== n) out.push(`${at}：寫「${m[0]}」，底下有 ${n} 項：${what}`);
  });
  return out;
}
function checkAgents(text, max = AGENTS_MAX) {
  const n = [...text].length;
  return n <= max ? [] : [`AGENTS.md：${n} 字元，要在 ${max} 以內（細節搬進 docs/，這裡留一句指過去）`];
}
// 已上線的規劃還留著「還沒做」的句子。files：{ 檔: 內容 }
const LEFT = /還沒(?:部署|寫|做(?!出)|接(?!起)|上線|動工|量過)|仍未做|還要做|動工前要/, THEN = /當時|後來|已經|未來更新|docs\/進度\/|以前|原本|~~/;
const IN_PLAN = f => /^docs\/規劃\/(?!舊的\/|劇情\/).+\.md$/.test(f) && !/\/建議\/|README\.md$/.test(f);
// 每一行（跳過程式碼區塊）
function eachLine(text, fn) { let code = false; text.split(/\r?\n/).forEach((l, i) => { if (/^\s*```/.test(l)) code = !code; else if (!code) fn(l, i + 1); }); }
function checkLaunched(files) {
  const out = [];
  for (const [f, text] of Object.entries(files)) {
    if (!IN_PLAN(f) || !/^>?\s*\**狀態：已上線/m.test(text.split("\n").slice(0, 15).join("\n"))) continue;
    eachLine(text, (l, n) => { if (n > 15 && LEFT.test(l) && !THEN.test(l)) out.push(`${f}:${n}：狀態是已上線，這句還寫沒做。做好了就改掉；真的沒做就搬進 docs/未來更新.md（自己那組有進度檔就搬進那一份）；留著當紀錄的寫「當時」：${l.trim().slice(0, 50)}`); });
  }
  return out;
}
// 同一份裡幾乎一樣的兩行、重複的編號（規劃照日期記，同一句會出現兩次，不查）
const USED = f => /\.md$/.test(f) && !/^docs\/(維護日誌|決定|規劃)\/|^docs\/規則\/檔案表\.md$|^docs\/素材\/README\.md$|^content\/(story|weeks|notices)\//.test(f);
function checkTwice(files) {
  const out = [];
  for (const [f, text] of Object.entries(files)) {
    if (!USED(f)) continue;
    const seen = new Map(); let last = 0;
    eachLine(text, (l, n) => {
      const t = l.trim(), key = t.replace(/^[-*\d.| ]+/, "").slice(0, 60), num = /^(\d+)\. /.exec(l);
      if (t.length > 40 && key.length > 20) { if (seen.has(key)) out.push(`${f}:${n}：跟第 ${seen.get(key)} 行開頭一樣，留一份：${key.slice(0, 40)}`); else seen.set(key, n); }
      if (num) { if (+num[1] === last && last > 1) out.push(`${f}:${n}：編號 ${last} 有兩個`); last = +num[1]; } else if (/^#/.test(l)) last = 0;
    });
  }
  return out;
}
const loadDocs = () => Object.fromEntries(String(require("../dev/child.cjs").execFileSync("git", ["-c", "core.quotepath=off", "ls-files", "*.md"], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 })).split("\n").filter(f => f && (USED(f) || IN_PLAN(f)) && fs.existsSync(path.join(ROOT, f))).map(f => [f, fs.readFileSync(path.join(ROOT, f), "utf8")]));
module.exports = { checkLaunched, checkTwice, loadDocs, LINE_MAX, checkStatus, checkTodo, parentIssues, checkAgents, AGENTS_MAX };

if (require.main === module) {
  const bad = checkStatus(fs.readFileSync(path.join(ROOT, "docs", "現況.md"), "utf8")).concat((files => files.flatMap(f => checkTodo(f.text, f.file)).concat(require("../dev/road_read.cjs").dupes(files)))(require("../dev/road_read.cjs").read(ROOT)), checkAgents(fs.readFileSync(path.join(ROOT, "AGENTS.md"), "utf8")));
  const docs = loadDocs(); bad.push(...checkLaunched(docs), ...checkTwice(docs));
  if (bad.length) { bad.forEach(b => console.log("✗ " + b)); process.exit(1); }
  console.log("狀態頁的寫法：現況 3～6 行、未來更新每項有狀態、AGENTS.md 六千字元內；上線的規劃沒有留「還沒做」、沒有寫兩次的");
}
