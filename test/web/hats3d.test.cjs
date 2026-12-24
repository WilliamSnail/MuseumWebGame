// 地下的舊帽子變立體（board_hats.js）：每個招都有動作、事件有接上、最多 1.2 秒、離開會釋放
const fs = require("fs"), path = require("path"), assert = require("assert"), ROOT = path.join(__dirname, "..", ".."), read = f => fs.readFileSync(path.join(ROOT, f), "utf8");
const hats = read("web/src/rooms/cellar/board_hats.js"), fx = read("web/src/rooms/cellar/board_fx.js"), art = read("web/src/rooms/cellar/board_art.js"), view = read("web/src/rooms/cellar/board_view.js"), crew = read("shared/cellar/crew.js");
let n = 0; const T = (name, f) => { f(); n++; console.log("  ✓ " + name); };
// 帽子給的招（crew.js 的 CREW_HAT 欄位）→ 演哪個。加新的招要一起加動作
const ACT = { cap: "cap", rally: "rally", tentacle: "big", lamp: "lamp", encore: "encore", reroll: "reroll", seeds: "seeds" };
T("每種招都有動作，也有接到事件", () => { for (const [k, a] of Object.entries(ACT)) { assert.ok(new RegExp(`[{ ]${k}: `).test(crew), "crew.js 沒有這個招了：" + k); assert.ok(new RegExp(`async ${a}\\(`).test(hats), "HAT_ACT 少了 " + a); assert.ok(fx.includes(`act("${a}"`), "board_fx.js 沒有演 " + a); } });
T("一個特效最多 1.2 秒（決定 0207）", () => { for (const m of hats.matchAll(/st\.run\(([^,]+),/g)) for (const v of m[1].match(/\d+(\.\d+)?/g)) assert.ok(+v <= 1.2, m[1] + " 太久"); });
T("用完會釋放：形狀和貼圖離開時丟掉，加到場上的在自己那段收", () => { assert.ok(/dropHat = h => \{ h\.tex\.dispose\(\); if \(h\.body\) \{ h\.body\.dispose\(\); h\.edge\.dispose\(\)/.test(hats)); assert.ok(art.includes("capT.forEach(dropHat)")); for (const m of hats.matchAll(/ {2}async (\w+)\([\s\S]*?\n {2}\},/g)) if (/dome\(|bits\(|props\.add\(/.test(m[0])) assert.ok(/\.free\(\)|freeAll\(/.test(m[0]), m[1] + " 沒有收"); });
T("觸手接在氣氛動畫上：停手就停，不自己一直畫", () => { assert.ok(/st\.live\(\(t, k\) => \{\s*sway\(t, k\)/.test(view)); assert.ok(!/requestAnimationFrame|setInterval/.test(hats)); });
console.log(`hats3d.test：${n} 過，0 沒過`);
