// 寫維護日誌和決定，一個指令走完（翊文 11-09：「有各種需要腳本加速，讓AI不用太多一步步做的地方都可以寫來重複利用」）
// 時間、版本、決定的下一個號碼、日誌索引都自動處理。內容放 JSON 檔（省得在指令列跳脫引號）：
//
//   npm run doc:new -- spec.json
//   {
//     "topic": "活動開跑通知", "type": "新功能",            類型：新功能／修正／平衡／內容／文件／伺服器
//     "scope": ["tools/content/discord/announce.cjs"], "test": "npm run quick 通過；整套交給 GitHub",   一定要寫，照實寫跑了什麼、沒跑什麼（沒寫就停）
//     "why": ["為什麼要改"],                              自己寫的原因，不加引號。別的 session 派工的話也寫這裡，用自己的話講
//     "said": ["原話"],                                   可以不寫。會加引號：只放翊文或 Yuga 的原話，一字不改
//       （12-24 以前 why 會自動加引號，十幾篇把自己寫的、別的 session 說的放進引號，看起來像翊文說的。舊的 reason 併進 why 了，還寫會擋）
//     "changed": ["改了什麼"], "checked": ["怎麼確認的"],
//     "todo": ["還沒做的（可以不寫）"], "next": ["給下一個人（可以不寫）"], "related": ["docs/決定/0041-限時活動.md"],
//     "ai": "Claude Opus 5.6（Claude Code）",                登記過就可以不寫（npm run team -- --me 名字 --ai 模型）；都沒有會擋，不猜
//     "fun": "審查 6 分，改了…" 或 "不適用：只改工具",      新功能、平衡改到 shared／web 要寫（log_check 擋，docs/操作/好不好玩審查.md）
//     "pit": "docs/規則/介面開發問題筆記.md 第三節" 或 "沒有新的，原因",   修正、伺服器、改了樣式要寫（log_proof 擋）。先把坑寫進那份筆記；哪種寫哪份看 docs/規則/踩過的坑.md 開頭
//     "docs": ["docs/規則/架構.md"] 或 "不用改：查了 架構.md、檔案表.md，只換了內部寫法",   改了程式要寫（log_proof 擋）：這次改到哪幾份說明，沒改要寫查了哪幾份、原因
//     "decision": { "title": "活動開跑通知", "who": "翊文", "why": ["為什麼"], "said": ["原話"], "body": "## 決定\n\n1. …", "outdated": ["橫拿"], "replaces": "0043" }   可以不寫
//       outdated：這個決定以後，哪些說法不能再出現在文件裡（正規式也行；沒有就寫 []）。會記進 tools/check/old_words.json，操作、規則文件還寫著就擋。
//       replaces：整篇取代哪一篇（可以不寫）。會把舊的那篇標成被取代，列出誰還在引用舊的
//       partly：只取代舊的一部分，例如 ["0200 倍率、成功率"]（可以不寫）。會在舊的那篇的狀態補上哪一部分被這篇取代；內文寫了「取代 NNNN」舊的卻沒標，npm test 會擋
//   }
const fs = require("fs"), path = require("path");
const { spawnSync } = require("../dev/child.cjs");

const ROOT = path.join(__dirname, "..", "..");
const TYPES = ["新功能", "修正", "平衡", "內容", "文件", "伺服器"];
// 欄位寫成字串或陣列都收（11-29：scope 寫成字串、why 寫成字串，doc:new 當場壞掉兩次）
const arr = a => (Array.isArray(a) ? a : a == null || a === "" ? [] : [a]);
const list = (a, none) => (arr(a).length ? arr(a).map(x => `- ${x}`).join("\n") : `- ${none}`);
const quote = a => arr(a).map(x => `> 「${x}」`).join("\n>\n");
// 為什麼要改：why 是自己寫的，照樣放；said 是翊文或 Yuga 的原話，才加引號
const WHERE = "原因寫 why（不加引號）；翊文或 Yuga 的原話才放 said（會加引號，一字不改）";
function reasons(o, lead = "") {
  if (o.reason != null) throw new Error("reason 這格沒有了：" + WHERE);
  return [arr(o.why).join("\n\n"), arr(o.said).length ? lead + quote(o.said) : ""].filter(Boolean).join("\n\n");
}
// 要不要提醒：舊的習慣是把原話放 why，現在不會加引號了
function whyHint(o) {
  if (!arr(o.why).length) return "";
  if (arr(o.why).some(x => /^\s*「[^]*」\s*$/.test(x))) return "why 裡整句都用「」包起來：是翊文或 Yuga 的原話就搬到 said，不是就拿掉「」";
  return arr(o.said).length ? "" : "why 照你寫的放，沒有加引號。有翊文或 Yuga 的原話，放 said";
}
function normSpec(s) { return Object.assign({}, s, { scope: arr(s.scope), related: arr(s.related), test: Array.isArray(s.test) ? s.test.join("；") : s.test }); }

// 決定的下一個號碼
function nextDecision(names) {
  const max = names.map(n => (/^(\d{4})-/.exec(n) || [])[1]).filter(Boolean).map(Number).reduce((a, b) => Math.max(a, b), 0);
  return String(max + 1).padStart(4, "0");
}
const safeName = s => String(s).replace(/[\\/:*?"<>|\s]+/g, "");
const docLine = d => { const a = arr(d).map(x => String(x).replace(/^文件改了[：:]\s*/, "")); return !a.length ? [] : /^不用改/.test(a[0]) ? ["文件不用改：" + a.join("、").replace(/^不用改[：:]?\s*/, "")] : ["文件改了：" + a.join("、")]; };
function logText(s, now, version) {
  if (!TYPES.includes(s.type)) throw new Error(`類型要是 ${TYPES.join("、")}`);
  if (!s.topic) throw new Error("要有 topic");
  if (!String(s.test || "").trim()) throw new Error('要有 test：照實寫跑了什麼，例如 "npm run quick 通過；整套交給 GitHub"（不再自動填「npm test 全過」，12-26）');
  if (["修正", "伺服器"].includes(s.type) && !s.pit) throw new Error('要有 pit：這次踩到的坑寫進哪份筆記，例如 "docs/規則/介面開發問題筆記.md 第三節"；沒有新的就寫 "沒有新的，原因"。哪種坑寫哪份看 docs/規則/踩過的坑.md 開頭');
  return `---
日期: ${now}
作者: ${s.author || "翊文"}
AI: ${s.ai || "（沒寫）"}
${s.session ? `session: ${s.session}\n` : ""}類型: ${s.type}
範圍: [${(s.scope || []).join(", ")}]
PR: 無
版本: ${version}
測試: ${s.test}
狀態: 待合併
相關: [${(s.related || []).join(", ")}]
---

## 為什麼要改

${reasons(s)}

## 改了什麼

${list([...arr(s.changed), ...docLine(s.docs)], "（見範圍）")}

## 怎麼確認的

${list(s.checked, s.test)}${s.fun ? `\n- 好不好玩：${s.fun}` : ""}

## 還沒做、要注意

${list(s.todo, "無。")}

## 給下一個人

${list([...arr(s.next), ...(s.pit ? [`坑寫在：${s.pit}`] : [])], "無。")}
`;
}
function decisionText(d, num, now) {
  if (!d.title || !d.body) throw new Error("decision 要有 title、body");
  if (!Array.isArray(d.outdated)) throw new Error('decision 要有 outdated：這個決定以後，文件裡哪些說法不能再出現，例如 ["橫拿"]；真的沒有就寫 []');
  return `# ${num} ${d.title}

- 日期：${now}
- 誰決定：${d.who || "翊文"}
- 狀態：有效

## 背景

${reasons(d, `${d.who || "翊文"}：\n\n`)}

${String(d.body).trim()}
`;
}
// 有新的決定：舊說法記進 old_words.json、舊的那篇標成被取代，列出哪些文件還沒改（12-23：八成的過期是「決定改了，舊文件沒人回頭改」）
function outdate(d, num, dir) {
  const { oldWords, checkWords, GUIDE } = require("../check/retired.cjs"), md = spawnSync("git", ["ls-files", "-z", "*.md"], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 }).stdout.split("\0").filter(f => GUIDE.test(f) && fs.existsSync(path.join(ROOT, f)));
  const docs = Object.fromEntries(md.map(f => [f, fs.readFileSync(path.join(ROOT, f), "utf8")])), add = d.outdated.map(word => ({ word, decision: num, why: d.title })), left = checkWords(docs, add);
  if (add.length) fs.writeFileSync(path.join(ROOT, "tools", "check", "old_words.json"), JSON.stringify(oldWords().concat(add), null, 2) + "\n");
  if (d.replaces) { const old = fs.readdirSync(dir).find(f => f.startsWith(d.replaces + "-")); if (!old) throw new Error(`沒有決定 ${d.replaces}`); const p = path.join(dir, old); fs.writeFileSync(p, fs.readFileSync(p, "utf8").replace(/^(-\s*狀態：).*$/m, (m, a) => `${a}被第 ${num} 篇取代`)); console.log(`決定 ${d.replaces} 標成被取代了。誰還在引用它：npm run links -- ${d.replaces}`); }
  for (const x of arr(d.partly)) {
    const m = /^(\d{4})\s*(.*)$/.exec(x), old = m && fs.readdirSync(dir).find(f => f.startsWith(m[1] + "-")); if (!old) throw new Error(`partly 要寫「編號 哪一部分」，例如 "0200 倍率、成功率"：${x}`);
    const p = path.join(dir, old); fs.writeFileSync(p, partlyText(fs.readFileSync(p, "utf8"), num, m[2])); console.log(`決定 ${m[1]} 的狀態補了「${m[2] || "一部分"}被第 ${num} 篇取代」。誰還在引用它：npm run links -- ${m[1]}`);
  }
  if (left.length) { console.log(`這些文件還寫著舊的說法，現在就改（不改上不了線）：`); left.forEach(x => console.log("  " + x)); }
}
const partlyText = (text, num, part) => text.replace(/^(-\s*狀態：)(.*)$/m, (m, a, was) => `${a}${part || "一部分"}被第 ${num} 篇取代；其他照舊（${was}）`);
const versionNow = () => JSON.parse(fs.readFileSync(path.join(ROOT, "version.json"), "utf8")).version;
function main() {
  const file = process.argv[2];
  if (!file) throw new Error("用法：npm run doc:new -- spec.json");
  const s = normSpec(JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""))), now = spawnSync(process.execPath, ["tools/dev/now.cjs"], { cwd: ROOT, encoding: "utf8" }).stdout.trim();
  const [y, mo, d] = now.slice(0, 10).split("-");
  { const m = require("../dev/sign.cjs").me(); if (!s.author) s.author = m.who; if (!s.session) s.session = m.session; if (!s.ai) s.ai = m.ai; if (!s.ai) throw new Error("ai 要寫你是哪個模型，例如「Claude Opus 5.6（Claude Code）」；或先登記：npm run team -- --me 名字 --ai 模型"); } // 誰的電腦就寫誰（12-22：Yuga 加進來以後，不能都寫翊文）
  if (s.decision && !s.decision.who) s.decision.who = s.author;
  for (const [w, o] of [["日誌", s], ["決定", s.decision]]) if (o) { reasons(o); const h = whyHint(o); if (h) console.log(`${w}的 ${h}`); } // 寫任何檔以前先看，舊的寫法在這裡就停
  if (s.decision) {
    const dir = path.join(ROOT, "docs", "決定"), num = nextDecision(fs.readdirSync(dir)), f = path.join(dir, `${num}-${safeName(s.decision.title)}.md`);
    fs.writeFileSync(f, require("../dev/doc_yi_fix.cjs").fixText(decisionText(s.decision, num, now)));
    outdate(s.decision, num, dir);
    require("./decision_index.cjs").write(); // 決定的索引跟著更新（11-29）
    s.related = [...(s.related || []), `docs/決定/${path.basename(f)}`];
    console.log(path.relative(ROOT, f));
  }
  const log = path.join(ROOT, "docs", "維護日誌", y, `${mo}-${d}_${s.author || "翊文"}_${safeName(s.topic)}.md`);
  if (fs.existsSync(log)) throw new Error(`已經有了：${log}`);
  fs.mkdirSync(path.dirname(log), { recursive: true }); // 每年第一篇：今年的資料夾還沒有（2027-01-01）
  fs.writeFileSync(log, require("../dev/doc_yi_fix.cjs").fixText(logText(s, now, versionNow()))); // 日誌用一般的「一」（11-29，code_rules 第 11 條）
  console.log(path.relative(ROOT, log));
  { const M = require("../dev/road_match.cjs"), l = M.alike(s.topic, M.readRoad(ROOT)).slice(0, 4); if (l.length) console.log("路線圖這幾行很像這篇做的事，做完就刪、做了一部分就改寫成剩下的（一樣的沒動，合併前會擋）：\n" + l.map(r => "  " + r.line.trim().slice(0, 80)).join("\n")); }
  console.log(spawnSync(process.execPath, ["tools/check/log_index.cjs"], { cwd: ROOT, encoding: "utf8" }).stdout.trim());
}
if (require.main === module) { try { main(); } catch (e) { console.error(e.message); process.exit(1); } }
module.exports = { nextDecision, safeName, logText, decisionText, partlyText, normSpec, whyHint };
