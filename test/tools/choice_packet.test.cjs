// 每天的題本要看得到「照選過的換字」的每個版本（翊文 12-22；tools/content/story/player_text.cjs、read_check.cjs）
const assert = require("assert"), fs = require("fs"), os = require("os"), path = require("path");
const P = require("../../tools/content/story/player_text.cjs"), R = require("../../tools/content/story/read_check.cjs"), { load } = require("../load_shared.cjs"), G = load();
const root = fs.mkdtempSync(path.join(os.tmpdir(), "choice-"));
const dir = path.join(root, "content", "weeks", "2027-W10");
fs.mkdirSync(dir, { recursive: true });
const line = (text, yes, no) => ({ text, byChoice: { from: "u-x", yes, no } });
fs.writeFileSync(path.join(dir, "d3.json"), JSON.stringify({ date: "2027-03-10", recap: line("預設的前情。", "點過頭的前情。", "搖過頭的前情。"), books: [{ title: "書", pages: ["第壹頁。", line("預設那頁。", "點頭那頁。", "搖頭那頁。")] }] }));
const rows = P.load({ G, ledger: {}, today: "2027-03-10", weeks: path.join(root, "content", "weeks") }).rows.filter(r => r.week === "2027-W10");
assert.deepStrictEqual(rows.filter(r => r.where === "前情").map(r => r.text), ["預設的前情。"], "沒選過的人那句照舊一行");
const yes = rows.find(r => r.text === "點過頭的前情。");
assert.ok(yes && yes.where.includes("yes") && yes.where.includes("預設的前情"), "版本要寫明是誰看到、代替哪一句");
assert.ok(rows.some(r => r.text === "搖頭那頁。" && r.where.includes("書")), "書的版本也算書");
const book = R.bookPacketText("2027-W10", 3, G, root);
["預設那頁。", "點頭那頁。", "搖頭那頁。"].forEach(t => assert.ok(book.includes(t), t));
assert.ok(!book.includes("[object"), "冷讀書的題本不能印出物件");
fs.rmSync(root, { recursive: true, force: true });
console.log("每天題本的選擇版本：通過");
