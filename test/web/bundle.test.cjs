// 拆布包的立體東西（things_3d.js、things_chest.js）：布包給得到的每樣都有、都演得完、演完回到同一個樣子、光裡那一小團不會留下來
const assert = require("assert");
const any = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : any()), apply: () => any(), set: () => true }); // 畫布的假筆：只要不出錯，畫什麼不管
global.document = { createElement: () => ({ width: 1, height: 1, getContext: () => any() }) };
let n = 0; const T = (name, f) => { f(); n++; console.log("  ✓ " + name); };
(async () => {
  const { hasThing, makeThing: tool, THINGS } = await import("../../web/src/fx/things_3d.js"), { makePrize, PRIZES } = await import("../../web/src/fx/things_chest.js"), { NUM } = await import("../../shared/core/config.js"), makeThing = id => tool(id) || makePrize(id), ALL = [...THINGS, ...PRIZES], { Box3 } = await import("three");
  const each = (g, f) => { if (!g) return; g.updateMatrixWorld(true); g.traverse(f); };
  // 看得到的全部抄下來：位置、角度、大小、透明度，會變形的連每個點
  const look = o => { const out = []; [o.g, o.side].forEach(g => each(g, m => { if (m.material && m.material.transparent && m.material.opacity < 0.001) return; /* 看不見的不算 */ out.push(m.position.toArray(), m.rotation.toArray().slice(0, 3), m.scale.toArray(), m.material ? m.material.opacity : 1); if (m.geometry) out.push([...m.geometry.attributes.position.array]); })); return out.flat().map(x => { assert.ok(Number.isFinite(x), "算出不是數字的位置"); return Math.round(x * 1e4) / 1e4; }).join(); };
  T("沒有這樣東西就回 null，不會丟錯", () => { assert.strictEqual(makeThing("沒有"), null); assert.ok(!hasThing("沒有") && THINGS.length >= 3 && THINGS.every(hasThing)); });
  T("布包給得到的每樣（還有帽子的料）都有立體的，不會掉回平面的圖", () => { const order = NUM.cellarParcel.order.flat(9).map(x => x.id || x); assert.ok(order.length >= 9, "清單只有 " + order.length); for (const id of [...order, "mats"]) assert.ok(ALL.includes(id), id); });
  T("金、銀、舊銅只換材質：點的位置一模一樣", () => { const pts = id => { const o = makeThing(id), out = []; o.still(); each(o.g, m => m.geometry && out.push(m.geometry.attributes.position.count, ...m.position.toArray())); return out.join(); }; for (const k of ["chest-", "orn-"]) for (const c of ["silver", "copper"]) assert.strictEqual(pts(k + c), pts(k + "gold"), k + c); });
  T("展台：開始蓋著，演完是打開的；金幣跳起來又回到原位", () => { const o = makePrize("chest-gold"), lid = () => o.layers.back.children[1].rotation.x, coin = () => { let a; o.layers.back.traverse(m => { if (m.isInstancedMesh) a = a || [...m.instanceMatrix.array].map(x => Math.round(x * 1e4) / 1e4).join(); }); return a; }; o.act(0); assert.ok(Math.abs(lid()) < 0.01, "一開始是蓋著的"); const was = coin(); o.act(0.6); assert.ok(lid() < -1.5); assert.notStrictEqual(coin(), was); o.act(1); assert.ok(Math.abs(lid() + 2.12) < 0.02); assert.strictEqual(coin(), was); });
  T("每樣從頭演到尾都算得出來，演完停下來跟沒演過一樣", () => { for (const id of ALL) { const a = makeThing(id), b = makeThing(id); a.still(); for (let t = 0; t <= 1.0001; t += 0.05) { b.act(Math.min(1, t)); look(b); } b.still(); assert.strictEqual(look(a) === look(b), true, id); } });
  T("動作真的有動，而且不拖：一兩秒", () => { for (const id of ALL) { const o = makeThing(id); o.still(); const a = look(o); o.act(0.45); assert.ok(a !== look(o), id); assert.ok(o.sec >= 1 && o.sec <= 2.4, id); } });
  T("大小寫得對：不會比 r 大一截，也不會小一截", () => { for (const id of ALL) { const o = makeThing(id); o.still(); o.g.updateMatrixWorld(true); const b = new Box3(); each(o.g, m => { if (m.isMesh && m.castShadow) b.expandByObject(m, true); }); const far = Math.max(...b.min.toArray().slice(0, 2).map(Math.abs), ...b.max.toArray().slice(0, 2).map(Math.abs)); assert.ok(far < o.r * 1.12 && far > o.r * 0.6, id + " " + far.toFixed(2) + " / " + o.r); } });
  T("光裡那一小團：不動、一秒以內、照回來就沒有了", () => {
    const o = makeThing("torch"), tiny = o.side.children[1], at = t => { o.act(t); return tiny.material.opacity; }; let on = 0; const seen = new Set();
    for (let t = 0; t <= 1; t += 0.01) if (at(t) > 0.02) { on += 0.01 * o.sec; seen.add(tiny.position.toArray() + "|" + tiny.scale.toArray() + "|" + tiny.rotation.z); }
    assert.ok(on > 0.4 && on < 1, on.toFixed(2)); assert.strictEqual(seen.size, 1); for (let t = 0.52; t <= 1; t += 0.01) assert.strictEqual(at(t), 0); o.still(); assert.strictEqual(tiny.material.opacity, 0);
  });
  console.log(`bundle.test：${n} 過，0 沒過`);
})().catch(e => { console.error(e); process.exit(1); });
