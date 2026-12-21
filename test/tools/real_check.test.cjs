// 用真資料跑伺服器（tools/check/real_check.cjs，翊文 12-21：「測試改用真資料」）：小零件、只准連模擬器
const assert = require("assert");
const path = require("path");
const { spawnSync } = require("../../tools/dev/child.cjs");
const { enc, dec, badNumbers, mask, nextMorning, WHOLE, MEMBER_KEEP } = require("../../tools/check/real_check.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.message); } };

T("Timestamp 存成 __ts、讀回來是同壹個時間", () => {
  class Ts { constructor(s, n) { this.seconds = s; this.nanoseconds = n; } toMillis() { return this.seconds * 1000; } }
  const e = enc({ a: new Ts(10, 5), b: [1, { c: "x" }], d: null });
  assert.deepStrictEqual(e, { a: { __ts: [10, 5] }, b: [1, { c: "x" }], d: null });
  const back = dec(JSON.parse(JSON.stringify(e)), Ts);
  assert.ok(back.a instanceof Ts); assert.strictEqual(back.a.nanoseconds, 5); assert.deepStrictEqual(back.b, [1, { c: "x" }]);
});
T("NaN、Infinity 找得到，陣列位置寫成 []，同壹種只報壹次", () => {
  const b = [...badNumbers({ ok: true, a: 1, b: { c: NaN }, rows: [{ v: 1 }, { v: Infinity }, { v: -Infinity }], s: "NaN" })];
  assert.deepStrictEqual(b.sort(), ["b.c", "rows[].v"]);
  assert.deepStrictEqual([...badNumbers({ a: [1, 2], b: "x", c: null })], []);
});
T("遮掉 email、uid 樣子的字、暱稱（長的先換）", () => {
  const s = mask("小明明 和 小明 a.b+c@gmail.com uid abcdefghijklmnopqrstuvwxyz12", ["小明", "小明明", "a"]);
  assert.strictEqual(s, "某館友 和 某館友 某信箱 uid 某id");
});
T("引號裡的字遮掉（JSON.parse 的錯會帶資料）", () => {
  assert.strictEqual(mask("\"小明有 300\" is not valid JSON"), "「…」 is not valid JSON");
});
T("下壹個台灣 05:10", () => {
  const tw = iso => Date.parse(iso + "+08:00");
  assert.strictEqual(nextMorning(tw("2026-12-21T14:00:00")), tw("2026-12-22T05:10:00"));
  assert.strictEqual(nextMorning(tw("2026-12-21T03:00:00")), tw("2026-12-21T05:10:00")); // 遊戲的 12-20 → 12-21
  assert.strictEqual(nextMorning(tw("2026-12-21T05:10:00")), tw("2026-12-22T05:10:00"));
});
T("抓的集合不含存檔、信件；members 只留暱稱和加入時間", () => {
  for (const c of ["saves", "mail", "members", "invites", "clientErrors"]) assert.ok(!WHOLE.includes(c), c);
  assert.deepStrictEqual(MEMBER_KEEP, ["nick", "joinedAt"]);
});
T("run 沒有模擬器不跑（不會連到正式站）", () => {
  const env = Object.assign({}, process.env, { FIRESTORE_EMULATOR_HOST: "", GOOGLE_APPLICATION_CREDENTIALS: "x.json" });
  const r = spawnSync(process.execPath, [path.join(__dirname, "..", "..", "tools", "check", "real_check.cjs"), "run", "nothing.json"], { env, encoding: "utf8" });
  assert.strictEqual(r.status, 1); assert.match(r.stderr, /只准連本機的模擬器/);
  const r2 = spawnSync(process.execPath, [path.join(__dirname, "..", "..", "tools", "check", "real_check.cjs"), "run", "nothing.json"], { env: Object.assign(env, { FIRESTORE_EMULATOR_HOST: "firestore.googleapis.com:443" }), encoding: "utf8" });
  assert.strictEqual(r2.status, 1); assert.match(r2.stderr, /只准連本機的模擬器/);
  const r3 = spawnSync(process.execPath, [path.join(__dirname, "..", "..", "tools", "check", "real_check.cjs"), "run", "nothing.json"], { env: Object.assign({}, env, { FIRESTORE_EMULATOR_HOST: "127.0.0.1:8580", FIREBASE_DATABASE_EMULATOR_HOST: "" }), encoding: "utf8" });
  assert.strictEqual(r3.status, 1); assert.match(r3.stderr, /只准連本機的模擬器/); // 即時資料庫沒指到模擬器也不跑
});
console.log(`真資料檢查：${pass} 過，${fail} 沒過`); process.exit(fail ? 1 : 0);
