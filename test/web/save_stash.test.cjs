// 離開頁面前會先存：關掉時寫一格在本機，下次登入伺服器沒被改過才補。真的跑 net_firebase.js，只有 Firebase、localStorage 是假的。
const { test, afterEach } = require("node:test"), assert = require("node:assert"), fs = require("node:fs"), path = require("node:path");
// 假的 Firebase、假頁面跟 save_gen.test.cjs 同一套
const src = fs.readFileSync(path.join(__dirname, "save_gen.test.cjs"), "utf8");
const harness = src.slice(src.indexOf("const T = globalThis.__saveGen"), src.indexOf("for (const fail of [false, true])"));
const { registerHooks } = require("node:module");
const H = new Function("require", "registerHooks", "assert", harness + "\nreturn { T, idOf, of, tick, fakePage, use, hide, close, elsewhere, start, make: () => make };")(
  p => require(p), registerHooks, assert);
const { T, idOf, of, tick, fakePage, use, hide, close, elsewhere } = H;
const mem = new Map();
globalThis.localStorage = { get length() { return mem.size; }, key: i => [...mem.keys()][i] ?? null, getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) };
const slots = () => [...mem.keys()].filter(k => k.startsWith("pepeMuseum2.unsent."));

const nets = [];
afterEach(() => { nets.splice(0).forEach(n => n.dropPending()); }); // 沒送的計時器清掉，不然整支要等它到期才結束
async function tab(name = "甲") {
  const page = fakePage(), NET = H.make()({ target: "emulator", saveDelayMs: 60000, recoverMs: 100 });
  nets.push(NET);
  await NET.login({ name }); const r = await NET.loadSave(); const back = await NET.recover();
  return { NET, page, r, back };
}
// 開一個分頁、存一版「v1」當伺服器上的底
async function fresh() {
  mem.clear(); await H.start("甲");
  const a = await tab(); a.NET.saveSoon({ s: "v1" }); await a.NET.flush(); return a;
}
// 改了、關掉、那次交易永遠回不來
async function closeStuck(a, s) { T.hold = 1; a.NET.saveSoon({ s }); close(a.page); await tick(); }

test("關掉時寫一格；下次登入補上、清掉", async () => {
  const a = await fresh(); await closeStuck(a, "new"); assert.strictEqual(slots().length, 1);
  const b = await tab(); assert.strictEqual(b.back.s, "new"); assert.strictEqual(of(idOf("甲")), "new"); assert.strictEqual(slots().length, 0);
});
test("送成功就清掉", async () => {
  const a = await fresh(); a.NET.saveSoon({ s: "x" }); hide(a.page); await tick(); assert.strictEqual(of(idOf("甲")), "x"); assert.strictEqual(slots().length, 0);
});
test("伺服器被別人改過：丟掉，不蓋", async () => {
  const a = await fresh(); await closeStuck(a, "old"); elsewhere("甲", "server");
  const b = await tab(); assert.strictEqual(b.back, null); assert.strictEqual(of(idOf("甲")), "server"); assert.strictEqual(slots().length, 0);
});
test("只有前面那一份到了：補最新的", async () => {
  const a = await fresh(); await stuckTwo(a); T.gates[0](false); await tick(); T.gates.length = 0;
  const b = await tab(); assert.strictEqual(of(idOf("甲")), "two"); assert.strictEqual(b.back.s, "two");
});
async function stuckTwo(a) { T.hold = 2; a.NET.saveSoon({ s: "one" }); a.NET.flush().catch(() => {}); await tick(); a.NET.saveSoon({ s: "two" }); close(a.page); await tick(); }
test("其實送到了：只清掉，不再寫一次", async () => {
  const a = await fresh(); await closeStuck(a, "new");
  const s = JSON.parse(mem.get(slots()[0])); T.docs[idOf("甲")] = { data: s.data, rev: s.base + 1 }; // 寫到了，回答沒回來
  const rev = T.docs[idOf("甲")].rev; const b = await tab(); assert.strictEqual(b.back, null); assert.strictEqual(T.docs[idOf("甲")].rev, rev); assert.strictEqual(of(idOf("甲")), "new"); assert.strictEqual(slots().length, 0);
});
test("補送時斷線：畫面先用那一份、走平常重試，那格留著", async () => {
  const a = await fresh(); await closeStuck(a, "new");
  T.hold = 1; const p = tab(); await tick(); T.gates[T.gates.length - 1](true); const b = await p;
  assert.strictEqual(b.back.s, "new"); assert.strictEqual(slots().length, 1); assert.strictEqual(b.NET.unsaved, true);
  const c = await tab(); assert.strictEqual(c.back.s, "new"); assert.strictEqual(slots().length, 0);
});
test("補送卡住：等一下就進館，晚回來的那次不算數", async () => {
  const a = await fresh(); await closeStuck(a, "new");
  T.hold = 1; const b = await tab(); assert.strictEqual(b.back.s, "new"); assert.strictEqual(of(idOf("甲")), "v1");
  b.NET.saveSoon({ s: "more" }); await b.NET.flush(); assert.strictEqual(of(idOf("甲")), "more");
  T.gates[T.gates.length - 1](false); await tick(); assert.strictEqual(of(idOf("甲")), "more"); assert.strictEqual(b.NET.unsaved, false);
});
test("兩個分頁都沒送出：看最後改動的時間，不看誰後關", async () => {
  await fresh(); const a = await tab(), b = await tab();
  T.hold = 2; use(a.page); a.NET.saveSoon({ s: "early" }); await new Promise(r => setTimeout(r, 15));
  use(b.page); b.NET.saveSoon({ s: "late" }); close(b.page); await new Promise(r => setTimeout(r, 15)); close(a.page); await tick();
  const c = await tab(); assert.strictEqual(c.back.s, "late");
});
test("登出：同一個帳號別的分頁寫的那格也清掉", async () => {
  const a = await fresh(), b = await tab(); await closeStuck(a, "new"); assert.strictEqual(slots().length, 1);
  await b.NET.logout(); assert.strictEqual(slots().length, 0);
});
test("看不見的期間又改：不用等事件就寫", async () => {
  const a = await fresh(); hide(a.page); a.NET.saveSoon({ s: "bg" }); assert.strictEqual(slots().length, 1); a.NET.dropPending(); assert.strictEqual(slots().length, 0);
});
test("伺服器改了存檔（dropPending）：自己那格清掉，晚回來的也不再寫", async () => {
  const a = await fresh(); await closeStuck(a, "new"); a.NET.dropPending(); assert.strictEqual(slots().length, 0);
  T.gates[0](false); await tick(); assert.strictEqual(slots().length, 0); assert.strictEqual(of(idOf("甲")), "v1");
});
test("送出去撞版本：那格先留著，重讀時清掉；沒清到的下次也不補", async () => {
  const a = await fresh(); elsewhere("甲", "server"); a.NET.saveSoon({ s: "old" }); hide(a.page); await tick();
  assert.strictEqual(slots().length, 1); assert.strictEqual(of(idOf("甲")), "server");
  const b = await tab(); assert.strictEqual(b.back, null); assert.strictEqual(slots().length, 0); assert.strictEqual(of(idOf("甲")), "server");
});
test("補送途中再關頁：那格還在", async () => {
  const a = await fresh(); await closeStuck(a, "new");
  T.hold = 1; const p = tab(); await tick(); assert.strictEqual(slots().length, 1); T.gates[T.gates.length - 1](false); await p;
});
test("補送撞到別人先寫：重讀伺服器的", async () => {
  const a = await fresh(); await closeStuck(a, "old");
  T.hold = 1; const p = tab(); await tick(); elsewhere("甲", "server"); T.gates[T.gates.length - 1](false); const b = await p;
  assert.strictEqual(b.back, "conflict"); assert.strictEqual(of(idOf("甲")), "server"); assert.strictEqual(slots().length, 0);
});
test("剛讀到伺服器的、畫面還沒換：不寫（舊資料不能配新的底）", async () => {
  const a = await fresh(); elsewhere("甲", "server"); T.hold = 1; a.NET.saveSoon({ s: "stale" }); await a.NET.loadSave(); close(a.page); assert.strictEqual(slots().length, 0);
  a.NET.dropPending(); await tick();
});
test("看得見的時候又改、離線、關掉：寫的是最新的", async () => {
  const a = await fresh(); T.hold = 1; a.NET.saveSoon({ s: "h1" }); hide(a.page); await tick(); a.page.hidden = false; T.gates[0](true); await tick();
  T.hold = 1; a.NET.saveSoon({ s: "h2" }); close(a.page); await tick();
  const b = await tab(); assert.strictEqual(b.back.s, "h2");
});
test("登出、換人、登入過期：清掉", async () => {
  let a = await fresh(); await closeStuck(a, "new"); await a.NET.logout(); assert.strictEqual(slots().length, 0);
  a = await fresh(); await closeStuck(a, "new"); await tab("乙"); assert.strictEqual(slots().length, 0);
  a = await fresh(); await closeStuck(a, "new"); T.user = null; T.watchers.forEach(f => f(null)); assert.strictEqual(slots().length, 0);
});
// 開館時沒登入（登入沒了、或共用電腦）：restore 回 null，本機那格不動
async function bootSignedOut() {
  T.user = null; fakePage();
  const NET = H.make()({ target: "emulator" }); nets.push(NET);
  assert.strictEqual(await NET.restore(), null); assert.strictEqual(slots().length, 1);
}
test("沒登入開館、同壹個人再登入：自己沒送的還補得上", async () => {
  const a = await fresh(); await closeStuck(a, "new"); await bootSignedOut();
  const b = await tab(); assert.strictEqual(b.back.s, "new"); assert.strictEqual(of(idOf("甲")), "new"); assert.strictEqual(slots().length, 0);
});
test("沒登入開館、換別人登入：前壹個人的不送到他身上，清掉", async () => {
  const a = await fresh(); await closeStuck(a, "new"); await bootSignedOut();
  const b = await tab("乙"); assert.strictEqual(b.back, null); assert.strictEqual(T.docs[idOf("乙")], undefined); assert.strictEqual(of(idOf("甲")), "v1"); assert.strictEqual(slots().length, 0);
});
test("版本不一樣、太舊：丟掉", async () => {
  const { judge, textHash } = await import("../../web/src/core/save_stash.js");
  const server = { rev: 3, hash: textHash("a"), v: 3, need: 1 }, slot = { data: "b", base: 3, baseHash: textHash("a"), sent: [], v: 3, need: 1, at: 1000 };
  assert.strictEqual(judge(slot, server, 2000), "send");
  for (const o of [{ v: 2 }, { need: 0 }, { at: -8 * 864e5 }, { base: 2 }, { baseHash: "x" }, { data: 5 }]) assert.strictEqual(judge({ ...slot, ...o }, server, 2000), "drop", JSON.stringify(o));
});
test("localStorage 丟錯：跟沒有一樣", async () => {
  const a = await fresh(), old = globalThis.localStorage;
  globalThis.localStorage = new Proxy({}, { get() { throw new Error("no"); } });
  try { a.NET.saveSoon({ s: "x" }); close(a.page); await tick(); assert.strictEqual(of(idOf("甲")), "x"); await tab(); } finally { globalThis.localStorage = old; }
});
test("登入時：讀到以後先問有沒有可以補的", () => {
  const s = fs.readFileSync(path.join(__dirname, "..", "..", "web", "src", "panels", "ui_login.js"), "utf8");
  assert.match(s, /await needGate\(r\.data\);[^\n]*\n\s*let back = await NET\.recover\(\);/);
});
test("切到背景、還活著的分頁那格被新分頁拿去補：新的那份在，舊分頁之後撞版本、不蓋掉", async () => {
  const a = await fresh(); T.hold = 1; a.NET.saveSoon({ s: "new" }); hide(a.page); await tick();
  const b = await tab(); assert.strictEqual(b.back.s, "new"); b.NET.saveSoon({ s: "b2" }); await b.NET.flush();
  T.gates[0](false); await tick(); assert.strictEqual(of(idOf("甲")), "b2", "舊的那次交易撞版本");
});
test("從上一頁回來的舊頁面（bfcache）：補過以後它再存會撞版本，不蓋", async () => {
  const a = await fresh(); await closeStuck(a, "new"); await tab(); a.page.hidden = false;
  a.NET.dropPending(); a.NET.saveSoon({ s: "back" }); const out = await a.NET.flush(); assert.strictEqual(out.conflict, true); assert.strictEqual(of(idOf("甲")), "new");
});
