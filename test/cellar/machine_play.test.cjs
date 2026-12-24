// 地下大機關的動作：頭尾停在對的地方、時間對、落地只報一次（畫面用假的，不開瀏覽器）
const assert = require("node:assert"), path = require("path"), { pathToFileURL } = require("url");
const at = f => import(pathToFileURL(path.join(__dirname, "..", "..", f)).href); let n = 0; const ok = async (t, f) => { await f(); n++; console.log("  ✓ " + t); };
global.document = global.document || { createElement: () => ({ getContext: () => new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === "createLinearGradient" || k === "createRadialGradient" ? () => ({ addColorStop() {} }) : () => {}) }) }), addEventListener() {} };
(async () => {
  const P = await at("web/src/rooms/cellar/machine_play.js"), M = await at("web/src/rooms/cellar/board_machine.js"), { DROP } = P, end = DROP.shake + DROP.fall + DROP.back;
  await ok("拉桿：從左邊到右邊，中間超過一點再回來", () => { assert.equal(P.pullAt(0), 0); assert.ok(Math.abs(P.pullAt(1) - 1) < 1e-9); let top = 0; for (let i = 0; i <= 100; i++) top = Math.max(top, P.pullAt(i / 100)); assert.ok(top > 1.05 && top < 1.2, String(top)); });
  await ok("畫框：震的時候幾乎不動、掉的時候只往下、碰地的那刻剛好到地板、彈一小下、最後躺平", () => {
    assert.deepEqual([P.hangAt(0).up, P.hangAt(end).rope], [1, 1]); for (let s = 0; s < DROP.shake; s += 0.01) assert.ok(P.hangAt(s).up > 0.97 && P.hangAt(s).rope === 0);
    let was = 2; for (let s = DROP.shake; s < DROP.shake + DROP.fall; s += 0.01) { const u = P.hangAt(s).up; assert.ok(u <= was + 1e-9 && u > -1e-9); was = u; }
    assert.ok(P.hangAt(DROP.shake + DROP.fall - 1e-6).up < 1e-4); assert.ok(P.hangAt(DROP.shake + DROP.fall + 1e-6).down); const last = P.hangAt(end); assert.ok(Math.abs(last.up) < 1e-9 && Math.abs(last.tilt) < 1e-9 && last.down);
  });
  const log = [], st = { kick() {}, run: (sec, fn) => { log.push(["run", sec]); for (let i = 1; i <= 60; i++) fn(i / 60, i / 60); return Promise.resolve(); } }, view = { alive: new Set(), shake: () => { log.push(["shake"]); return Promise.resolve(); }, burst: p => { log.push(["burst", p.x, p.z]); return Promise.resolve(); } };
  await ok("演一次：只碰地一次、揚灰八把、繩子和影子收掉，再叫一次不會再掉", async () => {
    const g = M.makeHang(), h = P.playHang({ st, view, g, snd: k => log.push(["snd", k]) }), m = g.userData.m; let hits = 0; h.warn(true); await h.drop({ hit: () => hits++ }); await h.drop({ hit: () => hits++ });
    assert.equal(hits, 1); assert.equal(log.filter(x => x[0] === "burst").length, 8); assert.equal(log.filter(x => x[0] === "shake").length, 1); assert.deepEqual(log.filter(x => x[0] === "snd").map(x => x[1]), ["box-lock", "swing", "fall"]);
    assert.ok(!m.ropes.visible && !m.shade.visible); assert.ok(Math.abs(m.frame.position.y - 0.075) < 1e-9); assert.equal(view.alive.size, 1); h.free(); assert.equal(view.alive.size, 0);
  });
  await ok("吊著的時候慢慢晃：左右不到一度，掉下來以後不晃", async () => {
    const g = M.makeHang(), h = P.playHang({ st, view, g }), f = g.userData.m.frame, idle = [...view.alive][0]; let top = 0; for (let t = 0; t < 60; t += 0.1) { idle(t, 1); top = Math.max(top, Math.abs(f.rotation.z), Math.abs(f.rotation.x)); }
    assert.ok(top > 0.005 && top < Math.PI / 180, String(top)); await h.drop(); const z = f.rotation.z; idle(3, 1); assert.equal(f.rotation.z, z); h.free();
  });
  await ok("拉桿：扳完停在右邊，把手變暗；直接擺好的樣子跟扳完一樣", async () => {
    const a = M.makeLever(), b = M.makeLever(), c = g => { const o = []; g.traverse(m => m.isMesh && o.push(m.material.color.getHex(), m.material.emissiveIntensity || 0)); return o; }; const fresh = c(a); await P.playLever({ st, g: a }).pull(); P.playLever({ st, g: b }).rest(true); assert.deepEqual(c(a), c(b)); assert.notDeepEqual(c(a), fresh);
  });
  const { Group, Vector3 } = await import("three"), near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, a + " 不是 " + b), snd = k => log.push(["snd", k]), world = new Group();
  await ok("推車：滑到的格數剛好、一直往前、最後才慢下來；撞到的不減速", () => {
    for (const n of [1, 2, 3, 5]) for (const bump of [false, true]) { const all = P.cartSec(n, bump); near(P.cartAt(all, n, bump), n); near(P.cartAt(0, n, bump), 0); let was = -1; for (let i = 0; i <= 50; i++) { const d = P.cartAt(all * i / 50, n, bump); assert.ok(d >= was); was = d; } }
    const v = (n, b) => { const s = P.cartSec(n, b); return (P.cartAt(s, n, b) - P.cartAt(s - 0.01, n, b)) / 0.01; }; assert.ok(v(3, false) < 1 && v(3, true) > 8);
  });
  await ok("推車演一次：停在對的格子、車身擺正、輪子轉的角度照距離", async () => {
    const g = M.makeCart(); world.add(g); g.position.set(1, 0, 2); const p = P.playCart({ st, view, g, snd }); let a = 0; const real = g.userData.m.spin; g.userData.m.spin = v => { a = v; real(v); }; let hits = 0; await p.roll([-1, 0], 3, { bump: true, hit: () => hits++ });
    assert.deepEqual([g.position.x, g.position.z, g.rotation.x, g.rotation.z, hits], [-2, 2, 0, 0, 1]); near(Math.abs(a), 3 / 0.125); p.free();
  });
  await ok("書架：四個方向都倒平，木楔不見，書停在自己那格；下一座等前一座倒平才開始", async () => {
    for (const dir of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const mk = () => { const g = M.makeShelf(); world.add(g); return { g, play: P.playShelf({ st, view, g, snd }) }; }, a = mk(), b = mk(), bk = M.makeBooks(); bk.position.set(dir[0] * 2, 0, dir[1] * 2); world.add(bk); const order = [];
      await P.fallRow(st, [{ play: a.play, books: [bk], hit: () => order.push("a") }, { play: b.play, hit: () => order.push("b") }], dir);
      assert.deepEqual(order, ["a", "b"]); assert.ok(!a.g.userData.m.wedge.visible); assert.deepEqual([bk.position.x, bk.position.y, bk.position.z, bk.scale.x, bk.scale.y, bk.visible], [dir[0] * 2, 0, dir[1] * 2, 1, 1, true]);
    }
  });
  await ok("方木台：上面的四個順時針各換一格，高度不變；轉四次回到原位；第二次用完箭頭換成暗的", async () => {
    const g = M.makeDeck(); world.add(g); g.position.set(-0.5, 0, 0); g.updateWorldMatrix(true, false); const d = P.playDeck({ st, view, g, snd }), at4 = [[-1, -0.5], [0, -0.5], [0, 0.5], [-1, 0.5]], rs = at4.map(([x, z]) => { const o = new Group(); o.position.set(x, 0.1, z); return o; }), top = g.userData.m.deck.material[2], lit = top.map;
    await d.turn({ riders: rs }); rs.forEach((o, i) => { const [x, z] = at4[(i + 1) % 4]; near(o.position.x, x); near(o.position.z, z); near(o.position.y, 0.1); assert.equal(o.rotation.y, 0); }); assert.equal(top.map, lit); near(g.userData.m.deck.rotation.y, -Math.PI / 2);
    await d.turn({ riders: rs, last: true }); assert.notEqual(top.map, lit); await d.turn({ riders: rs }); await d.turn({ riders: rs }); rs.forEach((o, i) => { near(o.position.x, at4[i][0]); near(o.position.z, at4[i][1]); }); near(P.deckAt(0), 0); near(P.deckAt(1), 1); assert.ok(P.deckAt(0.18) < 0 && P.deckAt(0.18) > -0.06, "開頭只往回一點點");
  });
  // 接到場上（machine_live.js）
  const L = await at("web/src/rooms/cellar/machine_live.js"), v2 = () => ({ world: new Group(), alive: new Set(), shake: view.shake, burst: view.burst }), base = { map: Array(8).fill("......."), lamps: [] }, top = () => 0.42;
  await ok("掛畫間：拉了先變紅、框碰地才算到、演完再擺一次不會變；斷線回來直接躺在地上", async () => {
    const m = { kind: "hang", at: [2, 3], levers: [[5, 1], [1, 5]], used: 0, armed: false, down: false }, v = v2(), l = L.makeLive({ st, view: v, s: { ...base, machine: m }, top, snd }), count = v.world.children.length; assert.equal(count, 4, "兩支拉桿、畫框、後牆的矮欄杆"); assert.deepEqual(l.levers.map(q => q.at), m.levers); const rail = o => o.world.children[3].position.x; assert.ok(rail(v) > 0, "欄杆在後面那支拉桿的那壹邊");
    const s1 = { ...base, machine: { ...m, used: 1, armed: true } }, s2 = { ...base, machine: { ...m, used: 1, down: true } }, frame = v.world.children[2]; await l.play({ k: "pull" }, s1).end; l.sync(s1); let got = false; const p = l.play({ k: "drop" }, s2); p.hit.then(() => { got = true; }); await p.end; await p.hit; assert.ok(got); l.sync(s2);
    assert.ok(!frame.userData.m.shade.visible); assert.equal(v.world.children.length, count); const w = v2(), q = L.makeLive({ st, view: w, s: s2, top }); assert.equal(w.world.children[2].userData.m.frame.position.y, frame.userData.m.frame.position.y); q.free(); l.free(); assert.equal(v.world.children.length + v.alive.size + w.world.children.length + w.alive.size, 0);
  });
  await ok("推車：往前後推，車身轉過去、輪子往走的方向滾；停下來還是那個方向，再往左右推就轉回來；斷線回來也對", async () => {
    const m = { kind: "cart", at: [[2, 4], [4, 3]], now: [[2, 4], [4, 3]] }, mk = now => ({ ...base, machine: { ...m, now } }), v = v2(), l = L.makeLive({ st, view: v, s: mk(m.at), top }), g = v.world.children[0], nose = () => new Vector3(1, 0, 0).applyEuler(g.rotation).toArray().map(n => Math.round(n * 1e6) / 1e6 + 0); let a = 0, b = 0; const real = g.userData.m.spin; g.userData.m.spin = r => { a = r; real(r); };
    assert.deepEqual(nose(), [1, 0, 0]); await l.play({ k: "roll", from: [2, 4], to: [2, 2], dir: [0, -1], bump: "x" }, mk([[2, 2], [4, 3]])).end; assert.deepEqual(nose(), [0, 0, 1]); assert.deepEqual([g.rotation.x, g.rotation.z], [0, 0]); near(a, 2 / 0.125); l.sync(mk([[2, 2], [4, 3]])); assert.deepEqual(nose(), [0, 0, 1]);
    const w = v2(), q = L.makeLive({ st, view: w, s: mk([[2, 2], [4, 3]]), top }); assert.deepEqual(w.world.children.map(o => o.rotation.y), v.world.children.map(o => o.rotation.y)); assert.deepEqual(w.world.children.map(o => o.position.toArray()), v.world.children.map(o => o.position.toArray())); q.free();
    b = a; await l.play({ k: "roll", from: [2, 2], to: [3, 2], dir: [1, 0] }, mk([[3, 2], [4, 3]])).end; assert.deepEqual(nose(), [1, 0, 0]); near(b - a, 1 / 0.125); l.sync(mk(m.at)); assert.deepEqual([g.position.x, g.position.z, g.rotation.y], [-1, 0.5, 0]); l.free();
  });
  await ok("轉台：沒演直接跳到最新，提燈和它的光都到新的格子；沒換格的不動，正在演的時候不搶", async () => {
    const mk = (used, lamps) => ({ ...base, lamps, machine: { kind: "deck", at: [2, 3], levers: [[5, 2]], used } }), v = Object.assign(v2(), { spot: (x, y, up) => new Vector3(x - 3, up, y - 3.5) }), s0 = mk(0, [[4, 1], [2, 4]]), all = s0.lamps.flatMap(([x, y], n) => [[0.85, 0, 0], [0.62, 0.3, -0.28]].map(([up, dx, dz]) => { const o = new Group(); o.userData = { n, cell: [x, y, up, dx, dz] }; o.position.set(x - 3 + dx, up, y - 3.5 + dz); return o; }));
    const riders = who => who.flatMap(w => { const l = all.filter(o => o.userData.n === w.lamp); l.forEach(o => { [o.userData.cell[0], o.userData.cell[1]] = w.to; }); return l; }), where = () => all.map(o => o.position.toArray().map(n => Math.round(n * 1e6) / 1e6)), l = L.makeLive({ st, view: v, s: s0, top, riders }), was = where(), s1 = mk(1, [[4, 1], [2, 3]]);
    l.sync(s1); const jump = where(); assert.deepEqual(jump.slice(0, 2), was.slice(0, 2)); assert.deepEqual(jump.slice(2), [[-1, 0.85, -0.5], [-0.7, 0.62, -0.78]]); l.sync(s0); assert.deepEqual(where(), was); // 跳過去、跳回來
    v.world.children[1].updateWorldMatrix(true, false); const p = l.play({ k: "turn", who: [{ lamp: 1, to: [2, 3] }], last: false }, s1); l.sync(s0); await p.end; assert.deepEqual(where(), jump); l.sync(s1); assert.deepEqual(where(), jump); l.free();
  });
  await ok("書架、推車、轉台：演完跟照狀態直接擺好的一樣", async () => {
    const pose = v => { v.world.updateMatrixWorld(true); const o = []; v.world.traverse(x => { if (x.isMesh && x.visible && x.parent.visible) o.push(...x.matrixWorld.elements.map(n => Math.round(n * 1e4) / 1e4 + 0)); }); return o.sort((a, b) => a - b); };
    const a = { dir: [1, 0], cells: [[3, 3]], up: [[3, 3]] }, b = { dir: [1, 0], cells: [[5, 3], [6, 3]], up: [[5, 3], [6, 3]] };
    for (const [m0, m1, e] of [
      [{ kind: "shelf", at: [[2, 3], [4, 3]], fell: [null, null] }, { fell: [a, b] }, { k: "tip", dir: [1, 0], list: [{ at: [2, 3], ...a }, { at: [4, 3], ...b }] }],
      [{ kind: "deck", at: [2, 3], levers: [], used: 0 }, { used: 1 }, { k: "turn", who: [], last: false }],
    ]) { const s1 = { ...base, machine: { ...m0, ...m1 } }, v = v2(), l = L.makeLive({ st, view: v, s: { ...base, machine: m0 }, top }); await l.play(e, s1).end; const w = v2(); L.makeLive({ st, view: w, s: s1, top }); assert.deepEqual(pose(v), pose(w), m0.kind); l.sync(s1); assert.deepEqual(pose(v), pose(w), m0.kind + " 再擺一次"); }
    const m = { kind: "cart", at: [[2, 4], [4, 3]], now: [[2, 4], [4, 3]] }, v = v2(), l = L.makeLive({ st, view: v, s: { ...base, machine: m }, top }); await l.play({ k: "roll", from: [2, 4], to: [2, 2], dir: [0, -1], bump: "x" }, { ...base, machine: { ...m, now: [[2, 2], [4, 3]] } }).end; assert.deepEqual([v.world.children[0].position.x, v.world.children[0].position.z], [-1, -1.5]);
  });
  await ok("離開、連著擺十次：形狀和材質都有釋放，沒變就不重做書", async () => {
    const live = new Set(), seen = new Set(), watch = w => w.traverse(o => { [o.geometry, ...[o.material].flat()].filter(Boolean).forEach(x => { if (seen.has(x) || x.userData.keep) return; /* 大家共用的平面不放 */ seen.add(x); live.add(x); x.addEventListener("dispose", () => live.delete(x)); }); });
    const f = { dir: [1, 0], cells: [[3, 3], [4, 3]], up: [[3, 3], [4, 3]] }, F = { dir: [1, 0], cells: [[5, 5], [6, 5]], up: [[5, 5], [6, 5]] };
    for (const m of [{ kind: "hang", at: [2, 3], levers: [[5, 1]], used: 0 }, { kind: "deck", at: [2, 3], levers: [[5, 1]], used: 0 }, { kind: "cart", at: [[2, 4]], now: [[2, 4]] }, { kind: "shelf", at: [[2, 3], [4, 5]], fell: [f, null] }]) {
      const v = v2(), s = { ...base, machine: m }, l = L.makeLive({ st, view: v, s, top }); watch(v.world); const had = live.size, kids = [...v.world.children]; assert.ok(had > 0);
      for (let i = 0; i < 10; i++) { l.sync(JSON.parse(JSON.stringify(s))); watch(v.world); } assert.equal(live.size, had, m.kind + " 連著擺"); assert.ok(kids.every((k, i) => k === v.world.children[i]));
      if (m.kind === "shelf") for (const fell of [[f, F], [f, null], [null, null], [f, null]]) { l.sync({ ...base, machine: { ...m, fell } }); watch(v.world); if (!fell[1] && fell[0]) assert.equal(live.size, had, "書換了幾次"); }
      l.free(); assert.equal(live.size, 0, m.kind + " 離開"); assert.equal(v.world.children.length, 0);
    }
  });
  await ok("連著倒的書架：後面那座的書，等那座倒平才看得到；演完再擺一次不重做", async () => {
    const a = { dir: [1, 0], cells: [[3, 3], [4, 3]], up: [[3, 3]] }, b = { dir: [1, 0], cells: [[5, 3], [6, 3]], up: [[5, 3], [6, 3]] }, m = { kind: "shelf", at: [[2, 3], [4, 3]], fell: [null, null] }, v = v2(); let book = null, first = 0, early = 0;
    const slow = { ...st, run: (sec, fn) => { if (!book) book = v.world.children[2]; if (v.world.children[1].userData.m.wedge.visible) { first++; if (book.visible) early++; } return st.run(sec, fn); } }, l = L.makeLive({ st: slow, view: v, s: { ...base, machine: m }, top }), s1 = { ...base, machine: { ...m, fell: [a, b] } };
    await l.play({ k: "tip", dir: [1, 0], list: [{ at: [2, 3], ...a }, { at: [4, 3], ...b }] }, s1).end; assert.ok(first > 0); assert.equal(early, 0); assert.ok(book.visible); l.sync(s1); assert.equal(v.world.children[2], book); l.free();
  });
  await ok("聲音的名字都在地下的聲音表裡", () => { const src = require("fs").readFileSync(path.join(__dirname, "../../web/src/rooms/cellar/board_ui.js"), "utf8"); for (const k of new Set(log.filter(x => x[0] === "snd").map(x => x[1]))) assert.ok(new RegExp(`["\\s{]${k}"?: `).test(src), k); });
  console.log(`machine_play.test：${n} 過，0 沒過`);
})().catch(e => { console.error(e); process.exit(1); });
