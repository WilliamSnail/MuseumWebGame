// 地下的場地不是長方形（底圖有 cut）：木框沿著邊走，不缺口、不重疊；中間挖空的認得出來；左右對調、每天換擺法的時候 cut 跟著走
const assert = require("node:assert"), path = require("path"), { pathToFileURL } = require("url");
const at = f => import(pathToFileURL(path.join(__dirname, "..", "..", f)).href); let n = 0; const ok = (t, f) => { f(); n++; console.log("  ✓ " + t); };
(async () => {
  const E = await at("web/src/rooms/cellar/board_edge.js"), M = await at("tools/content/scene/map_make.mjs"), S = await at("shared/cellar/scene.js"), B = await at("shared/cellar/board.js"), C = await at("tools/content/scene/map_check.mjs"), { SCENE_MAPS } = await at("shared/cellar/scene_maps.js"), W = 7, H = 8, G = E.EDGE;
  const outOf = rows => (x, y) => x < 0 || y < 0 || x >= W || y >= H || rows[y][x] === "x";
  for (const [name, rows] of Object.entries(M.SHAPES)) ok(name + "：場地每一邊外面都有木框，高度對", () => {
    const out = outOf(rows), { at: g } = E.edgeBands({ W, H, out }), nx = 3, nz = 4; let edges = 0;
    const sub = (x, y, i, j) => g((x + 1) * nx + i, (y + 1) * nz + j);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (out(x, y)) continue;
      if (out(x, y - 1)) { edges++; let clear = true; for (let k = y - 1; k >= 0; k--) if (!out(x, k)) clear = false; for (let i = 0; i < nx; i++) assert.equal(sub(x, y - 1, i, nz - 1).h, clear ? G.BACK : G.SIDE, `${x},${y} 後面`); }
      if (out(x, y + 1)) { edges++; assert.equal(sub(x, y + 1, 1, 0).h, G.FRONT, `${x},${y} 前面`); for (let i = 0; i < nx; i++) assert.ok(sub(x, y + 1, i, 0).h <= G.SIDE); }
      for (const [d, i] of [[-1, nx - 1], [1, 0]]) if (out(x + d, y)) { edges++; for (let j = 0; j < nz; j++) assert.ok(sub(x + d, y, i, j).h >= G.SIDE, `${x},${y} 旁邊`); }
    }
    assert.ok(edges >= 30);
  });
  ok("朝玩家的邊是平的：中間沒有多出來的木塊（12-24 有過，像一排牙齒）", () => { const { at: g } = E.edgeBands({ W, H, out: outOf(M.SHAPES.rect) }); for (let i = 3; i < 3 + W * 3; i++) assert.equal(g(i, (H + 1) * 4).h, G.FRONT); });
  ok("四面圍起來的洞：只有 ring 有", () => { for (const [k, rows] of Object.entries(M.SHAPES)) assert.equal(E.pitCells(W, H, outOf(rows)).size, k === "ring" ? 6 : 0, k); });
  // 畫出來的面：每一面的四個角都是數字，面往外（看得到的那面朝外，燈才對）
  ok("畫出來的面：四個角的順序跟面朝的方向對得上", () => {
    for (const rows of Object.values(M.SHAPES)) { const all = [], q = { quad: (m, p, nor, uv, tag, tone) => all.push({ p, nor, uv, tone }) }; E.drawEdge({ W, H, out: outOf(rows), low: () => 0, ox: 0, oz: 0, F: q, TALL: q, MORE: q, MORET: q, SIDES: { L: q, R: q }, paper: (a, b, nor, u0, u1, Q) => Q.quad("wall", [[a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], 1.55, b[1]], [a[0], 1.55, a[1]]], nor, [[u0, 0], [u1, 0], [u1, 1], [u0, 1]], null, 1) });
      assert.ok(all.length > 100); for (const { p, nor, uv, tone } of all) { assert.ok(p.flat().concat(uv.flat(), tone).every(Number.isFinite)); const a = p[1].map((v, i) => v - p[0][i]), b = p[3].map((v, i) => v - p[0][i]), c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; assert.ok(c[0] * nor[0] + c[1] * nor[1] + c[2] * nor[2] > 0, JSON.stringify(p)); } }
  });
  // 斜角：兩段高牆中間那截側牆也一樣高，後牆連成一整片（12-24 美術統籌：斜著看一片一片分開站）
  ok("斜角的後牆：每一階中間都補高，左右分得清楚；長方形、T、twin、ring 沒有", () => {
    const sides = rows => { const l = E.edgeBands({ W, H, out: outOf(rows) }).list.filter(o => o.side), k = d => new Set(l.filter(o => o.side === d).map(o => Math.floor(o.x0 + 1e-6) + "," + Math.floor(o.z0 + 1e-6))); return [[...k("L")].sort().join(" "), [...k("R")].sort().join(" ")]; };
    assert.deepEqual(sides(M.SHAPES.stair), ["0,2 1,1 2,0", ""]); assert.deepEqual(sides(M.SHAPES.cut), ["0,1 1,0", "5,0 6,1"]); for (const k of ["rect", "T", "twin", "ring"]) assert.deepEqual(sides(M.SHAPES[k]), ["", ""], k);
    for (const k of ["stair", "cut", "L", "cross"]) { const { list, at: g } = E.edgeBands({ W, H, out: outOf(M.SHAPES[k]) }), tall = list.filter(o => o.tall), seen = new Set(), q = [tall[0]]; while (q.length) { const o = q.pop(); if (seen.has(o)) continue; seen.add(o); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = g(o.i + a, o.j + b); if (n && n.tall) q.push(n); } } assert.equal(seen.size, tall.length, k + " 的高牆沒有連在一起"); }
  });
  // 場景的格式
  const sc = JSON.parse(require("fs").readFileSync(path.join(__dirname, "../../content/cellar/scenes/r-1a.json"), "utf8")), x = M.makeMaps({ tries: 5, turns: 120, pick: 1, seed: 5, floor: 1, shape: "L" }).out[0], d = M.dress(sc, x), who = { players: [{ id: "a", san: 50, skills: {} }], crew: [], seed: 1 };
  ok("場景的 cut 帶到場上；長方形的不多這一欄", () => { assert.deepEqual(S.scOpen(d, who).cut, x.m.cut); assert.ok(!("cut" in S.scOpen(sc, who))); const [a, b] = x.m.cut[0], s = S.scOpen(d, who); assert.ok(B.bdCut(s, a, b) && !B.bdCut(s, 3, 7)); });
  ok("寫錯會擋：cut 那格不是 #、燈或擺設放在挖掉的格子上", () => { assert.deepEqual(S.scCheck(d), []); assert.match(S.scCheck({ ...d, cut: [[3, 7]] }).join(), /cut/); assert.match(S.scCheck({ ...d, cut: 5 }).join(), /cut/); assert.match(S.scCheck({ ...d, lamps: [x.m.cut[0]] }).join(), /挖掉/); assert.match(S.scCheck({ ...d, decor: [["chair", ...x.m.cut[0]]] }).join(), /挖掉/); });
  ok("底圖檢查也擋，存檔的寫法認得 cut", () => { const { machine, ...m } = x.m; assert.deepEqual(C.mapErrors(m), []); assert.ok(C.mapErrors({ ...m, cut: [[3, 7]] }).length); assert.ok(C.mapErrors({ ...m, decor: [["chair", ...m.cut[0]]] }).length); assert.match(C.mapText({ say: "", ...m, starts: m.starts }), /"cut"/); });
  ok("每天換擺法：左右對調的時候，挖掉的格子跟著對調", () => {
    const m = SCENE_MAPS["b1-aisle"]; let seen = 0; m.cut = [[5, 0]];
    try { for (let i = 1; i < 20; i++) { const r = S.scDayMix("b1-aisle", "2027-01-" + String(i).padStart(2, "0")); assert.deepEqual(r.cut, r.flip ? [[1, 0]] : [[5, 0]]); if (r.flip) seen++; } } finally { delete m.cut; }
    assert.ok(seen > 2 && seen < 17);
  });
  console.log(`board_edge：${n} 過、0 失敗`);
})().catch(e => { console.error(e); process.exit(1); });
