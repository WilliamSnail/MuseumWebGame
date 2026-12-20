// 流程說明跟著工具改（12-11 翊文：「如果沒有也要有流程讓以後的改動也能讓舊流程更新好」）
//   node tools/check/flow_docs.cjs                 說明 ↔ 工具對得上（npm test 跑）
//   node tools/check/flow_docs.cjs --base <分支>   再加：這個 PR 改了流程工具，就要一起改流程說明（CI 的 PR 用）
//
// 流程說明＝排程和劇情 session 照著做的那幾份（DOCS）。流程工具＝tools/content/day/、tools/content/story/ 底下的程式。
// 查五件事：
//   1 說明 → 工具：說明裡寫的 `npm run xxx`、tools/…/*.cjs 都真的存在（改名、刪掉的工具，說明不能還留著）
//   2 工具 → 說明：day:check 跑的每一項檢查、每個 day:／story: 指令，至少有一份說明提到（加了新檢查，排程要讀得到）
//   3 PR：改了流程工具卻沒改任何一份說明 → 擋；真的不用改，在這次新增的日誌寫「流程說明不用改：原因」
//   4 不重複（12-18 翊文要的）：同一條規矩只寫在一份說明，其他份用連結。DUP_DOCS 裡兩份有連續 DUP_LEN 個中文字一樣就擋
//     （只比中文字；「壹」當「一」；程式碼和 8 字以上的引號引文不比，引用翊文的話可以兩份都有）
//   5 不愈寫愈長（12-20 翊文：「以後也要注意各項指令有沒有夠精簡準確」）：每份有字數上限 MAX_LEN。要加規矩，先改寫或刪掉舊的；刪短了就把上限跟著調低，不要調高
"use strict";
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..");
const DOCS = ["content/schedule/README.md", "content/schedule/steps.md", "content/schedule/rules.md", "docs/規劃/劇情/README.md"];
const DUP_DOCS = [...DOCS, "docs/規劃/劇情/克蘇魯範本.md"], DUP_LEN = 20;
// 每份的字數上限（12-20 當時的長度往上取整）。只准調低
const MAX_LEN = { "content/schedule/README.md": 6600, "content/schedule/steps.md": 16100, "content/schedule/rules.md": 28500, "docs/規劃/劇情/README.md": 13500, "docs/規劃/劇情/克蘇魯範本.md": 2700 };
// 真的要兩份都寫的片段（寫原因）；片段寫只剩中文字的樣子
const DUP_OK = {};
const TOOL_DIR = /^tools\/content\/(day|story)\/[^/]+\.cjs$/;
const SKIP_PHRASE = "流程說明不用改";
// 不用寫進說明的指令（寫原因）
const QUIET = {
  "day:check:strict": "就是 day:check -- --strict 的別名，說明寫的是那個",
};

const read = f => { try { return fs.readFileSync(path.join(ROOT, f), "utf8"); } catch (e) { return ""; } };

// docs：{ 檔名: 內容 }；scripts：package.json 的 scripts；exists(檔)；dayCheckSrc：day_check.cjs 的原始碼
function flowIssues({ docs, scripts, exists, dayCheckSrc }) {
  const errors = [], all = Object.values(docs).join("\n");
  // 1 說明 → 工具
  for (const [f, s] of Object.entries(docs)) {
    for (const m of s.matchAll(/npm run (?:-s )?([a-z][\w:-]*)/g)) if (!scripts[m[1]] && !["test", "build"].includes(m[1])) errors.push(`${f}：寫了 \`npm run ${m[1]}\`，package.json 沒有這個指令（改名或刪掉了，說明要跟著改）`);
    for (const m of s.matchAll(/tools\/[\w/.-]+\.cjs/g)) if (!exists(m[0])) errors.push(`${f}：寫了 ${m[0]}，這支檔不存在（改名或刪掉了，說明要跟著改）`);
  }
  // 2 工具 → 說明
  const mentioned = (file, name = "") => { const base = path.basename(file, ".cjs"), label = name.split(/[（：(]/)[0].trim(); return all.includes(base) || (label.length >= 2 && all.includes(label)) || Object.entries(scripts).some(([k, v]) => String(v).includes(file) && all.includes(k)); };
  for (const m of String(dayCheckSrc || "").matchAll(/run\("([^"]+)", \["((?:tools|test)\/[^"]+\.cjs)"/g)) {
    if (!mentioned(m[2], m[1])) errors.push(`day:check 會跑「${m[1]}」（${m[2]}），可是流程說明都沒提到：在 content/schedule/steps.md 第三節加一句它查什麼、沒過怎麼辦`);
  }
  for (const k of Object.keys(scripts)) if (/^(day|story):/.test(k) && !QUIET[k] && !all.includes(k)) errors.push(`指令 ${k} 流程說明都沒提到：寫進 steps.md 或 docs/規劃/劇情/README.md（什麼時候用），或加進 tools/check/flow_docs.cjs 的 QUIET 並寫原因`);
  return errors;
}

// 4 同一段字寫在兩份說明：回傳「檔:行 + 檔:行」和那段字
const dupText = line => line.replace(/`[^`]*`/g, "").replace(/「[^」]{8,}」/g, "").split("壹").join("一").replace(/[^\u4e00-\u9fff]/g, "");
function dupIssues(docs, len = DUP_LEN, ok = DUP_OK) {
  const where = new Map(), found = new Map();
  for (const [f, s] of Object.entries(docs)) String(s).split("\n").forEach((line, i) => {
    const t = dupText(line);
    for (let k = 0; k + len <= t.length; k++) {
      const g = t.slice(k, k + len);
      if (!where.has(g)) where.set(g, new Map());
      if (!where.get(g).has(f)) where.get(g).set(f, i + 1);
    }
  });
  for (const [g, m] of where) {
    if (m.size < 2 || Object.keys(ok).some(x => x.includes(g))) continue;
    const at = [...m].map(([f, l]) => `${f}:${l}`).join(" + ");
    if (!found.has(at)) found.set(at, g);
  }
  return [...found].map(([at, g]) => `${at}：同一段字寫了兩份（「${g}…」）。規矩只留一份，另一份改成連結；真的要兩份都有，加進 tools/check/flow_docs.cjs 的 DUP_OK 並寫原因`);
}

// 5 超過字數上限（換行的寫法不算）
const docLen = s => [...String(s).split("\r").join("")].length;
function lenIssues(docs, max = MAX_LEN) {
  return Object.entries(docs).filter(([f, s]) => max[f] && docLen(s) > max[f]).map(([f, s]) => `${f}：${docLen(s)} 字，上限 ${max[f]}。加規矩前先改寫或刪掉舊的，過時的、講原因講太長的先刪；不要調高上限（tools/check/flow_docs.cjs 的 MAX_LEN）`);
}

// changed：這個 PR 改到的檔；newLogs：這個 PR 新增的日誌內容
function prIssues({ changed, newLogs }) {
  const tools = changed.filter(f => TOOL_DIR.test(f));
  if (!tools.length || changed.some(f => DOCS.includes(f))) return [];
  if (newLogs.some(s => s.includes(SKIP_PHRASE))) return [];
  return [`這個 PR 改了流程工具（${tools.join("、")}），可是流程說明（${DOCS.join("、")}）一份都沒改。排程和劇情 session 只照說明做：改了做法就要改說明。真的不用改，在這次的日誌寫「${SKIP_PHRASE}：原因」`];
}

function main(argv) {
  const scripts = JSON.parse(read("package.json")).scripts || {};
  const docs = Object.fromEntries(DOCS.map(f => [f, read(f)]));
  const errors = flowIssues({ docs, scripts, exists: f => fs.existsSync(path.join(ROOT, f)), dayCheckSrc: read("tools/content/day/day_check.cjs") });
  const all = Object.fromEntries(DUP_DOCS.map(f => [f, read(f)]));
  errors.push(...dupIssues(all), ...lenIssues(all));
  const bi = argv.indexOf("--base");
  if (bi >= 0) {
    const { execFileSync } = require("../dev/child.cjs");
    const changed = String(execFileSync("git", ["-c", "core.quotepath=false", "diff", "--name-only", "--diff-filter=ACMRD", `${argv[bi + 1]}...HEAD`], { cwd: ROOT, encoding: "utf8" })).split("\n").filter(Boolean);
    const added = String(execFileSync("git", ["-c", "core.quotepath=false", "diff", "--name-only", "--diff-filter=A", `${argv[bi + 1]}...HEAD`], { cwd: ROOT, encoding: "utf8" })).split("\n").filter(f => /^docs\/維護日誌\/.+\.md$/.test(f));
    errors.push(...prIssues({ changed, newLogs: added.map(read) }));
  }
  if (errors.length) { errors.forEach(e => console.log("✗ " + e)); console.log(`流程說明：${errors.length} 個問題`); return 1; }
  console.log("流程說明：跟工具對得上");
  return 0;
}
module.exports = { flowIssues, prIssues, dupIssues, lenIssues, MAX_LEN, DOCS, DUP_DOCS, SKIP_PHRASE };
if (require.main === module) process.exit(main(process.argv.slice(2)));
