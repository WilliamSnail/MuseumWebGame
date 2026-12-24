// 地下的立體鴨舌帽（board_caps.js）：每頂都有自己的動作、事件有接上、貼圖和模型離開時會釋放
const fs = require("fs"), path = require("path"), assert = require("assert"), ROOT = path.join(__dirname, "..", ".."), read = f => fs.readFileSync(path.join(ROOT, f), "utf8");
const caps = read("web/src/rooms/cellar/board_caps.js"), fx = read("web/src/rooms/cellar/board_fx.js"), art = read("web/src/rooms/cellar/board_art.js"), svg = read("web/src/core/art_caps.js"), ui = read("web/src/rooms/cellar/board_ui.js");
let n = 0; const T = (name, f) => { f(); n++; console.log("  ✓ " + name); };
// 哪頂演哪幾個。快去睡覺帽在走完休息的卡片上演（napCap）
const PLAY = { 不只是帽: ["blurt"], 快去睡覺帽: [], 深刻反省帽: ["sorry"], 這是真的嗎帽: ["ask"], 大肥魚帽: ["heavy"], 關不掉帽: ["auto"], 買越多省越多帽: ["bulk"], 明年壹定帽: ["notyet", "ready"], 神山帽: ["peak", "quake"] };
T("九頂都登記了（加新的鴨舌帽要一起加動作）", () => { const names = [...svg.match(/const COLOR=\{([\s\S]*?)\};/)[1].matchAll(/([^,{}\[\]":#]+):\[/g)].map(m => m[1].trim()); assert.deepStrictEqual(names.sort(), Object.keys(PLAY).sort()); });
T("每個動作都有寫、名字沒有重複", () => { const all = Object.values(PLAY).flat(); assert.strictEqual(new Set(all).size, all.length); for (const k of all) assert.ok(new RegExp(`async ${k}\\(`).test(caps), "CAP_ACT 少了 " + k); });
T("事件有接到演出", () => { for (const k of ["ask", "auto", "sorry", "notyet", "quake", "ready", "heavy"]) assert.ok(fx.includes(`act("${k}"`), "board_fx.js 沒有演 " + k); assert.ok(/blurt: 1, bulk: 1, peak: 1.*act\(e\.k/.test(fx)); assert.ok(ui.includes("napCap(")); });
T("一個特效最多 1.2 秒（決定 0207）", () => { for (const m of caps.matchAll(/st\.run\(([\d.]+)/g)) assert.ok(+m[1] <= 1.2, m[1] + " 秒太久"); });
T("用完會釋放：貼圖在 board_art.js、加到場上的在自己那段", () => { assert.ok(art.includes("capT.forEach(dropHat)") && /dropHat = h => \{ h\.tex\.dispose\(\)/.test(fs.readFileSync(path.join(__dirname, "../../web/src/rooms/cellar/board_hats.js"), "utf8"))); const add = (caps.match(/props\.add\(/g) || []).length; assert.ok((caps.match(/freeAll\(/g) || []).length >= add); });
console.log(`caps3d.test：${n} 過，0 沒過`);
