// 下注的籌碼怎麼掉（web/src/rooms/casino/casino_chip_fall.js）：停在對的位置、不拖、不穿過下面那枚；物理套件不進遊戲
const fs = require("fs"), path = require("path"), assert = require("assert"), read = f => fs.readFileSync(path.join(__dirname, "..", "..", f), "utf8");
(async () => {
  const { fallAt, fallSec, slot } = await import("../../web/src/rooms/casino/casino_chip_fall.js"), THICK = +read("web/src/rooms/casino/casino_chip_3d.js").match(/THICK = ([\d.]+)/)[1];
  for (let n = 0; n < 8; n++) { // 超過幾種就從頭輪
    const sec = fallSec(n); assert.ok(sec > 0.3 && sec <= 0.6, `第 ${n} 種 ${sec} 秒`);
    assert.deepEqual(fallAt(n, sec + 1).map(v => v || 0), [0, 0, 0, 0, 0, 0, 1], "最後一定停在對的位置");
    let up = 0, last = fallAt(n, 0)[2]; assert.ok(last > 1.4, "從上面掉下來");
    for (let t = 0; t <= sec; t += 1 / 120) {
      const p = fallAt(n, t); assert.ok(p.every(Number.isFinite)); assert.ok(Math.abs(Math.hypot(...p.slice(3)) - 1) < 1e-6, "轉的角度要是對的，不然籌碼會變形");
      assert.ok(p[2] > -THICK * 0.2, "不穿過下面那枚"); if (p[2] > last + 0.01) up++; last = p[2];
    }
    assert.ok(up > 0, `第 ${n} 種要彈一下`);
  }
  for (let i = 0; i < 40; i++) { const [x, y, a] = slot(i); assert.ok(Math.abs(x) <= 0.08 && Math.abs(y) <= 0.08 && a >= 0 && a <= 6); assert.deepEqual(slot(i), [x, y, a]); }
  const table = read("web/src/rooms/casino/blackjack_table_3d.js"); assert.equal((table.match(/= slot\(i\)/g) || []).length, 2, "掉下來的和擺好的用同一個歪法，停下來才不會跳一下");
  assert.ok(!/rapier|cannon|ammo/i.test(read("package.json")), "物理套件只在 tools/dev/chip_fall_bake.cjs 用，不進遊戲");
  console.log("chip_fall ok");
})().catch(e => { console.error(e); process.exit(1); });
