// 立體的星盤和銅門（web/src/rooms/cellar/lock_3d.js、door_3d.js）：真的跑那兩支程式，網頁元件和顯示卡是假的（fake_gl.cjs）。
// 要擋住的：連按以後停在別的角度（畫面跟線索對不上）、數字輪跟右邊的字不一樣、演到一半重畫還繼續動、開開關關東西越積越多。
const { test } = require("node:test"), assert = require("node:assert"), { El, F, doc, pass, stage } = require("./fake_gl.cjs");
const TURN = 36 * Math.PI / 180, LAP = Math.PI * 2, face = r => ((Math.round(r / TURN) % 10) + 10) % 10;
let X; const load = async () => { if (!X) { F.pictures = true; X = await import("../../web/src/rooms/cellar/lock_3d.js"); globalThis.document = doc; await X.locksReady(); } F.jobs = []; F.still = false; doc.hidden = false; return X; };
const box = () => new El("div", 404, 396), shut = { notes: [true, true, true], digits: [0, 0, 0], state: "locked" };
const drums = () => { const got = []; stage.view.draw(stage.ren); stage.ren.scene.traverse(o => { if (o.geometry && o.geometry.attributes.position && o.geometry.attributes.position.count === 122) got.push(o.rotation.x); }); return got; };

test("星盤：連按很快，最後停的角度跟規則算的壹樣", async () => {
  const { dialStage } = await load(), d = dialStage(box()); d.set([0, 90, 270], false); let a = [0, 90, 270];
  for (const [r, dir] of [[0, 1], [0, 1], [1, -1], [2, 1], [0, -1], [0, 1], [0, 1]]) { const m = r < 2 ? [r, r + 1] : [r]; a = a.map((v, i) => v + (m.includes(i) ? dir * 90 : 0)); d.turn(a, m); await pass(0.06); }
  await pass(1); assert.deepStrictEqual(d.peek().ang, a); assert.strictEqual(F.jobs.length, 0, "停著不能還在畫");
});
test("星盤：沒對上彈回原位；打開以後停在打開的樣子；演到一半重新擺好就停", async () => {
  const { dialStage } = await load(), d = dialStage(box()); d.set([90, 0, 180], false); d.bad(); await pass(1); assert.deepStrictEqual([d.peek().ang, d.peek().open], [[90, 0, 180], 0]);
  d.won(); await pass(3); assert.deepStrictEqual([d.peek().open, d.peek().glad], [1, true]);
  d.set([0, 0, 0], false); d.won(); await pass(0.8); d.set([0, 0, 0], false); await pass(3); assert.deepStrictEqual([d.peek().open, d.peek().glad], [0, false], "擺好以後不能又自己打開");
});
test("銅門：數字輪轉到的跟右邊的字壹樣，往上往下都是走近的那邊", async () => {
  const { doorStage } = await load(), d = doorStage(box()); d.set(shut); const n = [0, 0, 0];
  for (const [i, dir] of [[0, -1], [0, -1], [1, 1], [2, -1], [2, 1], [2, 1], [0, 1], [0, 1], [0, 1]]) { n[i] = (n[i] + dir + 10) % 10; d.roll(i, n[i], dir); await pass(0.05); }
  await pass(1); assert.deepStrictEqual(drums().map(face), n);
  d.set(shut); d.roll(1, 9, -1); await pass(1); assert.ok(Math.abs(drums()[1] + TURN) < 1e-6, "0 減壹是往回轉壹格到 9，不是轉將近壹圈"); assert.ok(drums().every(r => Math.abs(r) < LAP * 2));
});
test("銅門：答錯門還關著，答對門開到底；動畫減量直接是結果", async () => {
  const { doorStage } = await load(), d = doorStage(box()); d.set(shut); d.bad(); await pass(1); assert.deepStrictEqual([d.peek().state, d.peek().swing], ["locked", 0]);
  d.open(); await pass(0.5); assert.strictEqual(d.peek().swing, 0, "門把和門閂先動，門還沒動"); await pass(2); assert.ok(d.peek().swing > 1.3);
  d.set(shut); F.still = true; d.open(); assert.ok(d.peek().swing > 1.3); assert.strictEqual(F.jobs.length, 0);
});
test("換框、關掉、輪流開三十次：畫布跟著走，東西不會越來越多", async () => {
  const { dialStage, doorStage } = await load(), count = () => { let n = 0; stage.view.draw(stage.ren); stage.ren.scene.traverse(() => n++); return n; };
  const a = box(), b = box(), d = dialStage(a); dialStage(b); assert.ok(!a.kids.length && b.kids.includes(stage.canvas) && !a.cls.has("gl") && b.cls.has("gl")); const was = count();
  for (let i = 0; i < 30; i++) { const o = doorStage(box()); o.set(shut); o.open(); await pass(0.1); o.end(); assert.strictEqual(stage.view, null); const e = dialStage(b); e.set([0, 0, 0], true); e.end(); assert.ok(!b.cls.has("gl")); }
  d.move(b); assert.strictEqual(count(), was); assert.strictEqual(F.jobs.length, 0);
});
