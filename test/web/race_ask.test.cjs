// 賽馬催伺服器：同時最多一個在路上、大家輪流問（12-26，伺服器慢的時候越疊越慢）
const { test } = require("node:test"), assert = require("node:assert");
// 假的鐘：照時間順序叫，每叫一個就讓 promise 跑完
function clock() {
  let t = 0, n = 0; const q = [];
  const later = (f, ms) => q.push([t + ms, n++, f]);
  return { now: () => t, later, async to(end) { for (;;) { q.sort((a, b) => a[0] - b[0] || a[1] - b[1]); if (!q.length || q[0][0] > end) break; const [at, , f] = q.shift(); t = at; f(); for (let i = 0; i < 5; i++) await null; } t = end; } };
}
test("伺服器 10 秒才回：一個畫面同時最多一個在路上，20 秒內最多送 4 次", async () => {
  const { makeAsk, LOST_MS } = await import("../../web/src/rooms/casino/race_ask.js"), c = clock(), sent = [];
  const ask = makeAsk({ now: c.now, later: c.later, alive: () => true, send: () => { sent.push(c.now()); return new Promise(ok => c.later(ok, 10000)); } });
  ask.when(0, () => true); ask.when(700, () => true); ask.when(2500, () => true); c.later(() => ask.go(), 3000); // 三件事加「我還在看」一起來
  await c.to(20000);
  assert.ok(sent.length >= 2 && sent.length <= 4, "送了 " + sent.length + " 次"); for (let i = 1; i < sent.length; i++) assert.ok(sent[i] - sent[i - 1] >= LOST_MS, "上一個還沒當作掉就又送：" + sent);
});
test("回來了但還沒換：隔 1.5、3、6 秒再問，最多 6 次；送失敗也算回來", async () => {
  const { makeAsk, ASK_MAX } = await import("../../web/src/rooms/casino/race_ask.js"), c = clock(), sent = [];
  makeAsk({ now: c.now, later: c.later, alive: () => true, send: () => { sent.push(c.now()); return Promise.reject(new Error("斷線")); } }).when(0, () => true);
  await c.to(120000); assert.strictEqual(sent.length, ASK_MAX); assert.deepStrictEqual(sent.map((t, i) => t - (sent[i - 1] || 0)).slice(1), [1500, 3000, 6000, 6000, 6000]);
});
// n 個畫面一起看：伺服器收到、時間到了就換下一段，換了大家都收到。dead：第一個人斷線
async function hall(n, dead) {
  const { askTurn, makeAsk } = await import("../../web/src/rooms/casino/race_ask.js"), c = clock(), who = [{ uid: "npc", npc: true }, ...Array.from({ length: n }, (_, i) => ({ uid: "u" + i }))], count = [], done = []; let seg = 0; const SEG = 3400, dueOf = k => (k + 1) * SEG;
  const seats = Array.from({ length: n }, (_, i) => makeAsk({ now: c.now, later: c.later, alive: () => !(dead && i === 0), send: () => { const k = seg; count[k] = (count[k] || 0) + 1; return new Promise(ok => c.later(() => { if (seg === k && c.now() >= dueOf(k)) { seg++; done.push(c.now() - dueOf(k)); if (seg < 10) plan(); } ok(); }, 250)); } }));
  const plan = () => { const k = seg; seats.forEach((s, i) => s.when(dueOf(k), () => seg === k, askTurn(who, "u" + i))); };
  plan(); await c.to(60000); return { count, done };
}
test("8 個畫面、伺服器正常：每一段總共只問 1～2 次；第一個人斷線，下一個 1 秒內接", async () => {
  const a = await hall(8, false), b = await hall(8, true);
  for (const { count, done } of [a, b]) { assert.strictEqual(done.length, 10); assert.ok(count.every(k => k >= 1 && k <= 2), count.join()); assert.ok(Math.max(...done) <= 1000, done.join()); }
});
test("輪到第幾個：旅客不算、不在名單上的最後、最多晚 4 秒", async () => {
  const { askTurn } = await import("../../web/src/rooms/casino/race_ask.js"), who = [{ uid: "n", npc: true }, { uid: "a" }, { uid: "b" }, ...Array.from({ length: 9 }, (_, i) => ({ uid: "x" + i }))];
  assert.deepStrictEqual([askTurn(who, "a"), askTurn(who, "b"), askTurn(who, "x8"), askTurn(who, "?"), askTurn(null, "a")], [0, 600, 4000, 4000, 4000]);
});
