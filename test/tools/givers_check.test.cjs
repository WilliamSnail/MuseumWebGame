// 交代人台詞的檢查（tools/check/givers_check.cjs）：真的 content/givers 過得了，壞的擋得住
const assert = require("assert");
const { checkGivers, readGivers } = require("../../tools/check/givers_check.cjs");
const { readJSON, LEDGER } = require("../../tools/content/day/week_check.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.message); } };
const clone = o => JSON.parse(JSON.stringify(o));
const real = readGivers(), ledger = readJSON(LEDGER);
const base = () => ({ givers: clone(real.givers), bad: [], ledger });
const get = (c, id) => c.givers.find(g => g.id === id);
const expectErr = (mutate, re) => { const c = base(); mutate(c); const r = checkGivers(c); assert.ok(r.errors.some(e => re.test(e)), `應該擋下來：${re}；實際：${r.errors.join("｜")}`); };

T("真的 content/givers：六位都在、沒有壞檔、都過", () => {
  assert.deepStrictEqual(real.bad, []);
  assert.strictEqual(real.givers.length, ledger.taskGivers.list.length);
  assert.deepStrictEqual(checkGivers(base()).errors, []);
});
T("太長、用了「一」、英文字母、數字都擋", () => {
  expectErr(c => { get(c, "hall").chat.morning[0] = "壹".repeat(41); }, /太長/);
  expectErr(c => { get(c, "hall").chat.morning[0] = "今天一碗湯。"; }, /壹/);
  expectErr(c => { get(c, "hall").chat.morning[0] = "今天推薦 R。"; }, /英文字母/);
  expectErr(c => { get(c, "hall").chat.morning[0] = "今天有 3 碗湯。"; }, /數字/);
});
T("R 只有 yuga 可以用", () => {
  const c = base(); get(c, "yuga").chat.morning[0] = "R，早。"; assert.deepStrictEqual(checkGivers(c).errors, []);
});
T("贏輸賺賠催玩、撥款信那條線、後面才揭的事都擋", () => {
  expectErr(c => { get(c, "yuga").chat.noon[0] = "R，今天你會贏。"; }, /不能寫/);
  expectErr(c => { get(c, "number").chat.night[0] = "叫號：池子的水位。"; }, /不能寫/);
  expectErr(c => { get(c, "number").chat.named[0] = "叫號：{name}，請離開。"; }, /不能寫/);
});
T("缺時段、缺字條、缺稱號、id 不在帳本都擋", () => {
  expectErr(c => { get(c, "yuga").chat.noon = []; }, /沒有閒聊/);
  expectErr(c => { delete get(c, "hall").away.night; }, /沒有閒聊/);
  expectErr(c => { delete get(c, "hall").call[3]; }, /要有字/);
  expectErr(c => { get(c, "hall").id = "nobody"; }, /不在帳本/);
});
T("第二批：小故事、拜託、送禮的欄位都擋得住壞的", () => {
  expectErr(c => { get(c, "hall").story.parts[0].pop(); }, /每段 3 句/);
  expectErr(c => { get(c, "hall").errands[0].kind = "deposit"; }, /kind 只能是/);
  expectErr(c => { get(c, "hall").errands[2].to = "hall"; }, /另壹位交代人/);
  expectErr(c => { get(c, "hall").gift.likes.款式 = ["A"]; }, /欄位只能是/);
  expectErr(c => { get(c, "hall").gift.likes.帽子 = ["不存在的帽"]; }, /不是圖鑑裡的選項/);
  expectErr(c => { get(c, "hall").gift.love = ["壹"]; }, /至少 2 句/);
  expectErr(c => { get(c, "number").story.last = "（收走你的名字。）"; }, /不能寫/);
  assert.ok(get(base(), "number").gift, "號碼機也收禮（決定 0151 題 5 選 B）");
});
T("第三批：串門子、提到別人、稱號的欄位都擋得住壞的", () => {
  const pairs = real.givers.reduce((n, g) => n + Object.keys(g.pairs || {}).length, 0);
  assert.strictEqual(pairs, 6, "規劃第 3 節六組串門子");
  assert.ok(real.givers.every(g => g.title && g.title.name), "六位都有稱號");
  expectErr(c => { get(c, "postman").pairs = { hall: { where: "餐車", slot: "noon", talks: [[{ by: "postman", say: "壹。" }, { by: "hall", say: "貳。" }]] } }; }, /字母順序在前/);
  expectErr(c => { get(c, "hall").pairs.postman.talks[0] = [{ by: "hall", say: "壹。" }]; }, /2～3 句/);
  expectErr(c => { get(c, "hall").pairs.postman.talks[0][0].by = "yuga"; }, /其中壹位/);
  expectErr(c => { get(c, "hall").pairs.postman.slot = "dawn"; }, /時段只能是/);
  expectErr(c => { get(c, "hall").pairs.postman.talks[0][0].say = "今天一碗湯。"; }, /壹/);
  expectErr(c => { get(c, "hall").chat.mention.hall = ["壹。"]; }, /另壹位交代人/);
  expectErr(c => { get(c, "hall").title.id = "常客"; }, /稱號 id/);
  expectErr(c => { get(c, "hall").title.name = "壹".repeat(13); }, /最多 12 字/);
});
T("台詞檔只能往後加：句數變少、欄位不見、稱號 id 改了都擋，往後加可以", () => {
  const { snapshotIds, checkIds } = require("../../tools/check/givers_check.cjs");
  const snap = snapshotIds(real.givers);
  assert.ok(snap["hall.chat.morning"] >= 3 && snap["hall.title.id"], "有記句數和稱號 id");
  assert.deepStrictEqual(checkIds(real.givers, snap), []);
  const more = clone(real.givers); more.find(g => g.id === "hall").chat.morning.push("多壹句。");
  assert.deepStrictEqual(checkIds(more, snap), [], "往後加不擋");
  const less = clone(real.givers); less.find(g => g.id === "hall").chat.morning.pop();
  assert.ok(checkIds(less, snap).some(e => /只能往後加/.test(e)));
  const gone = clone(real.givers); delete gone.find(g => g.id === "hall").errands;
  assert.ok(checkIds(gone, snap).some(e => /不見了/.test(e)));
  const tid = clone(real.givers); tid.find(g => g.id === "hall").title.id = "other";
  assert.ok(checkIds(tid, snap).some(e => /稱號 id/.test(e)));
  const r = readGivers(); assert.ok(r.givers.every(g => g.id), "_ids.json 不會被當成交代人讀進來");
  const c = base(); c.ids = snap; assert.deepStrictEqual(checkGivers(c).errors, []);
});
console.log(`交代人台詞檢查：${pass} 通過，${fail} 失敗`);
if (fail) process.exit(1);
