// 改了樣式就要跑過點擊檢查（tools/check/log_proof.cjs，12-23）；筆記要從 AGENTS.md 找得到
const assert = require("assert"), fs = require("fs"), path = require("path");
const { leftIssues, proofIssues, toolIssues, pitIssues, roadIssues, PIT_DOCS, NOTE, SKIP } = require("../../tools/check/log_proof.cjs"), { SIZES, group } = require("../../tools/check/ui_reach.cjs");
// 改了程式要交代說明（第七條）
{ const { docIssues, touchedNames, pickLines } = require("../../tools/check/log_proof.cjs"), { isContentFile } = require("../../tools/release/changed_files.cjs"), { logText } = require("../../tools/content/new_doc.cjs");
  const log = l => [{ text: "## 改了什麼\n<!-- 文件改了：範例.md -->\n- " + l }], n = (changed, l, o) => docIssues(Object.assign({ changed, logs: log(l), isContent: isContentFile }, o)).length, A = ["shared/a.js"], D = "docs/規則/架構.md";
  assert.strictEqual(n(A, "小改"), 1, "沒交代要擋（註解裡的範例不算）"); assert.strictEqual(n(["content/a.json", "shared/world/map_data.js", "test/a.test.cjs", "web/src/css/a.css"], "小改"), 0, "內容、測試、樣式不管");
  assert.strictEqual(n([...A, D], "文件改了：" + D), 0); assert.strictEqual(n([...A, D], "文件改了：架構"), 0); assert.strictEqual(n(A, "文件改了：" + D), 1, "沒改到要擋"); assert.strictEqual(n([...A, D], "文件改了：" + D + "、docs/現況.md"), 1);
  assert.strictEqual(n([...A, "docs/未來更新.md"], "文件改了：未來更新.md"), 1, "路線圖不算說明"); assert.strictEqual(n(A, "文件不用改：查了 架構.md，只換了內部寫法"), 0); assert.strictEqual(n(A, "文件不用改：不用"), 1);
  assert.strictEqual(n([...A, "docs/維護日誌/範本.md"], "文件改了：docs/維護日誌/範本.md"), 0, "範本是說明，不是日誌");
  assert.strictEqual(n(A, "小改", { subjects: ['Revert "x"'] }), 0); assert.match(docIssues({ changed: A, logs: [], hints: () => ["docs/a.md:3　句子"] })[0], /docs\/a\.md:3/);
  assert.deepStrictEqual(touchedNames("export function openBox() {}\nexport const other = 1;\nmodule.exports = { shutBox, x: y };", ["+openBox(); shutBox();"]), ["openBox", "shutBox"]);
  const many = pickLines(["a.js", "b.js"], q => [1, 2, 3, 4, 5].map(i => ({ at: q + ".md:" + i, text: "句" })), ["b.js.md"]); assert.strictEqual(many.length, 4, "每個最多三句，改過的文件不列，最後一行講還有多少");
  const spec = d => logText({ topic: "t", type: "新功能", test: "快檢查", docs: d }, "2026-12-24 00:00:00", "x"); assert.ok(spec([D]).includes("- 文件改了：" + D)); assert.ok(spec("不用改：查了 a.md，沒講到").includes("- 文件不用改：查了 a.md")); }
const css = ["web/src/css/rooms/a.css"], root = path.join(__dirname, "..", ".."), read = f => fs.readFileSync(path.join(root, f), "utf8");
assert.strictEqual(proofIssues({ changed: css, newLogs: ["改了顏色"] }).length, 1, "改了樣式沒寫檢查要擋");
assert.strictEqual(proofIssues({ changed: css, newLogs: [] }).length, 1, "沒有日誌也要擋");
assert.strictEqual(proofIssues({ changed: css, newLogs: ["ui:reach 量了銀行，都點得到"] }).length, 0);
assert.strictEqual(proofIssues({ changed: css, newLogs: ["量畫面：交給 ui-check"] }).length, 0, "結果在 PR 留言，不用補推日誌");
assert.strictEqual(proofIssues({ changed: css, newLogs: [SKIP + "：只改顏色"] }).length, 0);
assert.strictEqual(proofIssues({ changed: ["shared/core/config.js", "docs/a.md"], newLogs: [] }).length, 0, "沒改樣式不管");
assert.match(toolIssues({ added: ["tools/dev/x.cjs"], newLogs: ["加了 x"], alike: () => ["tools/dev/heavy.cjs"] })[0], /最像的是 tools\/dev\/heavy\.cjs/, "加了新工具沒寫找過什麼要擋，還要指出最像的");
assert.strictEqual(toolIssues({ added: ["tools/dev/x.cjs"], newLogs: ["找過工具：排隊，只有 heavy.cjs，不能……"] }).length, 0);
assert.strictEqual(toolIssues({ added: ["test/a.test.cjs", "docs/a.md", "tools/README.md"], newLogs: [] }).length, 0, "測試和文件不算");
// 修了東西要寫坑記在哪，而且那份真的有改到
{ const N = PIT_DOCS[0], log = (type, line) => [{ file: "docs/維護日誌/2026/12-23_翊文_x.md", text: `---\n類型: ${type}\n---\n## 給下一個人\n\n<!-- 坑寫在：範例 -->\n- ${line}` }], n = (changed, logs) => pitIssues({ changed, logs }).length;
  assert.strictEqual(n([], log("修正", "小心")), 1, "修正沒寫坑在哪要擋（註解裡的範例不算）"); assert.strictEqual(n([], log("伺服器", "小心")), 1);
  assert.strictEqual(n([N], log("修正", "坑寫在：" + N + " 第三節")), 0); assert.strictEqual(n([N], log("修正", "坑寫在：介面開發問題筆記 第三節")), 0, "只寫檔名也收");
  assert.strictEqual(n([], log("修正", "坑寫在：" + N)), 1, "嘴巴說寫了、其實沒改到，要擋"); assert.strictEqual(n(["test/web/a.test.cjs"], log("修正", "坑寫在：test/web/a.test.cjs")), 0, "寫成測試也算");
  assert.strictEqual(n([], log("修正", "坑寫在：沒有新的")), 1, "沒有新的要寫原因"); assert.strictEqual(n([], log("修正", "坑寫在：沒有新的，只改了一個錯字")), 0);
  assert.strictEqual(n([], log("新功能", "小心")), 0, "新功能沒改樣式不管"); assert.strictEqual(n(css, log("新功能", "小心")), 1, "改了樣式也要寫"); assert.strictEqual(n([], log("內容", "小心")), 0, "每日內容不管");
  const head = read("docs/規則/踩過的坑.md").split("\n## ")[0]; PIT_DOCS.slice(0, 4).forEach(f => assert.ok(head.includes(f), "踩過的坑.md 開頭的表少了 " + f)); assert.ok(read("AGENTS.md").includes("坑寫在"), "AGENTS.md 要講到"); }
// 改了程式要動過路線圖（12-24）：同一個分支加了又刪也算；每日排程帶到的產生檔不算程式
{ const { isContentFile } = require("../../tools/release/changed_files.cjs"), F = "docs/未來更新.md", n = o => roadIssues({ changed: ["shared/a.js"], touched: [], logs: [], isContent: isContentFile, ...o }).length;
  assert.strictEqual(n({}), 1, "改了程式沒動過路線圖要擋"); assert.strictEqual(n({ changed: ["tools/a.cjs"] }), 1, "工具也算（以前的提醒不管工具）"); assert.strictEqual(n({ touched: [F] }), 0, "加了又刪，差異裡看不到，也算有");
  assert.strictEqual(n({ logs: [{ text: "- 路線圖不用寫：只改了一個錯字" }] }), 0); assert.strictEqual(n({ logs: [{ text: "- 路線圖不用寫：" }] }), 1, "要寫原因"); assert.strictEqual(n({ logs: [{ text: "<!-- 路線圖不用寫：範例的原因 -->" }] }), 1);
  assert.strictEqual(n({ touched: [F], branch: "claude/桌子", roadmap: "- 🔶 **桌子**（分支 `claude/桌子`）｜誰 甲" }), 1, "合併了那一行還在，要擋"); assert.strictEqual(n({ touched: [F], branch: "claude/桌子", roadmap: "- 🔶 **椅子**（分支 `claude/椅子`）｜誰 甲" }), 0);
  assert.strictEqual(n({ subjects: ['Revert "壞掉的改動"'] }), 0, "退掉壞掉的改動不擋"); assert.strictEqual(n({ subjects: ["改桌子"] }), 1);
  assert.strictEqual(n({ changed: ["content/weeks/a.json", "shared/world/map_data.js", "docs/現況.md"] }), 0, "每日排程不能被擋"); assert.strictEqual(n({ changed: ["docs/a.md"] }), 0); }
{ // 做完忘了刪：日誌跟路線圖引同一句話，那一行（和底下的小項）卻沒動
  const q = "「日報的字可以排得更好一點嗎」", row = `- ⬜ **日報重新排版**（翊文：${q}）`, base = ["## 一", row, "  - ⬜ 手機", "- ⬜ 別的事"].join("\n"), log = [{ text: `## 為什麼要改\n\n> ${q}\n\n## 改了什麼\n\n- 排好了` }], n = o => leftIssues({ base, roadmap: base, logs: log, ...o }).length;
  assert.strictEqual(n(), 1, "沒動就擋"); assert.strictEqual(n({ roadmap: "## 一\n- ⬜ 別的事" }), 0, "刪掉就過"); assert.strictEqual(n({ roadmap: base.split("  - ⬜ 手機\n").join("") }), 0, "刪了底下的小項也算有動");
  assert.strictEqual(n({ base: "## 一\n- ⬜ 別的事" }), 0, "這個 PR 才加的那行不算"); assert.strictEqual(n({ logs: [{ text: log[0].text + "\n- 路線圖不用寫：還有三步沒做完" }] }), 0, "寫了原因就過");
  assert.strictEqual(n({ logs: [{ text: `## 為什麼要改\n\n修掉\n\n## 改了什麼\n\n${q}` }] }), 0, "只看為什麼要改"); assert.strictEqual(n({ subjects: ['Revert "x"'] }), 0); }
// 第八條：設定的數字改了，還寫著舊數字的文件要交代；名字只提醒（12-25）
{ const G = require("../../tools/check/doc_gap.cjs"), { gapIssues, mine } = require("../../tools/check/log_proof.cjs"), M = require("../../tools/dev/road_match.cjs");
  const was = { shop: { cap: 600000, only: 72 }, bar: { cap: 5 } }, now = { shop: { cap: 900000, only: 90 }, bar: { cap: 5 }, add: 1 }, changed = G.numDiff(was, now), count = G.leaves(was), D = "docs/決定/0102-散客.md", P = "docs/規劃/經濟/錢.md";
  assert.deepStrictEqual(changed.map(c => c.path), ["NUM.shop.cap", "NUM.shop.only"], "新加的不算");
  const find = docs => [...G.mentions({ docs, changed, count }).keys()];
  assert.deepStrictEqual(find({ [D]: "- 狀態：有效\n`shop.cap` 一天上限", [P]: "每家店 `only` 72 個" }), [D, P], "寫到名字的、同一句有舊數字的都要找到");
  assert.deepStrictEqual(find({ [P]: "吧台的 `cap` 是 600000" }), [], "到處都有的欄位名，要連上一層也在同一句"); assert.deepStrictEqual(find({ [P]: "每家店 `only` 80 個" }), [], "不是舊數字不算");
  assert.deepStrictEqual(find({ [D]: "- 狀態：有效，`cap` 後來改過\n`shop.cap` 600,000", "docs/維護日誌/2026/a.md": "`shop.cap`", [P]: "> 狀態：已上線\n`shop.cap`" }), [], "狀態行寫過的、日誌、做完的規劃不算");
  const g = G.mentions({ docs: { [D]: "`shop.cap`" }, changed, count }); assert.strictEqual(G.gaps(g, [], "沒提").length, 1); assert.strictEqual(G.gaps(g, [D], "").length, 0, "改到就過"); assert.strictEqual(G.gaps(g, [], "文件不用改：決定 0102，講的是當時").length, 0, "日誌寫到編號就過"); assert.strictEqual(G.gaps(g, [], "賺了 01025 元").length, 1);
  assert.match(gapIssues(G.gaps(g, [], "")).bad[0], /0102/); const soft = gapIssues([[P, [{ at: P + ":3", text: "x", why: "openBox", hard: false }]]]); assert.strictEqual(soft.bad.length, 0, "名字不擋"); assert.ok(soft.tips.length);
  assert.strictEqual(mine("---\nsession: 甲\n---", "- ⬜ x｜誰 甲"), true); assert.strictEqual(mine("---\nsession: 甲\n---", "- ⬜ x｜誰 乙"), false); assert.strictEqual(mine("---\nsession: \n---", "- ⬜ x｜誰 乙"), false);
  const row = who => `- ⬜ **手機地下最上面那塊收緊**：剛進場｜誰 ${who}`, n = who => leftIssues({ base: row(who), roadmap: row(who), logs: [{ file: "docs/維護日誌/2026/12-25_翊文_手機地下上面收緊.md", text: "---\nsession: 甲\n---" }] }).length;
  assert.strictEqual(n("甲"), 1, "自己負責的那行，七成像就要收"); assert.strictEqual(n("乙"), 0); assert.ok(M.OWN < M.SURE); }
// 每個 session 開工都讀 AGENTS.md，所以筆記要寫在裡面；尺寸表和工具要壹樣
assert.ok(read("AGENTS.md").includes(path.basename(NOTE, ".md")), "AGENTS.md 要指到這份筆記");
const note = read(NOTE);
for (const [w, h] of Object.values(SIZES)) assert.ok(note.includes(`${w}×${h}`), `筆記的尺寸表少了 ${w}×${h}（跟 ui_reach.cjs 的 SIZES 要壹樣）`);
assert.deepStrictEqual(group([{ id: "a", size: "x", hit: ["b"] }, { id: "a", size: "y", hit: ["b"] }], "hit"), [["a｜b", ["x", "y"]]], "同壹件事只印壹行");
{ const { testIssues } = require("../../tools/check/log_proof.cjs"), { logText } = require("../../tools/content/new_doc.cjs");
  const n = (test, chk) => testIssues({ logs: [{ file: "a.md", text: `---\n測試: ${test}\n---\n\n## 怎麼確認的\n\n- ${chk}\n\n## 還沒做\n\n- npm test` }] }).length;
  assert.strictEqual(n("npm test 全過", "test/a.test.cjs 過、npm run quick"), 1); assert.strictEqual(n("npm test 全過", "`npm test` 全過"), 0); assert.strictEqual(n("npm test 全過", "整套交給 GitHub 跑"), 0); assert.strictEqual(n("npm run quick 通過", "x"), 0);
  assert.ok(logText({ topic: "x", type: "文件", test: "快檢查", docs: "文件改了：a.md" }, "", "").includes("- 文件改了：a.md"));
  assert.throws(() => logText({ topic: "x", type: "文件" }, "", ""), /要有 test/, "沒寫 test 就停");
  assert.ok(logText({ topic: "x", type: "文件", test: "只跑了快檢查" }, "", "").includes("## 怎麼確認的\n\n- 只跑了快檢查")); }
console.log("log_proof ok");
