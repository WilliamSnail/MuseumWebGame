// 地下的立體寶箱（board_chest.js）：打開以前三種一模一樣、蓋子掀起來才說裡面是什麼、開過就一直開著、離開會釋放
const fs = require("fs"), path = require("path"), assert = require("assert"), ROOT = path.join(__dirname, "..", ".."), read = f => fs.readFileSync(path.join(ROOT, f), "utf8");
const any = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : any()), apply: () => any(), set: () => true }); // 畫布的假筆：只要不出錯，畫什麼不管
global.document = { createElement: () => ({ width: 1, height: 1, getContext: () => any() }) };
const KINDS = ["good", "odd", "bad"];
let n = 0; const T = async (name, f) => { await f(); n++; console.log("  ✓ " + name); };
(async () => {
  const { LID, LOCK, lidAt, lockAt, makeChest, YAW } = await import("../../web/src/rooms/cellar/board_chest.js");
  // 看得到的全部抄下來：位置、角度、大小、亮不亮
  const look = g => { const out = []; const go = (o, on) => { const v = on && o.visible; if (v && o !== g) out.push([o.position.toArray(), o.rotation.toArray().slice(0, 3), o.scale.toArray(), o.material ? o.material.opacity : 1].flat().map(x => Math.round(x * 1e5) / 1e5)); o.children.forEach(c => go(c, v)); }; go(g, true); return JSON.stringify(out); };
  // 假的時鐘：演到第幾秒就停
  const clock = (stop = 99) => { const st = { t: 0, max: 0, run(sec, fn, ease = x => x) { st.max = Math.max(st.max, sec); const left = stop - st.t; for (let k = 1; k <= 20; k++) { const t = k / 20; if (t * sec > left + 1e-9) return new Promise(() => {}); fn(ease(t), t); } st.t += sec; return Promise.resolve(); } }; return st; };
  const at = async (kind, sec, o = {}) => { const g = makeChest(); g.userData.chest.open(Object.assign({ st: clock(sec), kind }, o)); for (let i = 0; i < 12; i++) await null; return g; };
  await T("關著的時候三種一模一樣，縫裡透光的也是", () => { for (const seep of [false, true]) { const l = KINDS.map(k => { const g = makeChest(); g.userData.chest.seep(seep); g.userData.chest.rest(false, k); return look(g); }); assert.strictEqual(l[0], l[1]); assert.strictEqual(l[0], l[2]); } });
  await T("掛鎖掉下來那段也一模一樣，發出的聲音也一樣", async () => { for (const s of [0.1, 0.25, LOCK - 0.01]) { const l = []; for (const k of KINDS) { const heard = []; l.push(look(await at(k, s, { snd: x => heard.push(x) })) + heard); } assert.strictEqual(l[0], l[1]); assert.strictEqual(l[0], l[2]); } });
  await T("掛鎖一掉，三種就不一樣", async () => { const l = []; for (const k of KINDS) l.push(look(await at(k, LOCK + 0.3))); assert.strictEqual(new Set(l).size, 3); });
  await T("蓋子：從關到開，怪的中間停一下，都不會往下穿", () => { for (const k of KINDS) { assert.strictEqual(lidAt(k, 0), 0); assert.strictEqual(lidAt(k, 1), 1); for (let t = 0; t <= 1; t += 0.02) assert.ok(lidAt(k, t) >= -1e-9 && lidAt(k, t) < 1.15, k + t); } assert.ok(Math.abs(lidAt("odd", 0.3) - lidAt("odd", 0.41)) < 1e-9); assert.ok(LID.odd > LID.good && LID.good > LID.bad); });
  await T("掛鎖最後在箱子前面的地上，不會掉到地板下面", () => { const [x, y, z] = lockAt(1); assert.ok(z > 0.1 && y === 0 && x > 0); });
  await T("裡面是什麼，蓋子掀起來才說，而且只說一次", async () => { for (const k of KINDS) { let said = 0; const then = () => said++; await at(k, LOCK, { then }); assert.strictEqual(said, 0, k + " 太早說"); said = 0; await at(k, 99, { then }); assert.strictEqual(said, 1, k); } });
  await T("開過就開著：重整回來跟演完一樣；再開一次不會重演", async () => { for (const k of KINDS) { const g = await at(k, 99), c = g.userData.chest; for (let i = 0; i < 40; i++) await null; assert.ok(c.opened && !c.busy); const g2 = makeChest(); g2.userData.chest.rest(true, k); assert.strictEqual(look(g), look(g2), k); const st = clock(); let said = 0; await c.open({ st, kind: k, then: () => said++ }); assert.ok(st.t === 0 && said === 1); } });
  await T("地圖轉多少，箱子就轉多少", () => { const g = makeChest(); g.userData.chest.face(1.2); assert.ok(Math.abs(g.children[0].rotation.y - 1.2 - YAW) < 1e-9); });
  await T("每一段最多 1.2 秒（決定 0207）", async () => { for (const k of KINDS) { const st = clock(), g = makeChest(); await g.userData.chest.open({ st, kind: k, gold: true }); assert.ok(st.max <= 1.2, k + st.max); } });
  await T("沒有要透光就沒有光；要透光的時候慢慢一明一暗，打開就收掉", async () => {
    const g = makeChest(), c = g.userData.chest, lit = () => { let v = 0; g.traverseVisible(o => { if (o.isMesh && o.material.transparent && o.material.map) v += o.material.opacity; }); return v; }, off = lit(); c.breathe(1.6, 1); assert.strictEqual(lit(), off, "沒有要透光，不會自己亮");
    c.seep(true); const full = lit(); assert.ok(full > off); c.breathe(1.65, 1); const low = lit(); assert.ok(low < full && low > off, "暗的時候也看得到"); c.breathe(1.65, 0); assert.ok(Math.abs(lit() - full) < 1e-6, "停手以後停在亮的"); c.seep(false); assert.ok(Math.abs(lit() - off) < 1e-6);
  });
  await T("場景有接上：先不重畫、蓋子掀起來才換上面的回合和理智、跟著地圖轉、沒有另外加燈", () => {
    const ui = read("web/src/rooms/cellar/board_ui.js"), view = read("web/src/rooms/cellar/board_view.js"), fx = read("web/src/rooms/cellar/board_fx.js"), box = read("web/src/rooms/cellar/board_chest.js");
    assert.ok(ui.includes("}, box.found)) return;") && ui.includes('if (box.found) snd("chime")') && !ui.includes("X.parcel.roam"), "金光、叮壹聲看 found，不比字"); assert.ok(ui.includes('if (!who) boxNote = box.say || "";') && (ui.match(/boxNote = /g) || []).length === 3, "隊友開的箱子不留給我的「看懂了」那張卡");
    assert.ok(/read\(ev, who, box\); draw\(\)/.test(ui) && (ui.match(/if \(!shut\(\)\) draw\(\)/g) || []).length === 2); assert.ok(/box\.face\(T\.a\)/.test(view) && view.includes("thingAt.forEach(standThing)")); assert.ok(fx.includes('e.t === "see") await unbox(')); assert.ok(!/(Point|Spot|Directional)Light/.test(box));
  });
  console.log(`board_chest.test：${n} 過，0 沒過`);
})().catch(e => { console.error(e); process.exit(1); });
