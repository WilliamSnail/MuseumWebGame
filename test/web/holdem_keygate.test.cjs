// 德州：下注鍵剛出現就按不算，過了 0.6 秒照算；輪到自己中途重畫不重算（12-27）
const assert = require("assert");
(async () => {
  const { keyGate, guardKeys } = await import("../../web/src/rooms/casino/holdem_keygate.js");
  const real = Date.now; let now = 1000; Date.now = () => now;
  const st = {}, mine = { legal: {} }, other = { legal: null };
  let sent = 0;
  // 跟畫面壹樣：每次重畫做壹排新的鈕；擋住了 click 就傳不到鈕上
  const draw = v => {
    keyGate(st, v);
    const node = { classList: { contains: c => c === "blackjack-acts" }, addEventListener: (t, f, capture) => { assert.strictEqual(capture, true); node.stop = f; } };
    guardKeys(st, [null, node]);
    return () => { let stopped = false; node.stop({ stopPropagation: () => { stopped = true; } }); if (!stopped) sent++; };
  };
  draw(other);
  let press = draw(mine); press(); assert.strictEqual(sent, 0, "剛出現就按不送");
  now += 400; press = draw(mine); press(); assert.strictEqual(sent, 0, "還沒到 0.6 秒");
  now += 250; press(); assert.strictEqual(sent, 1, "過了 0.6 秒照送");
  now += 100; press = draw(mine); press(); assert.strictEqual(sent, 2, "中途重畫不重算");
  draw(other); press = draw(mine); press(); assert.strictEqual(sent, 2, "下壹次輪到我重新算");
  Date.now = real;
  console.log("5 passed, 0 failed（下注鍵防按錯）");
})().catch(e => { console.error(e); process.exit(1); });
