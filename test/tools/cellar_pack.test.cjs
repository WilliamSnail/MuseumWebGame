// 地下常設房（content/cellar/maps → shared/cellar/scene_maps.js，決定 0207）：有沒有跟上、每間走不走得通
const assert = require("assert"), fs = require("fs"), path = require("path");
const { maps, poolSource, scenes, source } = require("../../tools/content/pack/cellar_pack.cjs");
const G = require("../load_shared.cjs").load(), B = G.NUM.cellarBoard;
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.message); } };
T("打包有跟上", () => assert.strictEqual(fs.readFileSync(path.join(__dirname, "..", "..", "shared", "cellar", "scene_maps.js"), "utf8").replace(/\r/g, ""), source(maps()), "跑 node tools/content/pack/cellar_pack.cjs"));
T("常設場景：打包有跟上、每場都過檢查、寫在哪張底圖上", () => { assert.strictEqual(fs.readFileSync(path.join(__dirname, "..", "..", "shared", "cellar", "scene_pool.js"), "utf8").replace(/\r/g, ""), poolSource(scenes()), "跑 node tools/content/pack/cellar_pack.cjs"); for (const sc of Object.values(scenes())) { assert.deepStrictEqual(JSON.parse(JSON.stringify(G.scCheck(sc))), [], sc.id); assert.ok(G.SCENE_MAPS[sc.base] && G.SCENE_MAPS[sc.base].floor === sc.floor, sc.id + " 的 base 要是那層的底圖"); } });
for (const [id, m] of Object.entries(maps())) T(id, () => {
  assert.ok(m.map.length === B.h && m.map.every(r => r.length === B.w && /^[.~#=%]+$/.test(r)), `map 要 ${B.h} 排、每排 ${B.w} 個字，只用 . ~ # = %`);
  assert.ok(m.high.length === B.h && m.high.every(r => r.length === B.w && /^[0-2]+$/.test(r)), "high 的大小不對"); assert.ok(m.floor >= 1 && m.floor <= 5 && m.name, "floor、name 要寫");
  assert.ok(m.foes.length >= 3 && m.puts.length >= 3, "foes、puts 至少各三個"); assert.ok((m.entry || []).length >= 3, "entry（樓梯口）至少三格：帽架這類東西放那裡，每週輪到哪間都在");
  for (const start of m.starts) {
    const s = G.bdNew({ map: m.map, high: m.high, lamps: m.lamps, start, players: [{ id: "x", san: 9, skills: {} }], crew: [] }), ok = new Set(G.bdReach(s, s.units[0]).map(p => p.x + "," + p.y).concat([start.join()]));
    m.foes.concat(m.puts, [m.goal], m.lamps, m.entry).forEach(p => assert.ok(ok.has(p.join()), `從樓梯口 ${start} 走不到 ${p}`)); m.foes.forEach(p => assert.ok(Math.abs(p[0] - start[0]) + Math.abs(p[1] - start[1]) >= 3, `怪物 ${p} 離樓梯口 ${start} 太近`));
  }
});
T("擺設：圖都有、只放在柱子上或最裡面那排（不擋路）", () => { for (const [id, m] of Object.entries(G.SCENE_MAPS)) for (const [k, x, y] of m.decor || []) { assert.ok(G.SCENE_ART[k], id + " 沒有「" + k + "」"); assert.ok(m.map[y][x] === "#" || y === 0, id + " 的 " + k + " 擺在走道中間"); } });
console.log(`地下常設房：${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
