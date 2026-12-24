// 空畫框的作用（shared/cellar/board.js 的 bdCover、bdFramed；規劃 docs/規劃/玩法/地下擺設的作用.md）
const assert = require("assert");
const G = require("../load_shared.cjs").load();
const B = G.NUM.cellarBoard, JS = x => JSON.parse(JSON.stringify(x));
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 3).join("\n    ")); } };
const KINDS = ["tall", "oval", "wide"], flat = () => Array.from({ length: B.h }, () => ".".repeat(B.w)), put = (map, x, y, ch) => { map[y] = map[y].slice(0, x) + ch + map[y].slice(x + 1); return map; };
const pepe = (id, owner) => Object.assign(G.crewUnit({ key: id, pick: { 稀有度: "稀有", 心情: "俄國8+9", 顏色: "橘", 帽子: "沒有", 姿勢: "站著" } }), { id, owner });
// 框掛在 (3,2) 的柱子上，框前面是 (3,3)；牠站 (2,3)，佩佩站 (1,3)，往右撞就撞到框前面
function mk(o = {}) {
  const s = G.bdNew(Object.assign({ map: put(flat(), 3, 2, "#"), decor: [["oval", 3, 2]], lamps: [[3, 5]], start: [3, 7], things: [], foes: [{ id: "f", foe: "f1b", hard: 1, x: 2, y: 3 }], ways: [{ kind: "push", ok: true, no: true }], players: [{ id: "me", san: 50, skills: {} }], crew: [pepe("p1", "me")], seed: 5 }, o));
  const u = G.bdGet(s, "p1"); u.x = 1; u.y = 3; s.mode = "turn"; s.round = 1; s.planned = true; return s;
}
const aim = f => { f.intent = { k: "stare", cells: [[0, 1]], n: 0, san: 1 }; }, bump = s => { const r = G.bdAct(s, "me", "p1", { k: "shove", to: "f" }); assert.ok(r.ok, r.why); return r.ev.filter(e => e.t === "frame"); }, look = s => G.bdOptions(s, "me", "p1").find(x => x.k === "shove");
// 再撞壹次：擺回原本的地方
const again = s => { const u = G.bdGet(s, "p1"), f = G.bdGet(s, "f"); u.bumped = false; u.x = 1; u.y = 3; f.x = 2; f.y = 3; };

T("框前面：掛在柱子上的框，正下方那壹格；柱子以外的、下面走不進去的、別種擺設都不算", () => {
  KINDS.forEach(k => assert.deepStrictEqual(JS(mk({ decor: [[k, 3, 2]] }).front), [[3, 3]], k)); assert.ok(!("front" in mk({ decor: [] }))); assert.ok(!mk({ decor: [["oval", 4, 0]] }).front, "不在柱子上");
  assert.ok(!mk({ decor: [["chair", 3, 2]] }).front); assert.ok(!mk({ map: put(put(flat(), 3, 2, "#"), 3, 3, "#") }).front, "下面是柱子"); assert.ok(!mk({ map: put(flat(), 3, 7, "#"), decor: [["oval", 3, 7]], start: [0, 7] }).front, "最下面那排");
  const s = mk(); assert.strictEqual(G.bdCover(s, 3, 3), "frame"); assert.strictEqual(G.bdCover(s, 3, 4), ""); assert.ok(G.bdFrameOn(s, "oval", 3, 2)); assert.ok(!G.bdFrameOn(s, "chair", 3, 2)); assert.ok(!G.bdFrameOn(s, "oval", 5, 5));
});
T("場景自己放了同壹張圖：那壹種框沒有作用，別種照樣有", () => {
  const map = put(put(flat(), 3, 2, "#"), 5, 2, "#"), s = mk({ map, decor: [["oval", 3, 2], ["wide", 5, 2]], things: [{ id: "t", x: 0, y: 0, name: "畫框", art: "oval" }] });
  assert.deepStrictEqual(JS(s.front), [[5, 3]]); assert.ok(!G.bdFrameOn(s, "oval", 3, 2)); assert.ok(G.bdFrameOn(s, "wide", 5, 2));
});
T("站在框前面：兩格以外的牠找不到；走到旁邊就找得到", () => {
  for (let seed = 1; seed < 40; seed++) for (const foe of Object.keys(G.BD_FOES)) {
    const s = mk({ seed, crew: [pepe("p1", "me")], foes: [{ id: "f", foe, hard: 2, x: 3, y: 7 }], start: [0, 0] }), y = G.bdGet(s, "you"), f = G.bdGet(s, "f"); y.x = 3; y.y = 3; G.bdGet(s, "p1").gone = true; s.mode = "walk"; s.planned = 0; G.bdAlarm(s, []);
    if (G.bdDist(f, y) > 1) assert.ok(!(f.intent && f.intent.cells && f.intent.k !== "ring" && G.bdDanger(s).some(d => d.x === 3 && d.y === 3)), foe + " 隔著兩格以上還瞄得到");
  }
  const s = mk(); assert.ok(G.bdHid(s, { x: 3, y: 3 }, { x: 3, y: 5 })); assert.ok(!G.bdHid(s, { x: 3, y: 3 }, { x: 3, y: 4 }));
});
T("躲在框前面，紅線照樣打得到：危險的格子有列，牠出手也真的扣（隔兩格以上、貼在旁邊都壹樣）", () => {
  const plain = Object.assign(G.crewUnit({ key: "p1", pick: { 稀有度: "稀有", 心情: "開心", 顏色: "綠", 帽子: "沒有", 姿勢: "站著" } }), { id: "p1", owner: "me" }); // 橘的會擋掉第壹下，換壹隻不會擋的
  for (const [who, dy] of [["you", 1], ["p1", 1], ["you", 3], ["p1", 3]]) {
    const run = front => { const s = mk({ crew: [plain], foes: [{ id: "f", foe: "f1b", hard: 1, x: 3, y: 3 + dy }] }), u = G.bdGet(s, who), f = G.bdGet(s, "f"); if (!front) delete s.front; u.x = 3; u.y = 3; f.intent = { k: "line", cells: Array.from({ length: dy }, (_, i) => [0, -1 - i]), n: 1, san: 0 };
      const red = G.bdDanger(s).find(d => d.x === 3 && d.y === 3), was = u.hp; assert.ok(red && red.n === 1, who + " 站的那格沒有紅線"); const r = G.bdEnd(s, "me"); assert.ok(r.ok !== false); return was - u.hp; };
    assert.strictEqual(run(true), 1, who + " 躲在框前面沒有被打到"); assert.strictEqual(run(false), 1);
  }
});
T("牠亮了招再撞過去：那壹招沒了，下壹回合照樣動；預告先說；每隻只有壹次", () => {
  const s = mk(), f = G.bdGet(s, "f"); aim(f); assert.strictEqual(look(s).frame, "on"); assert.ok(f.intent, "看預告不能動到真的"); assert.deepStrictEqual(JS(look(s).at), [3, 3], "預告說得出是哪壹格"); assert.deepStrictEqual(JS(bump(s)), [{ t: "frame", id: "f", at: [3, 3] }]);
  assert.strictEqual(f.x, 3); assert.strictEqual(f.intent, null); assert.ok(f.draped && !f.still); G.bdPlan(s, []); assert.ok(f.intent, "下壹回合照樣亮招");
  again(s); aim(f); assert.strictEqual(look(s).frame, "used"); assert.ok(!look(s).at); assert.strictEqual(bump(s).length, 0); assert.ok(f.intent, "第二次沒有用");
  const m = mk(), g = G.bdGet(m, "f"); g.mark = { to: "you", at: 3, san: 2 }; assert.strictEqual(bump(m).length, 1); assert.strictEqual(g.mark, null); assert.ok(g.draped, "只有記帳也算");
});
T("還沒亮招就撞：沒有效果，也不會用掉", () => {
  const s = mk(), f = G.bdGet(s, "f"); assert.strictEqual(look(s).frame, "off"); assert.deepStrictEqual(JS(bump(s)), [{ t: "frame", id: "f", at: [3, 3], off: true }]); assert.ok(!f.draped && !f.still);
  again(s); aim(f); assert.strictEqual(look(s).frame, "on"); bump(s); assert.strictEqual(f.intent, null);
});
T("跟白布算同壹次：蓋過白布的，撞到框前面就沒有用", () => {
  const s = mk(), f = G.bdGet(s, "f"); f.draped = true; aim(f); assert.strictEqual(look(s).frame, "used"); bump(s); assert.ok(f.intent);
});
T("框前面打過蠟：滑過去也算，照樣壹路滑到底", () => {
  const map = put(put(flat(), 3, 2, "#"), 3, 3, "="), s = mk({ map }), f = G.bdGet(s, "f"); aim(f); assert.strictEqual(bump(s).length, 1); assert.strictEqual(f.intent, null); assert.strictEqual(f.x, 4);
});
T("存成 JSON 再讀回來壹樣；更新以前開的場沒有這壹欄，也不會壞", () => {
  const s = mk(), z = JS(s); [s, z].forEach(q => { aim(G.bdGet(q, "f")); bump(q); }); assert.deepStrictEqual(JS(s), z);
  const old = mk(); delete old.front; aim(G.bdGet(old, "f")); assert.strictEqual(look(old).frame, ""); assert.strictEqual(bump(old).length, 0); /* 撞到別的地方，用過了也不寫 */ const w = mk({ decor: [] }); G.bdGet(w, "f").draped = true; assert.strictEqual(look(w).frame, ""); assert.ok(G.bdGet(old, "f").intent); assert.strictEqual(G.bdHid(old, { x: 3, y: 3 }, { x: 3, y: 6 }), false);
});
T("試走的程式會去站，旅客不會特地去", () => {
  const gain = npc => { const s = mk({ foes: [{ id: "f", foe: "f1b", hard: 1, x: 6, y: 7 }] }), y = G.bdGet(s, "you"); if (npc) s.players[0].npc = "x"; y.x = 3; y.y = 3; const on = G.aiScore(s, "push", "me"); delete s.front; return on - G.aiScore(s, "push", "me"); }; assert.ok(gain(false) > 0); assert.strictEqual(gain(true), 0);
});
T("B3 每壹張底圖都有框；每天換擺法、左右對調以後也對得上，走得進去", () => {
  const maps = Object.keys(G.SCENE_MAPS).filter(k => G.SCENE_MAPS[k].floor === 3 && !G.SCENE_MAPS[k].fixed); assert.ok(maps.length);
  for (const k of maps) for (let i = 0; i < 24; i++) {
    const sc = G.scDaily(G.SCENE_FLOORS[3], G.addDays("2026-12-24", i), k), s = G.scOpen(sc, { players: [{ id: "me", san: 50, skills: {} }], crew: [] }); assert.strictEqual(sc.base, k); assert.ok((s.front || []).length, k);
    s.front.forEach(([x, y]) => { assert.ok(!G.bdBlocked(s, x, y), k); assert.ok(s.decor.some(d => KINDS.includes(d[0]) && d[1] === x && d[2] === y - 1), k); });
  }
});
T("教的那句手機壹行放得下", () => { assert.ok([...G.bdTip("frame")].length <= 22); KINDS.forEach(k => assert.strictEqual(G.BD_TEXT.what.decor[k], "空畫框")); });
console.log(`空畫框的作用：${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
