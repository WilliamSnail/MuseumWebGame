// 有新版本時多快會知道（web/src/core/update_watch.js）：打開就問、沒問到會再試、睡醒第壹下就問
const assert = require("assert");
(async () => {
  const { updateWatch, EVERY, AGAIN, TICK, RETRY } = await import("../../web/src/core/update_watch.js");
  const setup = answers => { const s = { t: 1e6, asks: 0, found: 0, timers: [] }; const w = updateWatch({ ask: async () => { s.asks++; const a = answers.length > 1 ? answers.shift() : answers[0]; if (a === "斷線") throw new Error("offline"); return a; }, found: () => { s.found++; }, now: () => s.t, setT: (f, ms) => s.timers.push([f, ms]) }); return Object.assign(s, { w, fire: async () => { const [f, ms] = s.timers.shift(); s.t += ms; await f(); await null; await null; return ms; } }); };
  { const s = setup([true]); await s.w.start(); assert.deepStrictEqual([s.asks, s.found], [1, 1], "網頁打開就問，有新版馬上說"); }
  { const s = setup([null, "斷線", true]); await s.w.start(); assert.strictEqual(s.found, 0); const a = await s.fire(), b = await s.fire(); assert.deepStrictEqual([a, b, s.found], [RETRY[0], RETRY[1], 1], "沒問到就再試，不等下壹個三分鐘"); assert(a + b <= 10000, "十秒內試三次"); }
  { const s = setup([null]); await s.w.start(); for (let i = 0; i < 8; i++) { await s.fire(); assert.strictEqual(s.timers.length, 1, "壹次只排壹個"); } assert.strictEqual(s.timers[0][1], RETRY[RETRY.length - 1], "壹直沒網路：最多壹分鐘問壹次"); await s.w.poke(); assert.strictEqual(s.timers.length, 1, "切回來多問壹次，也不會越排越多"); }
  { const s = setup([false]); await s.w.start(); await s.w.tick(); await s.w.poke(); assert.strictEqual(s.asks, 1, "剛問過不重問"); s.t += AGAIN + 1; await s.w.tick(); assert.strictEqual(s.asks, 1); await s.w.poke(); assert.strictEqual(s.asks, 2, "切回來：過了壹下就再問"); s.t += 8 * 3600 * 1000; await s.w.tick(); assert.strictEqual(s.asks, 3, "電腦睡了壹晚，醒來第壹下就問"); }
  { const s = setup([false, true]); await s.w.start(); let waited = 0; while (!s.found) { s.t += TICK; waited += TICK; await s.w.tick(); } assert(waited <= EVERY + TICK, "開著不動，三分多鐘內會知道"); }
  { let go; const p = new Promise(r => { go = r; }); let n = 0; const w = updateWatch({ ask: () => { n++; return p; }, found() {}, now: () => 1 }); const a = w.start(); w.poke(); w.poke(); go(false); await a; assert.strictEqual(n, 1, "還在問的時候不重複問"); }
  console.log("update_watch ok");
})().catch(e => { console.error(e); process.exit(1); });
