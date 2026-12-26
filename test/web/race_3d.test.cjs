// 佩佩賽跑的立體跑道（web/src/rooms/casino/race_3d.js）：真的跑那支程式，只有網頁元件和顯示卡是假的，時間自己往前推。
// 要擋住的：演完跟伺服器算好的不一樣、離開或切分頁以後卡住、鏡頭退太遠看不清楚、出了畫面找不到、一場一場跑下來東西越積越多。
const { test } = require("node:test"), assert = require("node:assert"), { El, F, doc, pass, stage } = require("./fake_gl.cjs");
for (const k of ["setInterval", "setTimeout"]) { const was = globalThis[k]; globalThis[k] = (...a) => was(...a).unref(); } globalThis.document = doc; // ui_core.js 會留著計時器，不放掉的話測完關不掉
let X; const open = async (w = 1180, h = 560) => { X = X || await import("../../web/src/rooms/casino/race_3d.js"); F.jobs = []; F.still = false; F.gpu = true; F.pictures = true; doc.hidden = false; const host = new El("div", w, h); return { host, it: await X.makeRace({ host }) }; };
const V = (cells, things = [], runs = []) => ({ L: 16, cells: Array.from({ length: 17 }, (_, i) => cells[i] || []), things, runs }), R = (p, from, to, carry = [], hit = null) => ({ p, roll: to - from, up: 0, from, to, carry, hit });
const until = async (p, max = 12) => { let done = false; p.then(() => { done = true; }); const t = F.now; while (!done && F.now - t < max) await pass(0.02); assert.ok(done, "演不完"); return F.now - t; }, count = () => { let n = 0; stage.view.draw(stage.ren); stage.ren.scene.traverse(() => n++); return n; };
const same = (it, v) => { const s = it.peek(); assert.deepStrictEqual(s.cells, v.cells); v.cells.forEach((c, i) => c.forEach((id, j) => { assert.ok(Math.abs(s.at[id][0] - i) < 1e-6, id + " 不在第 " + i + " 格"); if (j) assert.ok(s.at[id][1] > s.at[c[j - 1]][1] + 0.5, id + " 沒有站在別人頭上"); })); };
const A = V({ 0: [3], 1: [0, 2], 2: [1, 4] }, [{ at: 4, d: 1 }, { at: 6, d: -1 }]), B = V({ 2: [1], 3: [3], 5: [0, 2, 4] }, [], [R(4, 2, 5, [], { at: 4, d: 1 }), R(3, 0, 3), R(0, 1, 5, [2], { at: 6, d: -1 })]);

test("沒有顯示卡：回 null，畫面檔用平面的", async () => { await open(); F.gpu = false; assert.strictEqual(await X.makeRace({ host: new El("div", 300, 300) }), null); });
test("疊、抱枕、香蕉皮：演完跟算好的一樣，踩到的收掉，三隻 9 秒內", async () => { const { it } = await open(); it.set(A); same(it, A); const sec = await until(it.play(B)); same(it, B); assert.ok(sec > 3 && sec < 9, "演了 " + sec); it.free(); });
test("還沒演完，伺服器的位置就先算好的為準：跑到一半也不會跟最後的不合", async () => { const { it } = await open(); const end = { ...B, cells: V({ 2: [1], 3: [3], 5: [4, 0, 2] }).cells }; it.set(A); await until(it.play(end)); same(it, end); it.free(); });
test("分頁切走、動畫減量：馬上到最後", async () => { const { it } = await open(); doc.hidden = true; it.set(A); assert.ok(await until(it.play(B)) < 0.2); same(it, B); doc.hidden = false; F.still = true; it.set(A); assert.ok(await until(it.play(B)) < 0.2); same(it, B); it.free(); });
test("跑到一半離開、換下一版：舊的停下來，不會改到新的", async () => { const { it, host } = await open(); it.set(A); let p = it.play(B); await pass(1); const C = V({ 9: [0, 1, 2, 3, 4] }); it.set(C); await until(p); same(it, C); p = it.play(B); await pass(0.5); it.free(); await until(p); assert.ok(!stage.view && !host.kids.length); it.free(); });
test("五隻全疊、散得最開：每隻至少 40 點高，看不到的有記號", async () => {
  for (const [w, h] of [[236, 300], [251, 380], [1180, 560]]) { const { it, host } = await open(w, h); for (const v of [V({ 7: [3, 2, 0, 1, 4] }), V({ 0: [3], 5: [2], 8: [0], 11: [4], 14: [1] })]) { it.set(v); assert.ok(it.peek().high >= 40, w + "×" + h + " 只有 " + it.peek().high);
    const far = host.kids.find(k => k.className === "r3-out").kids.filter(t => t.style.visibility === "visible").map(t => t.kids[1].data); v.cells.forEach((c, i) => { if (!c.length) return; const x = it.spot(i, 0)[0]; if (x < -20 || x > w + 20) assert.ok(far.includes(i ? i + " 格" : "起點"), w + "：第 " + i + " 格看不到又沒有記號"); }); } it.free(); }
});
test("丟東西：落在那一格；跑很多場東西不會越來越多", async () => {
  const { it } = await open(); it.set(V({ 1: [0, 1, 2, 3, 4] })); await until(it.throwAt("banana", 7, "a")); assert.deepStrictEqual(it.peek().things, [7]);
  const go = async () => { it.set(A); await until(it.play(B)); it.set(V({ 14: [0], 15: [1, 2, 3, 4] })); await until(it.play(V({ 14: [0], 16: [1, 2, 3, 4] }, [], [R(1, 15, 16, [2, 3, 4])]))); await pass(4); }; await go(); const n = count(); for (let i = 0; i < 5; i++) await go(); assert.strictEqual(count(), n); assert.strictEqual(F.jobs.length, 0, "停著不能還在畫"); it.free();
});
test("加油：同票先輪流跳，停在抽到的那隻，一秒內，演完位置不變", async () => {
  const { it } = await open(); for (const [n, up, tie] of [[[2, 2, 0, 0, 0], 1, true], [[1, 1, 1, 1, 1], 0, true], [[0, 0, 3, 1, 0], 2, false], [undefined, 4, true]]) { it.set(A); const sec = await until(it.cheer({ ...A, cheered: n, up, tie })); assert.ok(sec > 0.3 && sec < 1, "演了 " + sec); same(it, A); }
  it.set(A); assert.ok(await until(it.cheer({ ...A, up: null })) < 0.1); const p = it.cheer({ ...A, cheered: [2, 2, 0, 0, 0], up: 1, tie: true }); await pass(0.2); it.set(B); await until(p); same(it, B); it.free();
});
