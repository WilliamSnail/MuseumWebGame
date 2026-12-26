// 故事設定追蹤表的檢查（tools/content/day/registry_check.cjs）：node test/tools/registry_check.test.cjs（npm test 也會跑）
const assert = require("assert");
const R = require("../../tools/content/day/registry_check.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.message); } };
const days = { "2026-W49 d1": "地板縫的信：「多出　參」。", "2026-W49 d3": "簽名補齊了：會計。墨還是濕的。", "2026-W50 d2": "那本帳在點名。會計沒有離開。" };
const row = (o = {}) => Object.assign({ id: "accountant", name: "會計", kind: "人", words: ["會計"], status: "live", payoff: "2026-W50 d2" }, o);
const run = (rows, today = "2026-W49", d = days, readFile) => R.checkRegistry({ reg: { list: rows }, days: d, today, readFile });
const has = (list, s) => assert.ok(list.some(x => x.includes(s)), `要報「${s}」，實際：${JSON.stringify(list)}`);

T("合格的設定不報", () => assert.deepStrictEqual(run([row()]).errors, []));
T("格式不對要報", () => {
  has(run([row({ kind: "神" })]).errors, "kind");
  has(run([row({ status: "?" })]).errors, "status");
  has(run([row({ words: [] })]).errors, "words");
  has(run([row(), row()]).errors, "id 重複");
  has(run([row({ payoff: "之後" })]).errors, "payoff");
});
T("登記了卻從來沒出現要報；不收了的不報", () => {
  has(run([row({ words: ["不存在的詞"] })]).errors, "一次都沒出現");
  assert.deepStrictEqual(run([row({ words: ["不存在的詞"], status: "dropped", reason: "改劇情了" })]).errors, []);
  has(run([row({ words: ["不存在的詞"], status: "dropped" })]).errors, "reason");
});
T("收線的週過了還沒收要報；收了（paid）不報", () => {
  const late = [row({ payoff: "2026-W49 d6" })], due = R.checkRegistry({ reg: { list: late }, days, today: "2026-W50", due: true });
  has(due.errors, "已經過了");
  has(run(late, "2026-W50").warnings, "已經過了"); assert.deepStrictEqual(run(late, "2026-W50").errors, [], "npm test 只警告，排程停了不能卡住所有 PR");
  assert.deepStrictEqual(run([row({ payoff: "2026-W49 d6", status: "paid" })], "2026-W50").errors, []);
});
T("W49 起內容裡 3 位數以上的數字沒登記要報；登記了就過；W48 以前不查", () => {
  const d2 = Object.assign({}, days, { "2026-W49 d6": "號碼 4729。" });
  has(run([row()], "2026-W49", d2).errors, "4729");
  assert.deepStrictEqual(run([row(), row({ id: "num", name: "號碼", kind: "數字", words: ["4729"], payoff: "2026-W51" })], "2026-W49", d2).errors, []);
  assert.deepStrictEqual(run([row()], "2026-W49", Object.assign({}, days, { "2026-W48 d1": "共 4729 位" })).errors, []);
});
T("只出現壹天、收線週沒出現，只警告不擋", () => {
  const r = run([row({ words: ["簽名"], payoff: "2026-W50 d2" })], "2026-W50");
  assert.deepStrictEqual(r.errors, []);
  has(r.warnings, "沒有出現");
});
T("原設定（file）：檔裡找不到字要報；每週內容沒延伸過只警告", () => {
  const rf = f => (f === "a.js" ? "祭司圍繞著壹輛車" : null);
  const old = { id: "old", name: "舊畫", kind: "物", file: "a.js", words: ["祭司圍繞"], ext: ["轎車"], status: "live", payoff: "不收：常設" };
  const r = run([old], "2026-W49", days, rf);
  assert.deepStrictEqual(r.errors, []); has(r.warnings, "沒有往下延伸");
  has(run([Object.assign({}, old, { file: "b.js" })], "2026-W49", days, rf).errors, "file 不存在");
  has(run([Object.assign({}, old, { words: ["不存在"] })], "2026-W49", days, rf).errors, "找不到");
});
T("讀每天的檔：日期和 id 不算內容的字（季節線 id 裡的 2026 不報）", () => {
  const fs = require("fs"), path = require("path");
  const dir = require("../tmp_dir.cjs").tmpDir("reg-");
  fs.mkdirSync(path.join(dir, "2026-W50"));
  fs.writeFileSync(path.join(dir, "2026-W50", "d1.json"), JSON.stringify({ date: "2026-12-07", books: [{ line: "season-2026-winter", pages: ["號碼 4729"] }] }));
  const out = R.readDays(dir, null)["2026-W50 d1"];
  assert.ok(out.includes("4729") && !out.includes("2026"), out);
});
// 帶自己地圖的地下場景放進一天的檔：格子不算字，場景裡真的寫的字照查（新外形才不會再漏）
T("地下場景的 map、high 不當成劇情數字、不算一句；場景裡的字照查", () => {
  const fs = require("fs"), path = require("path"), { tmpDir } = require("../tmp_dir.cjs"), F = require("../../tools/content/story/flavor.cjs");
  const ledger = require("../../content/story/帳本.json"), scenes = [];
  Object.values(ledger.extend.weeks).forEach(w => Object.values((w && w.cellar) || {}).forEach(c => { if (c && c.scene) scenes.push(c.scene); }));
  const fake = { id: "st-0001", map: ["#..~=%.", "......."], high: ["0000000", "1000001"], open: "地上有壹條新的刮痕。", put: [] };
  const read = day => { const dir = tmpDir("reg-"); fs.mkdirSync(path.join(dir, "2027-W20")); fs.writeFileSync(path.join(dir, "2027-W20", "d1.json"), JSON.stringify(day)); return R.readDays(dir, {})["2027-W20 d1"]; };
  for (const sc of scenes.concat(fake)) {
    const text = read({ cellarScene: sc });
    assert.ok(!/[0#.]{5,}/.test(text), sc.id + "：格子被收進去了");
    assert.strictEqual(F.strings({ cellarScene: sc }).filter(x => /^[#.~=%0-9]+$/.test(x)).length, 0, sc.id);
  }
  assert.strictEqual(F.strings({ cellarScene: Object.assign({}, fake, { map: ["牆牆牆"] }) }).join(), fake.open, "地圖的列不算一句");
  const nums = text => run([row()], "2026-W49", Object.assign({}, days, { "2027-W20 d1": text })).errors.filter(x => x.includes("數字"));
  assert.deepStrictEqual(nums(read({ cellarScene: fake })), []);
  has(nums(read({ cellarScene: Object.assign({}, fake, { open: "門牌寫著編號 7316。" }) })), "7316");
});
T("現在的 repo 過得了，而且設定不少", () => { const r = R.checkAll(); assert.deepStrictEqual(r.errors, []); assert.ok(r.rows.length >= 30, "只有 " + r.rows.length); });

console.log(`${pass} passed, ${fail} failed（設定追蹤表）`);
process.exit(fail ? 1 : 0);
