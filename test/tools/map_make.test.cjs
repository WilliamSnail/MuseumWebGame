// 排地下草圖的工具（tools/content/scene/map_make.mjs）：挑出來的每張都過底圖檢查、外形挖掉的沒有東西、同一個種子排出同一張、機關放得進去
const assert = require("node:assert"), path = require("path"), { pathToFileURL } = require("url");
const at = f => import(pathToFileURL(path.join(__dirname, "..", "..", f)).href); let n = 0; const ok = (t, f) => { f(); n++; console.log("  ✓ " + t); };
(async () => {
  const M = await at("tools/content/scene/map_make.mjs"), C = await at("tools/content/scene/map_check.mjs"), S = await at("shared/cellar/scene.js"), small = { tries: 5, turns: 120, pick: 1, seed: 5 };
  for (const shape of ["L", "ring", "twin"]) { const { out } = M.makeMaps({ ...small, floor: 2, shape }); ok(shape + "：過底圖檢查，挖掉的格子是空的", () => { assert.equal(out.length, 1); const m = out[0].m; assert.deepEqual(C.mapErrors(m), []); assert.ok(m.cut.length > 0); for (const [x, y] of m.cut) { assert.equal(m.map[y][x], "#"); assert.ok(![...m.foes, ...m.puts, ...m.entry, m.start].some(p => p[0] === x && p[1] === y)); } }); }
  for (const machine of Object.keys(M.MACHINES)) { const { out } = M.makeMaps({ ...small, floor: 3, shape: "rect", machine }); ok("機關 " + machine + "：放得進去", () => { assert.equal(out.length, 1); const k = out[0].m.machine; assert.ok(k.kind === machine && (k.area || k.solid).length); for (const [x, y] of k.area || []) assert.equal(out[0].m.map[y][x], "."); for (const [x, y] of k.lever || []) assert.equal(out[0].m.map[y][x], "#"); }); }
  ok("同一個種子排出同一張", () => { const a = M.makeMaps({ ...small, floor: 1, shape: "T" }), b = M.makeMaps({ ...small, floor: 1, shape: "T" }); assert.deepEqual(a.out[0].m, b.out[0].m); });
  ok("套上場景：字和過法不動，格式過", () => { const sc = JSON.parse(require("fs").readFileSync(path.join(__dirname, "../../content/cellar/scenes/r-1a.json"), "utf8")), was = sc.base, x = M.makeMaps({ ...small, floor: 1, shape: "L" }).out[0], d = M.dress(sc, x); assert.deepEqual(S.scCheck(d), []); assert.deepEqual(d.ways, sc.ways); assert.deepEqual(d.put[0].at, x.m.foes[0]); assert.equal(sc.base, was); });
  console.log(`map_make：${n} 過、0 失敗`);
})().catch(e => { console.error(e); process.exit(1); });
