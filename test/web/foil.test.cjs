// 閃卡（web/src/core/ui_foil.js）：稀有以上才有；壹次只亮壹張；放開手指就暗；減少動態不動；傾斜手機的中間和手抖
const assert = require("assert");
(async () => {
  let frame = null; const ls = {};
  class El { constructor(up) { this.up = up; this.isConnected = true; this.v = {}; const c = this.c = new Set(); this.classList = { add: x => c.add(x), remove: x => c.delete(x), contains: x => c.has(x) }; this.style = { setProperty: (k, v) => { this.v[k] = v; }, removeProperty: k => { delete this.v[k]; } }; }
    closest() { return this.up || null; } getBoundingClientRect() { return { left: 100, top: 100, width: 100, height: 200 }; } }
  global.Element = El; global.matchMedia = () => ({ matches: true }); /* 裝置設了「減少動態」：照演（12-27） */ global.requestAnimationFrame = f => { frame = f; return 1; };
  global.document = { body: new El(), documentElement: { addEventListener: (k, f) => { ls["html:" + k] = f; } }, addEventListener: (k, f) => { ls[k] = f; } };
  const { isFoil, foilOf, tiltSpot } = await import("../../web/src/core/ui_foil.js");
  assert.deepEqual(["普通", "失敗作", "修復品", "稀有", "超稀有", "傳說級稀有", "不可名狀"].map(isFoil), [false, false, false, true, true, true, true]); assert.equal(foilOf("普通"), ""); assert.equal(foilOf("稀有"), " foil");

  const run = () => { const f = frame; frame = null; if (f) f(); }, a = new El(), b = new El(), on = e => e.c.has("foil-on");
  const move = (card, x, y) => ls.pointermove({ target: new El(card), clientX: x, clientY: y, pointerType: "mouse" });
  move(a, 150, 150); assert.ok(!on(a), "等到下壹格畫面才算"); run(); assert.ok(on(a)); assert.deepEqual(a.v, { "--fx": "0.500", "--fy": "0.250" });
  move(b, 9999, 0); run(); assert.ok(!on(a) && !Object.keys(a.v).length, "換壹張，上壹張要暗掉"); assert.deepEqual(b.v, { "--fx": "1.000", "--fy": "0.000" }, "超出去就停在邊上");
  ls.pointerup({ pointerType: "mouse" }); assert.ok(on(b), "滑鼠放開還在上面，照樣亮"); ls.pointerup({ pointerType: "touch" }); assert.ok(!on(b), "手指放開就暗");
  move(a, 150, 150); ls["html:pointerleave"](); run(); assert.ok(!on(a), "滑鼠離開網頁");
  const { drag } = await import("../../web/src/fx/fx_drag.js"), real = Object.getOwnPropertyDescriptor(drag, "active");
  move(a, 150, 150); run(); Object.defineProperty(drag, "active", { configurable: true, get: () => true }); move(a, 160, 150); assert.ok(!on(a), "拖著的時候關掉"); Object.defineProperty(drag, "active", real);
  document.body.classList.add("reduce-motion"); move(a, 150, 150); run(); assert.ok(!on(a), "減少動態：不動");

  const s = {}; assert.deepEqual(tiltSpot(s, 45, 0), [0.5, 0.5], "剛打開的角度當中間"); assert.equal(tiltSpot(s, 45.1, 0.1), null, "手抖不重畫");
  assert.ok(tiltSpot(s, 45, 12)[0] > 0.8, "往右斜，亮的地方往右"); assert.equal(tiltSpot(s, 45, 40)[0], 1); assert.deepEqual(tiltSpot(s, -170, 0), [0.5, 0.5], "翻面不亂跳");
  const t = {}; tiltSpot(t, 45, 0); for (let i = 0; i < 400; i++) tiltSpot(t, 60, 0); assert.ok(Math.abs(t.at[1] - 0.5) < 0.05, "換個姿勢拿，慢慢回到中間");
  console.log("foil ok");
})().catch(e => { console.error(e); process.exit(1); });
