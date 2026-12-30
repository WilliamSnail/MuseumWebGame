// 德州送動作的帳（web/src/rooms/casino/holdem_send.js）：回答很晚才到、壹直不到、到的時候已經離桌，畫面都不能卡住，也不能把舊桌子畫回來（12-25）。
const { test } = require("node:test"), assert = require("node:assert");
const mod = import("../../web/src/rooms/casino/holdem_send.js");
const L = { check: false, call: 20000, minTo: 40000, maxTo: 400000 };
// 桌上的樣子：at 是「第幾手.第幾個動作」；mine 輪到我
const view = (at, mine) => ({ at, phase: "play", level: { bb: 10000 }, legal: mine ? L : null, seats: [{ uid: "me", me: true, st: "in", stack: 380000 }] });
const table = v => ({ pid: "p1", view: v, busy: false, sending: "", job: null });

test("回答壹直沒回來，桌上已經往下打、又輪到我：要解鎖，不然時間到就被蓋牌", async () => {
  const { startSend, sendPassed } = await mod, st = table(view("12.5", true)); startSend(st, "12.5");
  assert.deepEqual([st.busy, st.sending], [true, "yes"], "剛送出去：鎖著");
  assert.equal(sendPassed(st, view("12.5", true)), false, "還是同壹次輪到我（重新拿畫面）：繼續等");
  assert.equal(sendPassed(st, view("12.8", true)), true, "又輪到我了");
  assert.equal(sendPassed(st, view("12.6", false)), true, "已經換別人了：那筆有做到");
  assert.equal(sendPassed(st, view("13.2", true)), true, "下壹手");
  assert.equal(sendPassed(table(view("12.5", true)), view("12.8", true)), false, "沒有在送的時候不用管");
});
test("坐下還在送：還沒輪到我就繼續等；輪到我了就解鎖", async () => {
  const { startSend, sendPassed } = await mod, st = table(null); startSend(st);
  assert.deepEqual([st.busy, st.sending], [true, ""], "不是打牌的動作：不寫「還在送」");
  assert.equal(sendPassed(st, view("12.6", false)), false); assert.equal(sendPassed(st, view("12.6", true)), true);
});
test("舊的回答晚到：不能把新動作的鎖打開", async () => {
  const { startSend, endSend, sendBack } = await mod, st = table(view("12.5", true)), old = startSend(st, "12.5");
  endSend(st); st.view = view("12.8", true); const now = startSend(st, "12.8");
  assert.equal(sendBack(st, old), "late"); assert.deepEqual([st.busy, st.sending, st.job === now], [true, "yes", true], "新的那筆還在送");
  assert.equal(sendBack(st, now), ""); assert.deepEqual([st.busy, st.sending, st.job], [false, "", null]);
});
test("送的時候離桌或換到別桌：那個回答整個不理，也不動到新桌子的鎖", async () => {
  const { startSend, endSend, sendBack } = await mod, st = table(view("12.5", true)), old = startSend(st, "12.5");
  endSend(st); st.pid = null; assert.equal(sendBack(st, old), "gone", "離桌了");
  st.pid = "p2"; const now = startSend(st); assert.equal(sendBack(st, old), "gone", "換桌了"); assert.deepEqual([st.busy, st.job === now], [true, true]);
});
test("留在原地的那句話：沒有回答才寫「沒送出去」，不准的寫原因，做到了就不寫", async () => {
  const { unsentOf } = await mod, v = view("12.5", true), say = r => unsentOf(v, "12.5", "call", "", r);
  assert.deepEqual(say(null), { at: "12.5", text: "沒送出去，再按壹次「跟注」" });
  assert.deepEqual(say({ ok: false, reason: "最多加到 40。" }), { at: "12.5", text: "最多加到 40。" }); assert.ok(!/沒送出去/.test(say({ ok: false }).text), "沒寫原因也不能說沒送出去");
  assert.equal(say({ ok: true }), null); assert.equal(unsentOf(view("12.8", true), "12.5", "call", "", null), null, "桌上已經往下打了"); assert.equal(unsentOf(v, "", "call", "", null), null);
});

test("做記號：沒做成（拒絕、桌子收了、桌上往下打了、重複送的）不能說「做好了」", async () => {
  const { inkSetSay } = await mod;
  assert.match(inkSetSay({ ok: true }, 10), /^做好了。10 手內/);
  for (const r of [null, undefined, { ok: false, reason: "沒有藥水了。" }, { ok: false, gone: true }, { gone: true }, { ok: false, stale: true }, { stale: true }, { ok: true, again: true }]) assert.equal(inkSetSay(r, 10), "", JSON.stringify(r));
});
