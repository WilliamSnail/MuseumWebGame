// 這塊是誰負責的（tools/dev/owners.cjs，12-24）：開工會擋、路線圖新加的行寫錯人會擋。例子是 12-24 早上總 session 寫成自己做的那六件事
const assert = require("assert"), fs = require("fs"), path = require("path");
const O = require("../../tools/dev/owners.cjs"), wt = require("../../tools/dev/new_worktree.cjs"), { ownerIssues } = require("../../tools/check/log_proof.cjs");
const root = path.join(__dirname, "..", "..");

const six = [
  "**九頂鴨舌帽換拿法**：改成跟買賣股票、地下探險拿到的禮物有關；材料用完，要再拿到才能再做一頂。順序：各怎麼拿的表 → 規則、舊存檔、測試 → 好不好玩審查 → 公告",
  "**手作坊帽子區重新規劃**（翊文 12-24：「這個在手作坊介面也不明顯」）：每頂帽子點了看得到來歷。順序：先想版面、照圖 → 做 → 打分",
  "Discord 公布九頂鴨舌帽：等上線，照新的拿法重寫再發",
  "**館內 GDP 查清楚**（翊文 12-24 問：不是照世界的經濟流向來改的嗎）：跨年測試裡卻變成 0，要查是測試的關係還是少算",
  "跨年撥時鐘：照片看到賭場其實沒進去，改成確定進了房間才算，再跑一次",
  "合併測試的 PR 1759（開著畫面改視窗大小），合併後看 main 的檢查",
];
assert.deepStrictEqual(six.map(s => O.ownerOf(s, "總 session")), ["", "美術統籌", "", "數值平衡", "測試", ""], "抓手作坊、GDP、撥時鐘；帽子換拿法、Discord、合併 PR 不抓");
for (const me of ["美術統籌", "美術重審", "美術輔助2", "立體動畫"]) assert.strictEqual(O.ownerOf(six[1], me), "", `${me} 是同一組`);
assert.strictEqual(O.ownerOf("劇本的兩個檢查", "劇情審查"), "");
assert.strictEqual(O.ownerOf("劇本的兩個檢查", "總 session"), "延伸劇情世界");
assert.strictEqual(O.ownerOf("畫面和機率", "總 session"), "美術統籌", "一樣多：照表的順序");
assert.strictEqual(O.ownerOf("畫面和機率", "數值平衡"), "", "一樣多：有我那一組就不擋");
assert.strictEqual(O.ownerOf("修一個連結（版面檢查順便看）：照翊文說的「字太小」，看 `介面共用零件.md`", "總 session"), "", "括號、引號、程式字裡的不算");
assert.strictEqual(O.ownerOf("**「字太小」的回報**", "總 session"), "美術統籌", "標題裡的引號算");
assert.strictEqual(O.ownerOf("開模擬器看一下，問數值平衡", "總 session"), "", "模擬器和 session 名字不算");

assert.strictEqual(O.ownerOf("伺服器先記 GDP 走勢；畫面照圖看過才上線", "美術統籌"), "", "銀行投資首頁那一行");
assert.strictEqual(O.ownerOf("版面檢查加「字的對比太低」", "總 session"), "", "版面檢查是工具");

// 兩個寫程式的（12-24）：只抓規則和帽子的素材；「拍賣」「手作坊」「帽子」單獨出現不抓
assert.strictEqual(O.ownerOf("拍賣規則改成公開喊價：付自己喊的價", "數值平衡"), "程式設計1");
assert.strictEqual(O.ownerOf("拍賣規則改成公開喊價：付自己喊的價", "程式設計1"), "");
for (const s of ["帽子要收集素材才造得出來", "用素材造帽子", "手作坊的規則", "加一個存檔欄位"]) { assert.strictEqual(O.ownerOf(s, "總 session"), "程式設計2", s); assert.strictEqual(O.ownerOf(s, "程式設計2"), "", s); }
assert.strictEqual(O.ownerOf("抱枕的素材重畫", "程式設計2"), "美術統籌", "別的素材還是美術的");
assert.strictEqual(O.ownerOf("公開喊價的畫面", "程式設計1"), "", "一樣多：有我就不擋");
assert.strictEqual(O.ownerOf("公開喊價的畫面", "總 session"), "美術統籌", "一樣多：先給畫面");
for (const s of ["第一幅上架以後看拍賣有沒有開", "九頂帽子的拿法", "手作坊的按鈕"]) assert.strictEqual(O.ownerOf(s, "總 session"), "", s);

// --mine
const args = extra => wt.parseArgs(["--name", "x", "--branch", "claude/x", "--road", "手作坊版面", ...extra]);
assert.strictEqual(args(["--mine", "美術統籌今天不在"]).mine, "美術統籌今天不在");
for (const bad of [["--mine"], ["--mine", "急"], ["--mine", "--remove"], ["--mine", "很急｜要先做"]]) assert.throws(() => args(bad), /--mine/);
assert.match(wt.ownerBlock(args([]), "總 session"), /^這塊平常是 美術統籌 負責。交給它：路線圖那行寫「誰 美術統籌」.*--mine "原因"$/);
for (const [o, me] of [[args([]), "美術重審"], [args([]), ""], [args([]), "雲端"], [args(["--mine", "翊文叫我自己改"]), "總 session"], [{ road: "不用：只改一個版面錯字" }, "總 session"]]) assert.strictEqual(wt.ownerBlock(o, me), "");
assert.match(wt.ownerBlock({ road: "修一下", where: "版面" }, "總 session"), /美術統籌/, "--where 的字也查");

// 原因寫進路線圖那一行
const road = "# 未來\n\n## 一、正在做的\n\n- 🔶 **舊版面**：還差｜誰 翊文・美術統籌｜到期 12-30\n- ⬜ 沒人的版面\n";
assert.ok(wt.roadText(road, "新版面", "claude/x", "翊文・總 session", "翊文叫我做").text.includes("｜誰 翊文・總 session（自己做：翊文叫我做）"));
assert.ok(wt.roadText(road, "舊版面", "claude/x", "翊文・總 session", "翊文叫我做").text.includes("｜誰 翊文・美術統籌（自己做：翊文叫我做）｜到期 12-30"));
assert.ok(wt.roadText(road, "沒人的版面", "claude/x", "翊文・總 session", "翊文叫我做").text.includes("沒人的版面｜誰 翊文・總 session（自己做：翊文叫我做）"));
assert.strictEqual(wt.roadText(road, "舊版面", "claude/x", "翊文").text, road, "沒給 --mine 不改舊的行");

// 路線圖新加的行
const base = "## 一、正在做的\n\n- 🔶 **舊的版面**｜誰 總 session\n";
const n = (add, more = {}) => ownerIssues({ base, roadmap: base + add, ...more });
assert.deepStrictEqual(n(""), [], "舊帳不翻");
assert.deepStrictEqual(n("", { roadmap: base.replace("🔶 **舊的版面**", "⬜ **舊的版面**：改一下後面的字") }), [], "舊的行改狀態、改字不算新的");
assert.match(n("- ⬜ **手作坊版面**｜誰 翊文・總 session\n")[0], /未來更新\.md:4 .*美術統籌.*「誰 總 session」/);
assert.strictEqual(n("- 🔶 **總 session 手上的**｜誰 總 session\n  - ⬜ 館內 GDP 查清楚\n  - ⬜ 跨年撥時鐘\n  - ⬜ 合併測試的 PR\n").length, 2, "小行沒寫「誰」，跟著上面那一行");
for (const ok of ["- ⬜ 手作坊版面｜誰 美術重審&輔助\n", "- ⬜ 手作坊版面｜誰 總 session、美術統籌\n", "- ⬜ 手作坊版面｜誰 總 session（自己做：很急）\n", "- ⬜ 手作坊版面｜誰 翊文\n", "- ⬜ 手作坊版面\n", "- ⏳ 手作坊版面｜誰 總 session\n"]) assert.deepStrictEqual(n(ok), [], ok);
assert.deepStrictEqual(n("- ⬜ 手作坊版面｜誰 總 session\n", { subjects: ['Revert "壞掉的"'] }), []);

// 表裡的名字要跟分工表對得上
const doc = fs.readFileSync(path.join(root, "docs/操作/session分工.md"), "utf8");
assert.deepStrictEqual(O.whoOf("- ⬜ x｜誰 程式設計1、程式設計2"), ["程式設計1", "程式設計2"]);
for (const g of O.GROUPS) assert.ok(doc.includes(`| ${g.name}`) || doc.includes(`| **${g.name}`) || doc.includes(g.name), `session分工.md 沒有 ${g.name}`);
console.log("owners ok");
