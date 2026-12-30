// ================================================================
//  場地不是長方形的時候，沿著邊走的木框（底圖有 cut 才用；沒有的照 board_view.js 原本那個長方形的箱子畫）
//    edgeBands({ W, H, out, low })    把場地外面切成小塊，壹塊壹塊算這裡的木框多高（純算的，測試直接跑）
//    drawEdge(…)                      照高低差畫頂面和側面：轉角、缺口、中間挖空都是同壹條路，不用另外寫
//  座標：第 (x, y) 格是 x～x+1、y～y+1。out(x, y)：那格在外面，或是挖掉的。
//  木框跟長方形的壹樣高：左右、裡面的邊 SIDE；朝玩家的邊 FRONT（矮的，不擋腳）；後面 BACK，只有後頭都挖空了才立這麼高，不然會擋到後面那間。
//  斜角（壹階壹階的）：兩段高牆中間那截側牆也立壹樣高，後牆才連成折起來的壹整片。L 是在場地左邊的、R 是右邊的，轉到前面會自己先變矮。
// ================================================================
export const EDGE = { SIDE: 0.34, FRONT: -0.02, BACK: 1.55, BASE: -1.45, WIDE: 0.3, THIN: 0.21 };
const XS = [0, EDGE.WIDE, 1 - EDGE.WIDE, 1], ZS = [0, EDGE.THIN, EDGE.WIDE, 1 - EDGE.WIDE, 1];

// 回傳 { list: 有木框的小塊, at(i, j) }。小塊：{ x0, x1, z0, z1, h, tall, side: "L"／"R" 高的側牆, dir: "x" 橫的／"z" 直的, i, j }；場地裡面是 { floor: 地板多低 }；都沒有是 null
export function edgeBands({ W, H, out, low = () => 0 }) {
  const nx = XS.length - 1, nz = ZS.length - 1, cols = (W + 2) * nx, rows = (H + 2) * nz, all = new Array(cols * rows).fill(null), list = [];
  const tall = (x, y) => { for (let k = y - 1; k >= 0; k--) if (!out(x, k)) return false; return true; }; // 這格的後面，壹直到最後面都是空的
  const back = (x, y) => (tall(x, y) ? { h: EDGE.BACK, tall: true, dir: "x" } : { h: EDGE.SIDE, dir: "x" }), side = { h: EDGE.SIDE, dir: "z" }, front = { h: EDGE.FRONT, dir: "x" };
  // (x, y) 在外面、場地在它的 d 那邊：往後走到底是高牆，往前走碰到的也是高牆，才算夾在中間
  const step = (x, y, d) => { let k = y, q = y + 1; while (k > 0 && !out(x + d, k - 1)) k--; while (q < H && out(x, q)) q++; return q < H && tall(x + d, k) && tall(x, q); };
  const sideOf = (x, y, d) => (step(x, y, d) ? { h: EDGE.BACK, tall: true, dir: "z", side: d > 0 ? "L" : "R" } : side);
  for (let y = -1; y <= H; y++) for (let x = -1; x <= W; x++) {
    const inn = (a, b) => !out(x + a, y + b);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const at = ((y + 1) * nz + j) * cols + (x + 1) * nx + i; if (inn(0, 0)) { all[at] = { floor: low(x, y) }; continue; }
      const l = i === 0, r = i === nx - 1, t = j === 0, b = j === nz - 1, got = [];
      if (b && inn(0, 1)) got.push(back(x, y + 1)); if (b && l && inn(-1, 1) && !inn(-1, 0)) got.push(back(x - 1, y + 1)); if (b && r && inn(1, 1) && !inn(1, 0)) got.push(back(x + 1, y + 1)); // 後面的邊，外面的轉角也補滿
      if (l && inn(-1, 0)) got.push(sideOf(x, y, -1)); if (r && inn(1, 0)) got.push(sideOf(x, y, 1)); if ((t && !inn(0, -1) && ((l && inn(-1, -1)) || (r && inn(1, -1))))) got.push(side); if (t && inn(0, -1)) got.push(front);
      if (!got.length) continue; const k = got.reduce((a, c) => (c.h > a.h ? c : a)), o = all[at] = { x0: x + XS[i], x1: x + XS[i + 1], z0: y + ZS[j], z1: y + ZS[j + 1], h: k.h, tall: !!k.tall, side: k.side, dir: k.dir, i: (x + 1) * nx + i, j: (y + 1) * nz + j }; list.push(o);
    }
  }
  return { list, at: (i, j) => (i < 0 || j < 0 || i >= cols || j >= rows ? null : all[j * cols + i]) };
}

// 四面都圍起來的洞（中間挖空）是哪幾格：從外面流不進去的
export function pitCells(W, H, out) {
  const seen = new Set(["-1,-1"]), q = [[-1, -1]];
  while (q.length) { const [x, y] = q.pop(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + a, Y = y + b, k = X + "," + Y; if (X < -1 || Y < -1 || X > W || Y > H || seen.has(k) || !out(X, Y)) continue; seen.add(k); q.push([X, Y]); } }
  const pit = new Set(); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (out(x, y) && !seen.has(x + "," + y)) pit.add(x + "," + y); return pit;
}

// quads：F 不動的、TALL 後面高的（轉到前面會變矮）、MORE 和 MORET 轉了才看得到的那幾面、SIDES { L, R } 高的側牆。paper(a, b, 面朝哪, 圖從第幾格到第幾格, 放哪裡, 多亮)：牆上的壁紙自己畫
export function drawEdge({ W, H, out, low, ox, oz, F, TALL, MORE, MORET, SIDES, paper }) {
  const { list, at } = edgeBands({ W, H, out, low }), n = 2.4, B = EDGE.BASE, pit = pitCells(W, H, out);
  const vAt = y => 1 - (EDGE.SIDE - y) / (EDGE.SIDE - B), wood = (Q, p, nor, a, b, v0, v1, tone) => Q.quad("wood", p, nor, [[a / n, v0], [b / n, v0], [b / n, v1], [a / n, v1]], null, tone);
  // 壹面直的：a → b 是從外面看的左邊到右邊
  const wall = (o, [x0, z0], [x1, z1], nor, lo, tone, skip) => {
    const near = nor[0] > 0 || nor[2] > 0, u0 = nor[0] ? z0 : x0, u1 = nor[0] ? z1 : x1, dark = lo === B && pit.has(Math.floor(o.x0 + 1e-6) + "," + Math.floor(o.z0 + 1e-6)), dim = y => tone * (0.06 + 0.94 * Math.max(0, 1 + y / 0.9)) /* 洞裡面往下變暗 */, face = (Q, y0, y1, v0, v1) => wood(Q, [[ox + x0, y0, oz + z0], [ox + x1, y0, oz + z1], [ox + x1, y1, oz + z1], [ox + x0, y1, oz + z0]], nor, u0, u1, v0, v1, dark ? [dim(y0), dim(y0), dim(Math.min(0, y1)), dim(Math.min(0, y1))] : tone);
    if (!o.tall) return face(near ? F : MORE, lo, o.h, vAt(lo), vAt(o.h));
    if (lo < 0) face(near ? F : MORE, lo, 0, vAt(lo), vAt(0)); if (!skip) face(o.side ? SIDES[o.side] : near ? TALL : MORET, Math.max(0, lo), o.h, 0, 1); // 高的會變矮：從地板切開，下面那截不跟著縮
  };
  pit.forEach(k => { const [x, y] = k.split(",").map(Number), p = (u, v) => [ox + x + u, B, oz + y + v]; F.quad("wood", [p(0, 1), p(1, 1), p(1, 0), p(0, 0)], [0, 1, 0], [[0, 0], [0.4, 0], [0.4, 0.4], [0, 0.4]], null, 0.03); }); // 洞底是黑的：不然轉到旁邊會看到後面的石牆
  for (const o of list) {
    const { x0, x1, z0, z1, h } = o, Q = o.side ? SIDES[o.side] : o.tall ? TALL : F;
    Q.quad("wood", [[ox + x0, h, oz + z1], [ox + x1, h, oz + z1], [ox + x1, h, oz + z0], [ox + x0, h, oz + z0]], [0, 1, 0], o.dir === "x" ? [[x0 / n, 0], [x1 / n, 0], [x1 / n, 1], [x0 / n, 1]] : [[z1 / n, 0], [z1 / n, 1], [z0 / n, 1], [z0 / n, 0]], null, 1.05); // 木頭的圖兩邊有金邊：橫的、直的都要順著走
    const lo = q => (!q ? B : q.h != null ? (o.tall && q.tall && o.side !== q.side ? 0 : q.h) /* 兩片會各自變矮，接的地方也要有面 */ : Math.min(0, q.floor)), south = at(o.i, o.j + 1), east = at(o.i + 1, o.j), west = at(o.i - 1, o.j), north = at(o.i, o.j - 1);
    if (o.tall && south && south.floor != null) paper([x0, z1], [x1, z1], [0, 0, 1], x0, x1, TALL, 1); else if (lo(south) < h) wall(o, [x0, z1], [x1, z1], [0, 0, 1], lo(south), south ? 0.7 : 0.75);
    const inL = o.side === "L" && east && east.floor != null, inR = o.side === "R" && west && west.floor != null, y0 = Math.floor(z0 + 1e-6); // 朝場地裡面的那面也貼壁紙，接著後牆的圖
    if (inL) paper([x1, z1], [x1, z0], [1, 0, 0], x1 - z1 + y0, x1 - z0 + y0, SIDES.L, 0.8); if (inR) paper([x0, z0], [x0, z1], [-1, 0, 0], x0 + z0 - y0, x0 + z1 - y0, SIDES.R, 0.8);
    if (lo(east) < h) wall(o, [x1, z1], [x1, z0], [1, 0, 0], lo(east), 0.65, inL); if (lo(west) < h) wall(o, [x0, z0], [x0, z1], [-1, 0, 0], lo(west), 0.65, inR); if (lo(north) < h) wall(o, [x1, z0], [x0, z0], [0, 0, -1], lo(north), 0.7);
  }
}
