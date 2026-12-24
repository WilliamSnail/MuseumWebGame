// 帽子的平面圖：每頂都量過大小、畫法改了要重量；手作坊格子上的帽子看起來差不多大（core/hat_fit.js、ui_hat.js 的 HAT_EVEN）：node test/web/hat_fit.test.cjs
const assert = require("assert"), path = require("path"), fs = require("fs"), { pathToFileURL } = require("url");
const root = path.join(__dirname, "..", ".."), load = p => import(pathToFileURL(path.join(root, p)).href);
(async () => {
  const { ART } = await load("web/src/core/art.js"), { HAT_FIT, hatSig } = await load("web/src/core/hat_fit.js"), names = Object.keys(ART.parts.HATS).filter(n => n !== "沒有");
  const again = names.filter(n => !HAT_FIT[n] || HAT_FIT[n][6] !== hatSig(ART.hatOnly(n, 120)));
  assert.deepStrictEqual(again, [], `這幾頂的畫法改了（或是新的），大小要重量：node tools/assets/hat_fit.cjs`);
  const even = /HAT_EVEN = \{ w: (\d+), h: (\d+), area: (\d+) \}/.exec(fs.readFileSync(path.join(root, "web/src/core/ui_hat.js"), "utf8")).slice(1).map(Number);
  const size = names.map(n => { const [x0, y0, x1, y1, a] = HAT_FIT[n], s = Math.min(even[0] / (x1 - x0), even[1] / (y1 - y0), Math.sqrt(even[2] / a)); return [n, a * s * s]; }).sort((a, b) => a[1] - b[1]), small = size[0], big = size[size.length - 1];
  assert.ok(big[1] / small[1] <= 1.15, `格子上的帽子大小差太多：${small[0]} ${Math.round(small[1])}、${big[0]} ${Math.round(big[1])}，差 15% 以內才好；改 HAT_EVEN 的 area`);
  // 說明卡「在地下」那幾行按了演哪壹段：本事的名字要是真的，動作也要有
  const { crewPartFx, CREW_HAT } = await load("shared/cellar/crew.js"), read = f => fs.readFileSync(path.join(root, f), "utf8"), src = /FX_ACT = (\{[^}]*\})/.exec(read("web/src/rooms/workshop/workshop_hat.js"))[1], FX = new Function("return " + src)(), acts = read("web/src/rooms/cellar/board_caps.js") + read("web/src/rooms/cellar/board_hats.js"), real = new Set(Object.keys(CREW_HAT).flatMap(n => crewPartFx("帽子", n).map(t => t.name)));
  for (const [name, act] of Object.entries(FX)) { assert.ok(real.has(name), "沒有這個本事了：" + name); assert.ok(new RegExp(`async ${act}\\(`).test(acts), "沒有這個動作：" + act); }
  console.log(`hat_fit.test：${names.length} 頂 passed`);
})().catch(e => { console.log("FAIL", e.message); process.exit(1); });
