// 伺服器的亂數種子（shared/core/logic_base.js 的 secretKey、secretSeed）：node test/core/secret_seed.test.cjs（npm test 也會跑）
const assert = require("assert"), crypto = require("crypto");
const { load } = require("../load_shared.cjs");
const G = load({ __realMoney: true });
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 5).join("\n    ")); } };
const OLD = "2026-12-27", NEW = "2026-12-28";
T("雜湊跟標準值一樣", () => {
  for (const s of ["", "abc", "館內股|2026-12-28|food|series", "a".repeat(55), "a".repeat(56), "a".repeat(64), "字😀".repeat(40)]) assert.strictEqual(G.sha256Hex(s), crypto.createHash("sha256").update(s, "utf8").digest("hex"), s);
});
T("舊日子：字串和種子", () => {
  for (const day of [OLD, "2026-11-01", undefined, ""]) { assert.strictEqual(G.secretKey("x|y", day), "x|y"); assert.strictEqual(G.secretSeed("x|y", day), G.hashStr("x|y")); }
});
T("新日子：字串和種子", () => {
  assert.strictEqual(G.secretKey("x|y", NEW), G.sha256Hex("x|y")); assert.strictEqual(G.secretSeed("x|y", NEW), parseInt(G.sha256Hex("x|y").slice(0, 8), 16));
  assert.strictEqual(G.secretSeed("x|y", "2027-01-05"), G.secretSeed("x|y", NEW));
});
T("擲出來的平均沒變", () => {
  for (const day of [OLD, NEW]) { let sum = 0; for (let i = 0; i < 4000; i++) sum += G.mulberry32(G.secretSeed(`s|${i}`, day))(); assert.ok(Math.abs(sum / 4000 - 0.5) < 0.02, day + " " + sum / 4000); }
});
T("場次號碼換得回日期", () => {
  const now = Date.parse("2026-12-28T03:00:00Z"); assert.strictEqual(G.casRaceDate(G.casRaceAt(now).race), "2026-12-28");
});
T("落單的半個字不丟錯，跟標準一樣", () => {
  for (const s of ["a\uD800b", "\uDC00", "x\uD83D", "😀\uD800😀"]) assert.strictEqual(G.sha256Hex(s), crypto.createHash("sha256").update(s, "utf8").digest("hex"));
});
T("檢查：繞路的寫法都擋", () => {
  const { find } = require("../../tools/check/secret_seed.cjs");
  const BT = "\x60", tpl = x => BT + x + BT;
  for (const src of ["hashStr(\n  " + tpl("${secret}|a") + ")", "const k = " + tpl("${ctx.secret || ''}|a") + "; hashStr(k)", "const s2 = ctx.secret;", "const { secret: zz } = ctx;",
    "hashStr(" + tpl("${await twSecret()}|a") + ")", "secretSeed(x, d); hashStr(" + tpl("${sec}|a") + ")", "hashStr(secret + day)", "hashStr(" + tpl("a|${String(salt)}") + ")"]) assert.ok(find(src).length, src);
  for (const src of ["secretSeed(" + tpl("${secret}|a") + ", day)", "mulberry32(secretSeed(\n  " + tpl("${sec}|a") + ", day))", "const sec = await twSecret();", tpl("${m} 分 ${String(sec).padStart(2)} 秒"), "// hashStr(secret + day)", "casInSecret(secret);"]) assert.deepStrictEqual(find(src), [], src);
});
console.log(`secret_seed: ${pass} 通過，${fail} 失敗`);
process.exit(fail ? 1 : 0);
