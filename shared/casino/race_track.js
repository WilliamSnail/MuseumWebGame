// ================================================================
//  佩佩賽跑的隨機賽道（決定 0270；翊文 12-26 看過樣圖）。純函式：只用傳進來的種子，不看時鐘、不用 Math.random。
//  casTrackMake(seed, { ver, L }) → 一條賽道：L 幾格、cells 每格是 flat／turn／up／down、crossings 交叉、at(d)／lane(d, i) 第 d 格的位置。
//  長度單位是立體場景的單位。規則（cells、L）和畫面（at、lane）用同一支。
//    做法：先在方格上走出形狀，格線間距至少是「走廊寬＋牆」，所以兩段走廊不會並排疊到；
//    再把格線間距拉開，讓全長剛好 L 格。交叉＝兩段直路直角穿過同一個格點，一段在橋上、一段在地面。
//    形狀、cells、坡只用整數亂數和 + - * /，各家 JS 引擎算出來一樣。
//  **版本**：改 CAS_TRACK_OPTS 的任何數字或做賽道的算法，同一個種子就變成另一條。不要改舊版本的：
//    加一版（CAS_TRACK_VER 加 1），舊版照原樣留著；那一場要記下自己用的版本，正在跑的照舊版重做。
//    test/casino/race_track.test.cjs 鎖住每一版種子 1～12 的 L 和 cells。
// ================================================================
import { mulberry32 } from "../core/logic_base.js";

export const CAS_TRACK_VER = 1;
export const CAS_TRACK_OPTS = {
  1: {
    cell: 1.6, gap: 0.75, side: 0.15, wall: 0.55,
    bridge: 1.25,        // 橋面高：佩佩縮到 0.72 倍高 0.89＋跳 0.1＋空隙 0.12＋橋板 0.14
    ramp: [4, 8],        // 下橋的坡幾格
    climb: [8, 12],      // 上坡一段幾格（上橋的也是）：短了感覺不到爬坡
    hill: 0.1,           // 一般小坡每格升多少
    two: 80,             // 幾格以上至少兩段上坡（不到的至少一段）
    Lmin: 50, Lmax: 105,
    tries: 900,          // 每一種「幾處交叉」最多試幾次
  },
};

export function casTrackGeom(o) {
  const width = 5 * o.gap + 2 * o.side;                 // 走廊寬
  const S = width + o.wall;                             // 兩條平行走廊中線最少隔多遠
  const R = Math.min(S / 2, 2 * o.gap + 0.35);          // 轉角中線半徑（內圈 = R - 2*gap > 0）
  return { width, S, R, cut: 2 * R - Math.PI * R / 2 }; // cut：每個圓角讓路線短多少
}
export const casTrackSeconds = L => 20 + (L - 50) * 20 / 55; // 50 格約 20 秒、105 格約 40 秒（估的，還沒接比賽量）

const trkRng = (seed, salt = 0) => mulberry32((Math.imul(seed | 0, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b)) >>> 0);
const trkInt = (r, a, b) => a + Math.floor(r() * (b - a + 1));
const TRK_DIR = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const trkDirOf = (a, b) => (b[0] > a[0] ? 0 : b[1] > a[1] ? 1 : b[0] < a[0] ? 2 : 3);
const trkSpan = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);

// ---- 不交叉的封閉形：一塊沒有洞的方格，取外框的轉角點
function trkOutline(on, W, H) {
  const at = (x, y) => x >= 0 && y >= 0 && x < W && y < H && on[y * W + x];
  const next = new Map(); let edges = 0, start = null;
  const add = (ax, ay, bx, by) => { const k = ay * 32 + ax; if (next.has(k)) return false; next.set(k, [bx, by]); edges++; start ||= [ax, ay]; return true; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (at(x, y)) {
    if (!at(x, y - 1) && !add(x, y, x + 1, y)) return null;
    if (!at(x + 1, y) && !add(x + 1, y, x + 1, y + 1)) return null;
    if (!at(x, y + 1) && !add(x + 1, y + 1, x, y + 1)) return null;
    if (!at(x - 1, y) && !add(x, y + 1, x, y)) return null;   // 同一點出去兩次＝角碰角
  }
  if (!start) return null;
  const loop = []; let p = start;
  do { loop.push(p); p = next.get(p[1] * 32 + p[0]); } while (p && (p[0] !== start[0] || p[1] !== start[1]) && loop.length <= edges);
  if (loop.length !== edges) return null;              // 不只一圈＝有洞或分成兩塊
  return loop.filter((q, i) => trkDirOf(loop[(i + edges - 1) % edges], q) !== trkDirOf(q, loop[(i + 1) % edges]));
}
function trkBlob(r, maxN, want) {
  const W = trkInt(r, 3, 8), H = trkInt(r, 2, 6), on = new Array(W * H).fill(true);
  let pts = null;
  for (let k = trkInt(r, 2, Math.ceil(W * H * 0.55)); k > 0; k--) {
    const i = trkInt(r, 0, W * H - 1); if (!on[i]) continue;
    on[i] = false; const p = trkOutline(on, W, H);
    if (p && p.length <= want) pts = p; else on[i] = true;
  }
  if (!pts || pts.length !== want) return null;
  let n = 0; pts.forEach((p, i) => { n += trkSpan(p, pts[(i + 1) % pts.length]); });
  return n <= maxN && n >= maxN * 0.5 ? pts : null;
}

// ---- 一段一段走：直路可以直角穿過別的直路（剛好 want 處），其他都不准重複。一段走不通就換一個長度
function trkWalk(r, maxN, closed, turns, want) {
  const m = closed ? turns : turns + 1, seen = new Map([[0, 9]]), pts = [[0, 0]];
  let x = 0, y = 0, d = 0, side = r() < 0.5 ? 1 : 3, cross = 0, n = 0;
  const tryGo = (dir, len) => {                        // 9＝轉角或頭尾，0＝橫的直路，1＝直的直路
    const add = []; let c = 0, px = x, py = y;
    for (let k = 1; k <= len; k++) {
      px += TRK_DIR[dir][0]; py += TRK_DIR[dir][1];
      const key = px + py * 1000, end = k === len, old = seen.get(key);
      if (old === undefined) add.push([key, end ? 9 : dir % 2]);
      else if (!end && old === 1 - dir % 2 && cross + c < want) { add.push([key, 9]); c++; }
      else return false;
    }
    add.forEach(([k, v]) => seen.set(k, v)); x = px; y = py; d = dir; cross += c; n += len; pts.push([px, py]); return true;
  };
  for (let i = 0; i < (closed ? m - 2 : m); i++) {
    let ok = false;
    for (let t = 0; t < 8 && !ok; t++) {
      const s = i && r() < 0.35 ? 4 - side : side, dir = i ? (d + s) % 4 : 0;
      const len = i === 0 || (!closed && i === m - 1) ? trkInt(r, 2, 5) : [1, 1, 1, 2, 2, 2, 3, 3, 4, 5][trkInt(r, 0, 9)];
      if (tryGo(dir, len)) { ok = true; side = s; }
    }
    if (!ok || n > maxN) return null;
  }
  if (closed) {                                        // 最後兩段由「要回到起點」決定
    const ax = (m - 2) % 2, v1 = ax ? -y : -x; if (!v1 || !tryGo(v1 > 0 ? ax : ax + 2, Math.abs(v1))) return null;
    const v2 = ax ? -x : -y; if (!v2) return null;
    const dir = v2 > 0 ? 1 - ax : 3 - ax; seen.delete(0); if (!tryGo(dir, Math.abs(v2))) return null;
    pts.pop();
  } else if (seen.has(x + TRK_DIR[d][0] + (y + TRK_DIR[d][1]) * 1000)) return null; // 衝線後前面要有地方
  return cross === want && n <= maxN && n >= maxN * 0.45 ? pts : null;
}

// ---- 把格子形狀變成真的長度；不合格回 null
function trkFit(r, raw, closed, L, o, g) {
  const turns = closed ? raw.length : raw.length - 2;
  let pts = raw;
  if (closed) {                                        // 起點放在最長的邊上
    const len = i => trkSpan(raw[i], raw[(i + 1) % raw.length]);
    let best = 0; raw.forEach((_, i) => { best = Math.max(best, len(i)); });
    const cand = raw.map((_, i) => i).filter(i => len(i) === best), s0 = cand[trkInt(r, 0, cand.length - 1)];
    pts = raw.map((_, i) => raw[(s0 + i) % raw.length]);
  }
  const d0 = trkDirOf(pts[0], pts[1]);                    // 轉到起跑朝右
  pts = pts.map(([x, y]) => [[x, y], [y, -x], [-x, -y], [-y, x]][d0]);
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const mx = Math.min(...xs), my = Math.min(...ys), nx = Math.max(...xs) - mx, ny = Math.max(...ys) - my;
  const gx = new Array(nx).fill(g.S), gy = new Array(ny).fill(g.S), ux = new Array(nx).fill(0), uy = new Array(ny).fill(0);
  const segs = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < segs; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    for (let k = Math.min(a[0], b[0]); k < Math.max(a[0], b[0]); k++) ux[k - mx]++;
    for (let k = Math.min(a[1], b[1]); k < Math.max(a[1], b[1]); k++) uy[k - my]++;
  }
  let spare = L * o.cell + turns * g.cut; gx.forEach((v, i) => { spare -= v * ux[i]; }); gy.forEach((v, i) => { spare -= v * uy[i]; });
  if (spare < 0) return null;
  const widen = (a, b, need) => {                      // a→b 這條直路至少要 need 長
    const ax = a[0] !== b[0] ? 0 : 1, gaps = ax ? gy : gx, use = ax ? uy : ux, m = ax ? my : mx;
    const i0 = Math.min(a[ax], b[ax]) - m, i1 = Math.max(a[ax], b[ax]) - m;
    let have = 0, cost = 0; for (let k = i0; k < i1; k++) { have += gaps[k]; cost += use[k]; }
    const add = (need - have) / (i1 - i0); if (add <= 0) return true;
    spare -= add * cost; for (let k = i0; k < i1; k++) gaps[k] += add; return spare >= 0;
  };
  // 開頭 5 格、最後 8 格是直的（封閉的是同一條邊）
  const headNeed = 5 * o.cell + g.R, tailNeed = 8 * o.cell + g.R;
  if (closed) { if (!widen(pts[0], pts[1], headNeed + tailNeed)) return null; }
  else if (!widen(pts[0], pts[1], headNeed) || !widen(pts[segs - 1], pts[segs], tailNeed)) return null;
  const w = [...gx, ...gy].map(() => { const u = r(); return u * u * u * u + 0.02; }), use = [...ux, ...uy];
  let sum = 0; w.forEach((v, i) => { sum += v * use[i]; });
  const k = spare / sum;
  for (let i = 0; i < nx; i++) gx[i] += w[i] * k;
  for (let i = 0; i < ny; i++) gy[i] += w[nx + i] * k;
  const X = [0], Y = [0]; gx.forEach(v => X.push(X[X.length - 1] + v)); gy.forEach(v => Y.push(Y[Y.length - 1] + v));
  const bw = X[nx] + g.width, bh = Y[ny] + g.width, ratio = bw / bh;
  if (ratio < 0.6 || ratio > 2) return null;
  const flip = r() < 0.5;                              // 上下翻一半
  const out = pts.map(p => [X[p[0] - mx], flip ? Y[ny] - Y[p[1] - my] : Y[p[1] - my]]);
  let corners = out, start = out[0];
  if (closed) {
    const a = out[0], b = out[1], free = Math.abs(b[0] - a[0]) - 2 * g.R - 13 * o.cell;
    start = [a[0] + g.R + 8 * o.cell + r() * Math.max(0, free), a[1]];
    corners = [...out.slice(1), a];
  }
  return { start, corners, turns, bbox: [bw, bh], shape: pts.map(p => [p[0] - mx, flip ? ny - (p[1] - my) : p[1] - my]) };
}

// ---- 路線：直線＋四分之一圓
function trkPath(f, closed, g) {
  const V = closed ? [f.start, ...f.corners, f.start] : f.corners, P = [];
  let at = V[0], len = 0;
  const line = to => { const dx = to[0] - at[0], dy = to[1] - at[1], l = Math.abs(dx) + Math.abs(dy); if (l > 1e-9) { P.push({ s: len, l, x: at[0], y: at[1], a: Math.atan2(dy, dx), k: 0, ux: Math.sign(dx), uy: Math.sign(dy) }); len += l; at = to; } };
  for (let i = 1; i < V.length - 1; i++) {
    const p = V[i - 1], c = V[i], n = V[i + 1];
    const u = [Math.sign(c[0] - p[0]), Math.sign(c[1] - p[1])], v = [Math.sign(n[0] - c[0]), Math.sign(n[1] - c[1])];
    const turn = u[0] * v[1] - u[1] * v[0];
    line([c[0] - u[0] * g.R, c[1] - u[1] * g.R]);
    const l = Math.PI * g.R / 2;
    P.push({ s: len, l, x: at[0], y: at[1], a: Math.atan2(u[1], u[0]), k: turn / g.R }); len += l;
    at = [c[0] + v[0] * g.R, c[1] + v[1] * g.R];
  }
  line(V[V.length - 1]);
  return { P, len };
}

// ---- 交叉點：兩段直路直角穿過的地方，回兩次經過的格數
function trkCrossings(P, unit) {
  const out = [], lines = P.filter(q => !q.k).map(q => ({ s0: q.s, l: q.l, x: q.x, y: q.y, h: q.ux !== 0, sign: q.ux || q.uy }));
  for (const a of lines) if (a.h) for (const b of lines) if (!b.h) {
    const ta = (b.x - a.x) * a.sign, tb = (a.y - b.y) * b.sign;
    if (ta > 1e-6 && ta < a.l - 1e-6 && tb > 1e-6 && tb < b.l - 1e-6) out.push({ x: b.x, y: a.y, d: [(a.s0 + ta) / unit, (b.s0 + tb) / unit] });
  }
  return out;
}

// ---- 每格是什麼：彎看格子中點在不在圓角上。坡可以跨彎道（那幾格算坡），只有起跑和衝線前不放
function trkCellsOf(L, P, unit) {
  const arcs = P.filter(q => q.k), cells = [], free = [];
  for (let i = 0; i < L; i++) {
    const m = (i + 0.5) * unit, a = i * unit, b = a + unit;
    cells.push(arcs.some(q => m >= q.s && m < q.s + q.l) ? "turn" : "flat");
    free.push(i >= 3 && i < L - 5);
  }
  return { cells, free };
}
// 整段在 [lo, hi] 裡、可以放 l 格坡的起點
const trkSpots = (free, l, lo, hi) => { const out = []; for (let s = Math.max(3, Math.ceil(lo)); s + l <= Math.min(free.length - 5, hi); s++) { let ok = true; for (let i = s; i < s + l && ok; i++) ok = free[i]; if (ok) out.push(s); } return out; };

// 上坡盡量放在直路（蓋掉彎道，彎的能力就沒得比）：抽三個位置取彎最少的。下坡不挑
function trkStraightest(r, list, turning, dir) {
  const bends = s => { let n = 0; for (let i = s.from; i < s.from + s.cells; i++) n += turning[i]; return n; };
  let best = list[trkInt(r, 0, list.length - 1)];
  for (let k = 0; k < 2 && dir > 0; k++) { const s = list[trkInt(r, 0, list.length - 1)]; if (bends(s) < bends(best)) best = s; }
  return best;
}

// ---- 橋：每個交叉的兩次經過，一次在橋上、一次在地面；高低換的地方要放得下一段坡。橋面可以轉彎，幾座都行
function trkBridges(r, L, closed, free, turning, cross, zc, o) {
  const zones = []; cross.forEach((c, i) => c.d.forEach((d, k) => zones.push({ i, k, d })));
  zones.sort((a, b) => a.d - b.d);
  if (zones.some(z => z.d - zc < 4 || z.d + zc > L - 7)) return null; // 起跑和衝線前不放橋
  const over = new Array(cross.length).fill(-1), segs = []; let steps = 0;
  const ramp = (lo, hi, dir) => {
    const list = [], [a, b] = dir > 0 ? o.climb : o.ramp; for (let n = a; n <= b; n++) for (const s of trkSpots(free, n, lo, hi)) list.push({ from: s, cells: n, dir, rise: dir * o.bridge, bridge: true });
    return list.length ? trkStraightest(r, list, turning, dir) : null;
  };
  const go = (j, level, edge) => {                     // edge：上一個交叉區走到哪
    if (++steps > 200) return false;
    if (j === zones.length) {
      if (!level) return true;
      const s = ramp(edge, L - 5, -1); if (s) { segs.push(s); return true; }
      return !closed;                                  // 開放的可以停在橋上
    }
    const z = zones[j], fixed = over[z.i];
    const choices = fixed < 0 ? [level, 1 - level] : [fixed === z.k ? 1 : 0];
    for (const up of choices) {
      let s = null;
      if (up !== level) { s = ramp(edge, z.d - zc, up ? 1 : -1); if (!s) continue; segs.push(s); }
      if (fixed < 0) over[z.i] = up ? z.k : 1 - z.k;
      if (go(j + 1, up, Math.max(edge, z.d + zc))) return true;
      if (s) segs.pop(); if (fixed < 0) over[z.i] = -1;
    }
    return false;
  };
  if (!go(0, 0, 3)) return null;
  cross.forEach((c, i) => { c.over = c.d[over[i]]; c.under = c.d[1 - over[i]]; });
  return { segs, zones };
}

// ---- 一般小坡：放在地面、離交叉遠的地方。上坡一段 o.climb 格，連橋的算進去要有 need 段。
// 封閉的一上一下成對（前後都可以），開放的可以只上
function trkHills(r, L, closed, free, turning, taken, zones, zc, o) {
  const left = free.slice(), segs = [];
  const block = (a, b) => { for (let i = Math.max(0, Math.floor(a)); i <= Math.min(L - 1, Math.ceil(b)); i++) left[i] = false; };
  taken.forEach(s => block(s.from - 1, s.from + s.cells));
  zones.forEach(z => block(z.d - zc, z.d + zc));
  // 兩個「分界」（橋的坡、交叉區）之間是同一段，成對的小坡要在同一段裡
  const walls = [...taken.map(s => s.from + s.cells / 2), ...zones.map(z => z.d)];
  const stretch = d => walls.filter(w => w < d).length;
  const onDeck = d => { let h = 0; for (const s of taken) if (s.from < d) h += s.dir; return h > 0; };
  const pick = (l, lo, hi, dir = -1) => { const all = trkSpots(left, l, lo, hi).filter(s => !onDeck(s)).map(from => ({ from, cells: l })); return all.length ? trkStraightest(r, all, turning, dir).from : -1; };
  const need = L >= o.two ? 2 : 1;
  let ups = taken.filter(s => s.dir > 0).length;
  const want = Math.max(need, ups + (r() < 0.25 ? 1 : 0)); // 偶爾多一段
  for (let t = 0; t < 40 && ups < want; t++) {
    const l = trkInt(r, o.climb[0], o.climb[1]), a = pick(l, 3, L - 5, 1); if (a < 0) continue;
    const save = left.slice(); block(a - 1, a + l);
    const up = { from: a, cells: l, dir: 1, rise: l * o.hill };
    if (!closed && stretch(a) === walls.length && r() < 0.4) { segs.push(up); ups++; continue; }
    const m = trkInt(r, o.ramp[0], o.ramp[1]), b = pick(m, 3, L - 5);
    if (b < 0 || stretch(b) !== stretch(a)) { save.forEach((v, i) => { left[i] = v; }); continue; }
    segs.push(up, { from: b, cells: m, dir: -1, rise: -l * o.hill }); block(b - 1, b + m); ups++;
  }
  return ups >= need ? segs : null;
}

function trkBuild(f, closed, L, o, g, seed, wantCross, info) {
  const { P, len } = trkPath(f, closed, g), unit = len / L;
  const cross = trkCrossings(P, unit);
  if (cross.length !== wantCross) return null;
  const { cells, free } = trkCellsOf(L, P, unit);
  const zc = (g.width / 2 + 0.2) / unit, r = trkRng(seed, 2);
  const turning = cells.map(c => +(c === "turn"));
  const br = cross.length ? trkBridges(r, L, closed, free, turning, cross, zc, o) : { segs: [], zones: [] };
  if (!br) return null;
  const hills = trkHills(r, L, closed, free, turning, br.segs, br.zones, zc, o);
  if (!hills) return null;
  const segs = [...br.segs, ...hills].sort((a, b) => a.from - b.from);
  for (const s of segs) for (let i = s.from; i < s.from + s.cells; i++) if (s.dir > 0) cells[i] = "up"; else if (cells[i] !== "turn") cells[i] = "down"; // 彎道上的下坡照彎道算
  let h = 0, low = 0; for (const s of segs) { s.h0 = h; h += s.rise; low = Math.min(low, h); } // 高度，最低點當 0
  const height = d => {
    if (closed) d = ((d % L) + L) % L;
    let v = 0;
    for (const s of segs) { if (d <= s.from) break; const t = Math.min(1, (d - s.from) / s.cells); v = s.h0 + s.rise * t * t * (3 - 2 * t); }
    return v - low;
  };
  // 封閉的：讓第 0 條在最裡面（8 字形沒有裡外）。y 向下的座標，lane 偏移往行進方向右邊＝正
  let inner = 1;
  if (closed) { let t = 0; for (const s of P) t += s.k * s.l; inner = t > 0.1 ? -1 : 1; }
  const pose = d => {
    let s = d * unit;
    if (closed) s = ((s % len) + len) % len;
    let i = 0; while (i < P.length - 1 && s >= P[i + 1].s) i++;
    const q = P[i], t = s - q.s, hh = height(d);       // 開放的超出兩頭：照直線延伸
    if (!q.k) return { x: q.x + Math.cos(q.a) * t, y: q.y + Math.sin(q.a) * t, h: hh, 方向角: q.a };
    const a = q.a + q.k * t;
    return { x: q.x + (Math.sin(a) - Math.sin(q.a)) / q.k, y: q.y - (Math.cos(a) - Math.cos(q.a)) / q.k, h: hh, 方向角: a };
  };
  return {
    seed, L, closed, turns: f.turns, corners: f.corners, shape: f.shape, bbox: f.bbox, length: len, cellLen: unit, geom: g, cells, slopes: segs, crossings: cross, ...info,
    at: pose,
    lane(d, i) { const p = pose(d), off = (i - 2) * o.gap * inner; return { x: p.x - Math.sin(p.方向角) * off, y: p.y + Math.cos(p.方向角) * off, h: p.h, 方向角: p.方向角 }; },
  };
}

// ---- 保底：固定的形狀，照樣拉到 L 格
const TRK_SAFE = [
  { closed: true, pts: [[0, 0], [5, 0], [5, 1], [3, 1], [3, 2], [0, 2]] },
  { closed: false, pts: [[0, 0], [4, 0], [4, 3], [1, 3], [1, 1], [2, 1], [2, 2]] },
];

export function casTrackMake(seed, { ver = CAS_TRACK_VER, L: len } = {}) {
  const o = CAS_TRACK_OPTS[ver];
  if (!o) throw new Error("沒有這一版賽道：" + ver);
  const g = casTrackGeom(o), r = trkRng(seed);
  const L = len || trkInt(r, o.Lmin, o.Lmax);
  const closed = r() < 0.6;
  const maxN = Math.floor((L * o.cell + 16 * g.cut) / g.S);
  const lo = Math.max(4, Math.round(L / 10)), hi = Math.round(L / 7); // 大約每 7～10 格一個彎
  const pickTurns = () => { if (!closed) return trkInt(r, lo, hi); const a = Math.max(6, lo + lo % 2), b = Math.max(a, hi - hi % 2); return a + 2 * trkInt(r, 0, (b - a) / 2); };
  // 想要幾處交叉（放不下就少一處再試；0 一定試）。短的放不下多的
  const c = r(), most = Math.max(1, Math.floor((L - 20) / 15));
  const want = Math.min(most, c < 0.3 ? 0 : c < 0.55 ? 1 : c < 0.75 ? 2 : c < 0.9 ? 3 : c < 0.96 ? 4 : 5);
  let turns = pickTurns();
  for (let x = want; x >= 0; x--) {
    for (let t = 1; t <= o.tries; t++) {
      if (t % 150 === 0) turns = pickTurns();          // 一直做不出來就換個彎數
      const raw = x === 0 && closed ? trkBlob(r, maxN, turns) : trkWalk(r, maxN, closed, turns, x);
      for (let k = 0; raw && k < (x ? 4 : 1); k++) {
        const f = trkFit(r, raw, closed, L, o, g); if (!f) break;
        const track = trkBuild(f, closed, L, o, g, seed, x, { ver, fallback: false, wantCross: want });
        if (track) return track;
      }
    }
  }
  for (let t = 0; t < 60; t++) for (const s of TRK_SAFE.filter(s => s.closed === closed).concat(TRK_SAFE)) {
    const f = trkFit(r, s.pts, s.closed, L, o, g);
    const track = f && trkBuild(f, s.closed, L, o, g, seed, 0, { ver, fallback: true, wantCross: want });
    if (track) return track;
  }
  throw new Error("做不出賽道 seed=" + seed + " L=" + L);
}
