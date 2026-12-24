// 閒置省電（web/src/core/rest.js）：沒操作 REST_MS 之後，只停無限循環的動畫；有操作就接著動。房間被框蓋住時，底下的也停（Issue 1893）
const assert = require("assert");
(async () => {
  const { restLoop, REST_MS } = await import("../../web/src/core/rest.js");
  const mk = (iterations, duration = 300, room = true) => { const target = { isConnected: true, closest: () => (room ? {} : null) }; return { target, playState: "running", effect: { target, getComputedTiming: () => ({ iterations, duration }) }, pause() { this.playState = "paused"; }, play() { this.playState = "running"; } }; };
  const loop = mk(Infinity), once = mk(1), news = mk(1, 40000), top = mk(Infinity, 300, false), all = [loop, once, news, top];
  let svgPaused = false;
  const svg = { closest: () => ({}), pauseAnimations() { svgPaused = true; }, unpauseAnimations() { svgPaused = false; }, animationsPaused: () => svgPaused, querySelector: () => ({}) };
  const ls = {}, cls = new Set();
  const doc = { getAnimations: () => all, querySelectorAll: () => [svg], addEventListener: (e, f) => { ls[e] = f; }, removeEventListener() {}, body: { classList: { add: c => cls.add(c), remove: c => cls.delete(c), contains: c => cls.has(c) } } };
  const st = () => [loop, once, news, top].map(a => (a.playState === "running" ? "動" : "停")).join("") + (svgPaused ? "停" : "動");
  let t = 0; const r = restLoop(doc, () => t);
  t = REST_MS - 1; r.check(); assert.equal(st(), "動動動動動", "還沒到時間不停");
  t = REST_MS + 1; r.check(); assert.equal(st(), "停動動停停", "無限循環的、SVG 的 animate 要停；會結束的不停"); assert.ok(cls.has("resting"));
  ls.pointerdown(); assert.equal(st(), "動動動動動", "壹操作就接著動"); assert.ok(!cls.has("resting"));
  t += 10; r.check(); assert.equal(st(), "動動動動動", "剛操作過不停");
  cls.add("nb-open"); r.check(); assert.equal(st(), "停動停動停", "蓋住：底下的停（連捲很久的跑馬燈），短的照跑，上面的框不停");
  const late = mk(Infinity); all.push(late); ls.animationstart({ target: late.target }); assert.equal(late.playState, "paused", "蓋住時才長出來的也停");
  ls.pointerdown(); assert.equal(st(), "停動停動停", "蓋住時碰一下，底下還是停著");
  t += REST_MS; r.check(); assert.equal(st(), "停動停停停", "蓋住又省電：上面的也停");
  ls.pointerdown(); assert.equal(st(), "停動停動停", "碰一下：上面的動，底下的還停著");
  cls.delete("nb-open"); r.check(); assert.equal(st(), "動動動動動", "關掉就接著動"); assert.equal(late.playState, "running");
  cls.add("nb-open"); r.check(); t += REST_MS; r.check(); cls.delete("nb-open"); r.check(); assert.equal(st(), "停動動停停", "省電中關掉框：還是省電");
  loop.target.isConnected = false; ls.pointerdown(); assert.equal(st(), "停動動動動", "已經拿掉的不要叫醒，其他的接著動");
  r.stop(); console.log("rest ok");
})().catch(e => { console.error(e); process.exit(1); });
