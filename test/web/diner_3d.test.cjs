// 餐車的立體檯面和刷卡（web/src/rooms/casino/casino_diner_3d.js）：真的跑那支程式，只有網頁元件和顯示卡是假的，時間自己往前推。
// 要擋住的：伺服器還沒回就先演成功、失敗還把食物放上去、跳過以後卡住、買很多次東西越積越多、付好了以後卡還擋在前面。
const { test } = require("node:test"), assert = require("node:assert"), { El, F, canvases, doc, pass, stage } = require("./fake_gl.cjs");
let X; const open = async (w = 858, h = 238) => { if (!X) { X = await import("../../web/src/rooms/casino/casino_diner_3d.js"); globalThis.document = doc; } F.jobs = []; F.still = false; doc.hidden = false; const host = new El("div", w, h), it = await X.dinerStage(host); return { host, it }; };
const reply = () => { let ok; return { p: new Promise(r => { ok = r; }), ok: v => ok(v) }; }, spoke = () => canvases.filter(c => c.width === 512 && c.height === 304).at(-1).said.join(" ");
const until = async (p, max = 6) => { let done = false, v; p.then(x => { done = true; v = x; }); const t = F.now; while (!done && F.now - t < max) await pass(0.02); assert.ok(done, "演不完"); return [v, F.now - t]; };

test("沒有顯示卡：回 null，畫面檔用平面的", async () => { const { it } = await open(); it.end(); F.gpu = false; assert.strictEqual(await X.dinerStage(new El("div", 800, 200)), null); F.gpu = true; });
test("伺服器還沒回：停著等，不先說付好了、托盤不變；回了才付好", async () => {
  const { it } = await open(); it.show(null); const r = reply(), p = it.pay("chicken", 100, r.p); await pass(3);
  assert.ok(it.peek().busy && it.peek().card, "卡要停在刷卡機上"); assert.strictEqual(it.peek().on, null); assert.match(spoke(), /請稍候 100/);
  r.ok(true); const [v] = await until(p); assert.strictEqual(v, true); assert.strictEqual(it.peek().on, "chicken"); assert.match(spoke(), /付好了 100/); assert.strictEqual(it.peek().card, false, "付好了以後卡要收走，不能擋到螢幕");
});
test("感應的時候卡靠在按鍵上，不蓋到螢幕（電腦、手機都是）", async () => {
  for (const [w, h] of [[858, 238], [640, 190], [329, 150]]) { const { it } = await open(w, h), r = reply(), p = it.pay("chicken", 100, r.p); let min = 99; for (let i = 0; i < 60; i++) { await pass(0.03); if (it.peek().card) min = Math.min(min, it.peek().gap); } r.ok(true); await until(p); assert.ok(min > -h * 0.02, `${w}×${h}：卡蓋住螢幕 ${-min} 點`); }
});
test("貴的刷卡有排場：100 萬起黑金卡 2.5 秒內，1,000 萬起再拋起來 4 秒內；買第二次照樣演完", async () => {
  const { it } = await open(), ring = "ticket1"; for (const [price, min, max] of [[999999, 0.4, 1.5], [1000000, 2, 2.5], [9999999, 2, 2.5], [10000000, 3.2, 4], [10000000, 3.2, 4]]) {
    let paid = 0, black = false, dark = 0; const p = it.pay(ring, price, Promise.resolve(true), () => paid++); let end = false; p.then(() => { end = true; }); const t = F.now; while (!end && F.now - t < 6) { await pass(0.02); const k = it.peek(); black = black || k.black; dark = Math.max(dark, k.dim); }
    const s = F.now - t; assert.ok(s >= min && s <= max, `${price}：${s} 秒`); assert.strictEqual(black, price >= 1e6, `${price}：黑金卡`); assert.strictEqual(dark > 3, price >= 1e7, `${price}：燈暗下來`); assert.strictEqual(paid, 1);
    const k = it.peek(); assert.deepStrictEqual([k.on, k.card, k.black, k.dim, k.pad], [ring, false, false, 0, price >= 1e7], "演完要收乾淨、燈要亮回來"); assert.strictEqual(F.jobs.length, 0);
  }
});
test("黑金卡耍的時候：不蓋到螢幕、不出框（電腦、手機都是）", async () => {
  for (const [w, h] of [[858, 238], [871, 172], [329, 150], [314, 150], [329, 92]]) for (const price of [2e6, 2e8]) { const { it } = await open(w, h), r = reply(), p = it.pay("admiral", price, r.p); let cover = 0, top = 99; for (let i = 0; i < 130; i++) { await pass(0.02); const k = it.peek(); if (k.card) { cover = Math.max(cover, k.cover); top = Math.min(top, k.top); } } r.ok(true); await until(p); assert.ok(cover < 0.03, `${w}×${h} ${price}：蓋住螢幕 ${Math.round(cover * 100)}%`); assert.ok(top >= 0, `${w}×${h} ${price}：出框 ${-top} 點`); }
});
test("貴的沒付成、中途跳過：黑金卡收掉，燈照舊，托盤不變", async () => {
  const { it } = await open(); it.show("tea"); let paid = 0; assert.strictEqual((await until(it.pay("admiral", 2e8, Promise.resolve(false), () => paid++)))[0], false); let k = it.peek(); assert.deepStrictEqual([k.on, k.card, k.black, k.dim, k.pad, paid], ["tea", false, false, 0, false, 0]);
  const p = it.pay("admiral", 2e8, Promise.resolve(true)); await pass(2.6); it.skip(); assert.ok((await until(p))[1] < 0.1); k = it.peek(); assert.deepStrictEqual([k.on, k.card, k.black, k.dim], ["admiral", false, false, 0]); it.show("tea"); assert.strictEqual(it.peek().pad, false);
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
  F.still = true; assert.ok((await until(it.pay("sushi", 50, Promise.resolve(true))))[1] < 0.1); assert.strictEqual(it.peek().on, "sushi");
});
test("整頁重畫換了框：畫布搬過去，正在刷的不會斷", async () => {
  const { it, host } = await open(); const p = it.pay("admiral", 2000000, Promise.resolve(true)); await pass(0.2); const neu = new El("div", 858, 238); it.move(neu); assert.ok(neu.kids.includes(it.canvas) && !host.kids.length && neu.cls.has("gl") && !host.cls.has("gl"));
  assert.strictEqual((await until(p))[0], true); assert.match(spoke(), /200 萬/);
});
test("連買二十次：場上的東西和畫布不會越來越多", async () => {
  const { it } = await open(), count = () => { let n = 0; stage.view.draw(stage.ren); stage.ren.scene.traverse(() => n++); return n; }; const ids = ["chicken", "tea", "sushi", "feast", "juice", "admiral", "ticket1", "ticket11"];
  for (const id of ids) { const p = it.pay(id, 1, Promise.resolve(true)); it.skip(); await until(p); } const a = [count(), canvases.length, it.peek().foods]; assert.strictEqual(a[2], 8);
  for (let i = 0; i < 20; i++) await until(it.pay(ids[i % 8], 1, Promise.resolve(true))); assert.deepStrictEqual([count(), canvases.length, it.peek().foods], a); assert.strictEqual(F.jobs.length, 0, "停著不能還在畫");
});
