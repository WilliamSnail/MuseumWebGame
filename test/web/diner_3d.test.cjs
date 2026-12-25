// 餐車的立體檯面和刷卡（web/src/rooms/casino/casino_diner_3d.js）：真的跑那支程式，只有網頁元件和顯示卡是假的，時間自己往前推。
// 要擋住的：伺服器還沒回就先演成功、失敗還把食物放上去、跳過以後卡住、買很多次東西越積越多、付好了以後卡還擋在前面。
const { test } = require("node:test"), assert = require("node:assert"), { registerHooks } = require("node:module");
class El {
  constructor(tag, w = 0, h = 0) { Object.assign(this, { tag, clientWidth: w, clientHeight: h, kids: [], parentNode: null, cls: new Set(), said: [] }); }
  get classList() { return { add: c => this.cls.add(c), remove: c => this.cls.delete(c) }; } get isConnected() { return !!this.parentNode; }
  prepend(x) { x.remove(); x.parentNode = this; this.kids.unshift(x); } remove() { if (this.parentNode) this.parentNode.kids = this.parentNode.kids.filter(x => x !== this); this.parentNode = null; }
  getContext() { const el = this; return new Proxy({}, { get: (_, k) => k === "fillText" ? t => el.said.push(t) : k === "fillRect" ? () => { el.said = []; } : /Gradient$/.test(k) ? () => ({ addColorStop() {} }) : k === "measureText" ? () => ({ width: 10 }) : () => {}, set: () => true }); }
}
const canvases = [], doc = { hidden: false, on: {}, createElement: t => { const e = new El(t); if (t === "canvas") canvases.push(e); return e; }, addEventListener(k, f) { this.on[k] = f; }, removeEventListener(k) { delete this.on[k]; }, documentElement: { classList: { contains: () => false }, dataset: {} } };
let jobs = [], gpu = true, still = false, now = 0;
const stage = { canvas: new El("canvas"), ren: { info: { memory: {} }, render(s) { this.scene = s; } }, view: null, w: 0, h: 0, lost: false, size(w, h) { stage.w = w; stage.h = h; }, kick() {}, stopJobs() { jobs.forEach(j => j.done()); jobs = []; }, run: (sec, fn) => new Promise(done => jobs.push({ sec, fn, done, t: 0 })) };
Object.assign(globalThis, { fakeStage: () => stage, fakeGpu: () => gpu, fakeStill: () => still, fetch: async () => ({ ok: false }), Image: class { set src(_) { queueMicrotask(() => this.onerror()); } }, ResizeObserver: class { observe() {} unobserve() {} disconnect() {} } });
registerHooks({ load(url, ctx, next) { const r = next(url, ctx), end = f => url.endsWith(f); if (!/\/web\/src\//.test(url)) return r; let s = String(r.source).replaceAll("import.meta.env.BASE_URL", '"/"');
  if (end("/fx/gl_stage.js")) s = s.replace('newStage("table")', "globalThis.fakeStage()"); if (end("/fx/gl_ok.js")) s = s.replace(/export const gpuOk = .*/, "export const gpuOk = () => globalThis.fakeGpu();"); if (end("/core/ui_dom.js")) s = s.replace(/export const stillMotion = .*/, "export const stillMotion = () => globalThis.fakeStill();"); return { ...r, source: s }; } });
const breathe = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
// 往前推幾秒
const pass = async sec => { for (let left = sec; left > 1e-6; left -= 0.02) { now += 0.02; for (const j of [...jobs]) { j.t = Math.min(1, j.t + 0.02 / j.sec); j.fn(j.t, j.t); if (j.t >= 1) { jobs = jobs.filter(x => x !== j); j.done(); } } await breathe(); } };
let X; const open = async (w = 858, h = 238) => { if (!X) { X = await import("../../web/src/rooms/casino/casino_diner_3d.js"); globalThis.document = doc; } jobs = []; still = false; doc.hidden = false; const host = new El("div", w, h), it = await X.dinerStage(host); return { host, it }; };
const reply = () => { let ok; return { p: new Promise(r => { ok = r; }), ok: v => ok(v) }; }, spoke = () => canvases.filter(c => c.width === 512 && c.height === 304).at(-1).said.join(" ");
const until = async (p, max = 6) => { let done = false, v; p.then(x => { done = true; v = x; }); const t = now; while (!done && now - t < max) await pass(0.02); assert.ok(done, "演不完"); return [v, now - t]; };

test("沒有顯示卡：回 null，畫面檔用平面的", async () => { const { it } = await open(); it.end(); gpu = false; assert.strictEqual(await X.dinerStage(new El("div", 800, 200)), null); gpu = true; });
test("伺服器還沒回：停著等，不先說付好了、托盤不變；回了才付好", async () => {
  const { it } = await open(); it.show(null); const r = reply(), p = it.pay("chicken", 100, r.p); await pass(3);
  assert.ok(it.peek().busy && it.peek().card, "卡要停在刷卡機上"); assert.strictEqual(it.peek().on, null); assert.match(spoke(), /請稍候 100/);
  r.ok(true); const [v] = await until(p); assert.strictEqual(v, true); assert.strictEqual(it.peek().on, "chicken"); assert.match(spoke(), /付好了 100/); assert.strictEqual(it.peek().card, false, "付好了以後卡要收走，不能擋到螢幕");
});
test("感應的時候卡靠在按鍵上，不蓋到螢幕（電腦、手機都是）", async () => {
  for (const [w, h] of [[858, 238], [640, 190], [329, 150]]) { const { it } = await open(w, h), r = reply(), p = it.pay("chicken", 100, r.p); let min = 99; for (let i = 0; i < 60; i++) { await pass(0.03); if (it.peek().card) min = Math.min(min, it.peek().gap); } r.ok(true); await until(p); assert.ok(min > -h * 0.02, `${w}×${h}：卡蓋住螢幕 ${-min} 點`); }
});
test("失敗、連線斷掉：卡收回去，托盤還是原來那樣", async () => {
  const { it } = await open(); it.show("tea"); for (const bad of [Promise.resolve(false), Promise.reject(new Error("斷線"))]) { const [v] = await until(it.pay("sushi", 50, bad)); assert.strictEqual(v, false); assert.deepStrictEqual([it.peek().on, it.peek().card, it.peek().busy], ["tea", false, false]); assert.doesNotMatch(spoke(), /付好了/); }
});
test("當天第一次 1.5 秒內，之後 0.7 秒內", async () => {
  X = X || null; const { it } = await open(); const RealDate = Date; globalThis.Date = class extends RealDate { toDateString() { return "明天"; } };
  try { const [, a] = await until(it.pay("tea", 45, Promise.resolve(true))), [, b] = await until(it.pay("tea", 45, Promise.resolve(true))); assert.ok(a > 1 && a <= 1.5, `第一次 ${a}`); assert.ok(b <= 0.7, `之後 ${b}`); } finally { globalThis.Date = RealDate; }
});
test("點一下跳過：伺服器回了就馬上是結果；還沒回，等到了直接給", async () => {
  const { it } = await open(); it.show(null); const p = it.pay("feast", 500, Promise.resolve(true)); it.skip(); assert.ok((await until(p))[1] < 0.1); assert.strictEqual(it.peek().on, "feast");
  const r = reply(), q = it.pay("juice", 2500, r.p); await pass(0.1); it.skip(); await pass(1); assert.strictEqual(it.peek().on, "feast", "還沒回不能先放上去"); r.ok(true); assert.ok((await until(q))[1] < 0.1); assert.strictEqual(it.peek().on, "juice");
});
test("分頁切走、畫布被別桌拿走、減少動態：不會卡住", async () => {
  const { it, host } = await open(); let p = it.pay("tea", 45, Promise.resolve(true)); await pass(0.1); doc.hidden = true; doc.on.visibilitychange(); assert.ok((await until(p))[1] < 0.1); doc.hidden = false;
  p = it.pay("chicken", 100, Promise.resolve(true)); await pass(0.1); stage.stopJobs(); stage.view = null; assert.ok((await until(p))[1] < 0.2); it.move(host); assert.ok(stage.view, "回來要拿得回畫布");
  still = true; assert.ok((await until(it.pay("sushi", 50, Promise.resolve(true))))[1] < 0.1); assert.strictEqual(it.peek().on, "sushi");
});
test("整頁重畫換了框：畫布搬過去，正在刷的不會斷", async () => {
  const { it, host } = await open(); const p = it.pay("admiral", 2000000, Promise.resolve(true)); await pass(0.2); const neu = new El("div", 858, 238); it.move(neu); assert.ok(neu.kids.includes(it.canvas) && !host.kids.length && neu.cls.has("gl") && !host.cls.has("gl"));
  assert.strictEqual((await until(p))[0], true); assert.match(spoke(), /200 萬/);
});
test("連買二十次：場上的東西和畫布不會越來越多", async () => {
  const { it } = await open(), count = () => { let n = 0; stage.view.draw(stage.ren); stage.ren.scene.traverse(() => n++); return n; }; const ids = ["chicken", "tea", "sushi", "feast", "juice", "admiral", "ticket1", "ticket11"];
  for (const id of ids) { const p = it.pay(id, 1, Promise.resolve(true)); it.skip(); await until(p); } const a = [count(), canvases.length, it.peek().foods]; assert.strictEqual(a[2], 8);
  for (let i = 0; i < 20; i++) await until(it.pay(ids[i % 8], 1, Promise.resolve(true))); assert.deepStrictEqual([count(), canvases.length, it.peek().foods], a); assert.strictEqual(jobs.length, 0, "停著不能還在畫");
});
