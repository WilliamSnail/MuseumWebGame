// 排地下的草圖：先挑外形，再放機關、牠和東西，再補柱子和水；壹格壹格試著改，分數變高才留。排好由人挑，不是玩家進去才排
//   node tools/content/scene/map_make.mjs --floor 3 [--shape L] [--machine hang] [--fill =%] [--foe big] [--pick 4] [--seed 7]
//   node tools/content/scene/map_make.mjs --scene 2027-W02/d4 --shape ring --out 檔.json   拿帳本裡那天的場景套上去（牠、東西的位置跟著換），存出來就能 npm run scene -- play
//   --shape：rect 長方、L、T、cross 十字、cut 缺角、stair 斜邊、twin 兩間夾走廊、ring 中間挖空；沒給就每種都排
//   --machine：hang 吊桿、shelf 書架、cart 推車、turn 轉台（規則做好的寫成底圖的 machine，貼上就能用；還沒做的先寫在 sketch）；--fill 這層能用哪些地面（~ 水、= 打蠟、% 白布）
// 外形挖掉的格子在 map 裡寫 #（規則本來就當成牆），另外記在 cut，畫面照 cut 不畫那幾格，木框沿著邊走（web/src/rooms/cellar/board_edge.js）
// 分數怎麼來：makeScore 上面壹條壹條寫。分數只用來挑草圖，好不好玩還是要試走和人看
import fs from "node:fs";
import { NUM } from "../../../shared/core/config.js";
import { scCheck } from "../../../shared/cellar/scene.js";
import { SCENE_MAPS } from "../../../shared/cellar/scene_maps.js";
import { MACH_TIMES, machErrors, machFull } from "../../../shared/cellar/machine.js";
import { mapErrors, tapCheck } from "./map_check.mjs";

const { w: W, h: H } = NUM.cellarBoard, DIR = [[1, 0], [-1, 0], [0, 1], [0, -1]], key = (x, y) => x + "," + y, inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
// 外形：x 是挖掉的格子。最下面兩排是樓梯口，中間三格壹定留著
export const SHAPES = {
  rect: [".......", ".......", ".......", ".......", ".......", ".......", ".......", "......."],
  L: ["....xxx", "....xxx", "....xxx", ".......", ".......", ".......", ".......", "......."],
  T: [".......", ".......", ".......", "x.....x", "x.....x", "x.....x", "x.....x", "x.....x"],
  cross: ["xx...xx", "xx...xx", ".......", ".......", ".......", "x.....x", "x.....x", "x.....x"],
  cut: ["xx...xx", "x.....x", ".......", ".......", ".......", ".......", "x.....x", "xx...xx"],
  stair: ["xxx....", "xx.....", "x......", ".......", ".......", "......x", ".....xx", ".....xx"],
  twin: [".......", ".......", ".......", "xx...xx", "xx...xx", ".......", ".......", "......."],
  ring: [".......", ".......", "..xxx..", "..xxx..", ".......", ".......", ".......", "......."],
};
// 機關佔的格子：area 留空地（影子、轉台），solid 放擋路的東西（書架、推車），lever 拉桿要靠在柱子上
export const MACHINES = { hang: { area: 1, lever: 2 }, turn: { area: 1, lever: 2 }, shelf: { solid: 3 }, cart: { solid: 2 } };
const FILL = { 1: "~", 2: "%", 3: "=", 4: "~", 5: "%=" };

export const rng = n => () => { n = (n + 0x6d2b79f5) | 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (r, a) => a[Math.floor(r() * a.length)];
// 從哪裡出發，每格要走幾步；ban 是當成牆的那壹格
function steps(d, from, ban = "") {
  const far = new Map(), q = [], shut = new Set((d.solid || []).map(p => key(...p))); for (const p of from) if (d.g[p[1]][p[0]] !== "#" && key(...p) !== ban) { far.set(key(...p), 0); q.push(p); }
  while (q.length) { const [x, y] = q.shift(); for (const [a, b] of DIR) { const X = x + a, Y = y + b, k = key(X, Y); if (inside(X, Y) && !far.has(k) && k !== ban && d.g[Y][X] !== "#" && !shut.has(k)) { far.set(k, far.get(key(x, y)) + 1); q.push([X, Y]); } } }
  return far;
}
const starts = d => [[3, 7], [2, 7], [4, 7]].filter(([x, y]) => !d.cut.has(key(x, y)));
const near = (d, [x, y], f) => DIR.map(([a, b]) => [x + a, y + b]).filter(([X, Y]) => inside(X, Y) && f(d.g[Y][X], X, Y));

// 分數：不能過的直接 -1
export function makeScore(d) {
  const from = starts(d), far = steps(d, from), at = p => far.get(key(...p)), need = [d.boss, d.side, ...d.puts, ...(d.area || []), ...d.free]; let s = 0; const why = [];
  const taken = [d.boss, d.side, ...d.puts, ...(d.solid || []), ...(d.area || [])].map(p => key(...p)); if (new Set(taken).size !== taken.length) return { s: -1, why: ["疊在一起"] };
  if (need.some(p => at(p) === undefined)) return { s: -1, why: ["走不到"] };
  const open = []; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d.g[y][x] !== "#" && !(d.solid || []).some(p => p[0] === x && p[1] === y)) open.push([x, y]);
  if (open.some(p => at(p) === undefined)) return { s: -1, why: ["有走不到的格子"] };
  const add = (n, t) => { s += n; why.push(`${t} ${n > 0 ? "+" : ""}${Math.round(n * 10) / 10}`); };
  // 1. 牠不能太近，也不用走一整場
  const b = at(d.boss); if (b < 4 || at(d.side) < 3) return { s: -1, why: ["牠太近"] }; add(b <= 8 ? 6 : 2, "距離剛好");
  // 2. 沒有哪壹格被佔住，就整間過不去
  let neck = 0; for (const p of open) { if (p[1] >= 6 || p.join() === d.boss.join()) continue; const f = steps(d, from, key(...p)); if (f.size < open.length - 1) neck++; } add(-3 * neck, "窄路"); if (!neck) add(5, "兩條路以上");
  // 3. 推牠有好幾種結果：撞牆、滑出去、進水、撞到東西
  const ends = new Set(); let push = 0;
  for (const [a, c] of DIR) { const back = [d.boss[0] - a, d.boss[1] - c]; if (!inside(...back) || at(back) === undefined) continue; push++; const X = d.boss[0] + a, Y = d.boss[1] + c, t = inside(X, Y) ? d.g[Y][X] : "#"; ends.add((d.solid || []).some(p => p[0] === X && p[1] === Y) ? "K" : t); }
  add(push * 1.5, "推得到幾面"); add((ends.size - 1) * 3, "推了會怎樣不只一種"); if (push < 2) return { s: -1, why: ["推不動牠"] };
  // 4. 兩樣東西分在兩邊，要選先去哪
  const [p, q] = d.puts; add(Math.min(6, Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1])), "東西分開"); if ((p[0] - 3) * (q[0] - 3) < 0) add(2, "一左一右"); add(-Math.abs(at(p) - at(q)), "東西一樣遠");
  // 5. 擋路的和特別的地面，不要太空也不要太擠；同一種連在一起才像一灘水、一條路
  let wall = 0, sp = 0, alone = 0, joined = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const t = d.g[y][x]; if (t === "#" && !d.cut.has(key(x, y))) wall++; if ("~=%".includes(t)) { sp++; if (near(d, [x, y], n => n === t).length) joined++; else if (t !== "%") alone++; } }
  add(-Math.abs(wall - 5) * 1.2, "柱子多少"); add(-Math.abs(sp - 7) * 0.8, "地面多少"); add(-alone * 1.5, "孤單的水"); add(Math.min(6, joined) * 0.5, "連成一片");
  const plain = t => t === "."; add(near(d, d.boss, plain).length ? 0 : -3, "牠旁邊沒空地");
  // 6. 左右對稱比較像有人蓋的房間，全部一樣又太死板
  let same = 0, all = 0; for (let y = 0; y < 6; y++) for (let x = 0; x < 3; x++) { all++; if (d.g[y][x] === d.g[y][6 - x]) same++; } const m = same / all; add(m > 0.95 ? 1 : m * 5, "整齊");
  // 7. 機關用得到：牠走來找你會經過，拉桿走得到、又不貼著
  if (d.area) { const walk = steps(d, [d.boss]), total = Math.min(...from.map(p => walk.get(key(...p)))), via = Math.min(...d.area.map(a => walk.get(key(...a)) + Math.min(...from.map(f => steps(d, [a]).get(key(...f)))))); add(via === total ? 6 : -4 * (via - total), "牠會經過機關"); if (d.area.some(a => d.g[a[1]][a[0]] !== ".")) return { s: -1, why: ["機關下面要是空地"] }; }
  for (const l of d.lever || []) { const stand = near(d, l, n => n !== "#").filter(p => at(p) !== undefined), gap = d.area ? Math.min(...d.area.map(a => Math.abs(a[0] - l[0]) + Math.abs(a[1] - l[1]))) : 9; if (!stand.length) return { s: -1, why: ["拉桿走不到"] }; add(gap >= 2 && gap <= 4 ? 3 : -4, "拉桿不遠不近"); }
  if (d.solid) { let use = 0; for (const k of d.solid) for (const [a, c] of DIR) { const a1 = [k[0] - a, k[1] - c], a2 = [k[0] + a, k[1] + c]; if (inside(...a1) && inside(...a2) && at(a1) !== undefined && at(a2) !== undefined) use++; } add(Math.min(8, use) * 1, "推得動的方向"); const f = d.solid.map(k => Math.min(...[d.boss, d.side].map(o => Math.abs(o[0] - k[0]) + Math.abs(o[1] - k[1])))); add(f.filter(n => n <= 3).length * 2, "離牠近"); if (d.kind === "shelf") add(machErrors({ map: rows(d), cut: [], machine: { kind: "shelf", at: d.solid }, foes: [d.boss, d.side], puts: d.puts }).length * -6, "書架放得不對"); }
  return { s, why };
}
// 一張草稿：外形、機關、牠、東西，再隨機補柱子和地面（一半機會左右一樣）
function draft(r, o) {
  const flip = r() < 0.5, shape = SHAPES[o.shape].map(l => (flip ? [...l].reverse().join("") : l)), cut = new Set(), g = shape.map((l, y) => [...l].map((c, x) => (c === "x" ? (cut.add(key(x, y)), "#") : "."))), d = { shape: o.shape, cut, g, free: [] }, ok = () => { const l = []; for (let y = 0; y < 6; y++) for (let x = 0; x < W; x++) if (!cut.has(key(x, y))) l.push([x, y]); return l; }, cells = ok(), M = MACHINES[o.machine];
  const used = new Set(), take = f => { const l = cells.filter(p => !used.has(key(...p)) && f(p)); if (!l.length) return null; const p = pick(r, l); used.add(key(...p)); return p; };
  if (M && M.area) { const c = pick(r, cells.filter(([x, y]) => y >= 1 && y <= 4 && [[0, 0], [1, 0], [0, 1], [1, 1]].every(([a, b]) => x + a < W && y + b < 6 && !cut.has(key(x + a, y + b))))); d.area = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => [c[0] + a, c[1] + b]); d.area.forEach(p => used.add(key(...p))); d.lever = Array.from({ length: M.lever }, () => take(p => p[1] > 0)); if (d.lever.includes(null)) return null; d.lever.forEach(([x, y]) => { g[y][x] = "#"; }); }
  if (M && M.solid) { d.kind = o.machine; d.solid = Array.from({ length: M.solid }, () => take(p => p[1] > 0 && p[1] < 6)); if (d.solid.includes(null)) return null; }
  d.boss = take(p => p[1] <= 3); d.side = take(p => p[1] <= 4); d.puts = [take(p => p[0] < 3), take(p => p[0] > 3)]; if (!d.boss || !d.side || d.puts.includes(null)) return null;
  const sure = new Set([...used]); d.lock = sure; const n = 2 + Math.floor(r() * 4); for (let i = 0; i < n * 2; i++) { const [x, y] = pick(r, cells), t = i < n ? "#" : pick(r, o.fill); for (const X of r() < 0.6 ? [x, 6 - x] : [x]) if (!sure.has(key(X, y)) && !cut.has(key(X, y))) g[y][X] = t; } return d;
}
const copy = d => Object.assign({}, d, { g: d.g.map(l => l.slice()), boss: d.boss.slice(), side: d.side.slice(), puts: d.puts.map(p => p.slice()) });
// 改一點點：換一格，或把牠、東西挪到旁邊
function nudge(r, d0, o) {
  const d = copy(d0), k = r(); if (k < 0.3) { const who = pick(r, [d.boss, d.side, ...d.puts]), [a, b] = pick(r, DIR), X = who[0] + a, Y = who[1] + b; if (!inside(X, Y) || Y > 4 || d.g[Y][X] === "#") return d0; d.g[Y][X] = "."; who[0] = X; who[1] = Y; return d; }
  const x = Math.floor(r() * W), y = Math.floor(r() * 6), t = pick(r, ["#", ".", ...o.fill, ...o.fill]), hold = new Set([d.boss, d.side, ...d.puts, ...(d.area || []), ...(d.lever || []), ...(d.solid || [])].map(p => key(...p)));
  for (const X of k < 0.7 ? [x, 6 - x] : [x]) if (!d.cut.has(key(X, y)) && !hold.has(key(X, y))) d.g[y][X] = t; return d;
}
const text = d => d.g.map(l => l.join("")), unlike = (a, b) => { const f = (p, q) => p.reduce((n, l, y) => n + [...l].filter((c, x) => c !== q[y][x]).length, 0); return Math.min(f(a, b), f(a, b.map(l => [...l].reverse().join("")))); };
// 變成底圖的格式，好拿去檢查和試走
// 書架會倒到哪幾格（書架那格在地圖上寫 #）
const rows = d => (d.kind === "shelf" ? d.g.map((l, y) => l.map((t, x) => (d.solid.some(p => p[0] === x && p[1] === y) ? "#" : t)).join("")) : text(d)), falls = d => new Set((d.kind === "shelf" ? machFull({ kind: "shelf", at: d.solid }, { map: rows(d), high: [] }) : []).map(p => key(...p)));
export function toMap(d, o, i = 0) {
  const start = [3, 7], far = steps(d, starts(d)), full = falls(d), free = p => !full.has(key(...p)), open = [...far.keys()].map(k => k.split(",").map(Number)), back = open.filter(p => p[1] >= 6 && !d.cut.has(key(...p)) && p.join() !== "3,7").slice(0, 3), foes = [d.boss, d.side, ...open.filter(p => far.get(key(...p)) >= 4 && free(p))].filter((p, k, l) => l.findIndex(q => q.join() === p.join()) === k).slice(0, 3), low = d.puts.concat(open.filter(p => far.get(key(...p)) >= 3 && free(p) && ![...foes, ...d.puts].some(q => q.join() === p.join()))).slice(0, 3);
  return Object.assign({ id: `new-b${o.floor}-${i}`, floor: o.floor, name: "草圖", map: rows(d), high: Array(H).fill("0".repeat(W)), lamps: open.filter(p => d.g[p[1]][p[0]] === "." && free(p) && ![...foes, ...low].some(q => q.join() === p.join())).sort((a, b) => far.get(key(...b)) - far.get(key(...a))).slice(0, 1), decor: [], start, starts: [start], foes, puts: low, entry: back, goal: foes[0], cut: [...d.cut].map(k => k.split(",").map(Number)) }, !o.machine ? {} : MACH_TIMES[o.machine] ? { machine: d.solid ? { kind: o.machine, at: d.solid } : { kind: o.machine, at: d.area[0], levers: d.lever } } : { sketch: { kind: o.machine, area: d.area, lever: d.lever, solid: d.solid } });
}
export function makeMaps(o = {}) {
  o = Object.assign({ floor: 1, seed: 1, pick: 4, tries: 60, turns: 220 }, o); o.fill = [...(o.fill || FILL[o.floor])]; const r = rng(o.seed), list = [], shapes = o.shape ? [o.shape] : Object.keys(SHAPES);
  for (const shape of shapes) for (let i = 0; i < o.tries; i++) { const oo = Object.assign({}, o, { shape }); let d = draft(r, oo); if (!d) continue; let s = makeScore(d); for (let k = 0; k < o.turns; k++) { const e = nudge(r, d, oo); if (e === d) continue; const t = makeScore(e); if (t.s >= s.s) { d = e; s = t; } } if (s.s > 0) list.push({ d, s: s.s, why: s.why }); }
  list.sort((a, b) => b.s - a.s); const old = Object.values(SCENE_MAPS).map(m => m.map), out = [], count = {};
  for (const x of list) { if (out.length >= o.pick) break; const t = text(x.d); if (!o.shape && (count[x.d.shape] || 0) >= Math.max(1, Math.ceil(o.pick / 4))) continue; if (old.some(m => unlike(m, t) < 8) || out.some(y => unlike(text(y.d), t) < 9)) continue; const m = toMap(x.d, o, out.length + 1); if (mapErrors(m).length || tapCheck(m, [0]).bad.length) continue; count[x.d.shape] = (count[x.d.shape] || 0) + 1; out.push(Object.assign(x, { m })); }
  return { out, tried: list.length };
}
// 把一場場景套上草圖：最前面那隻放 B、第二隻放 b，過法要用的那樣放 1，其他的放 2。字、過法都不動
export function dress(sc, x) {
  const n = JSON.parse(JSON.stringify(sc)), need = ((n.ways || []).find(w => w.kind === "find") || {}).need, foes = n.put.filter(p => p.foe), things = n.put.filter(p => !p.foe).sort((a, b) => (b.id === need) - (a.id === need));
  if (foes.length > 3 || things.length > 3) throw new Error("草圖只排得下三隻、三樣東西"); foes.forEach((f, i) => { f.at = x.m.foes[i].slice(); }); things.forEach((t, i) => { t.at = x.m.puts[i].slice(); }); delete n.base; delete n.machine;
  return Object.assign(n, { map: x.m.map, cut: x.m.cut, high: x.m.high, lamps: x.m.lamps, start: x.m.start, decor: [] }, x.m.machine ? { machine: x.m.machine } : {}); // 機關要跟著帶，不然書架只是擋路的柱子
}
// 印成看得懂的字：空白是挖掉的，B 牠、b 小的、1 2 東西、S 影子或轉台、L 拉桿、K 書架或推車、@ 樓梯口
export function show(x) { const c = x.d.g.map((l, y) => l.map((t, X) => (x.d.cut.has(key(X, y)) ? " " : t))), put = (p, t) => { c[p[1]][p[0]] = t; }; (x.d.area || []).forEach(p => put(p, "S")); (x.d.lever || []).forEach(p => put(p, "L")); (x.d.solid || []).forEach(p => put(p, "K")); put(x.d.boss, "B"); put(x.d.side, "b"); x.d.puts.forEach((p, i) => put(p, String(i + 1))); put([3, 7], "@"); return c.map(l => l.join(" ")); }

if (process.argv[1] && /map_make\.mjs$/.test(process.argv[1])) {
  const a = process.argv.slice(2), v = k => { const i = a.indexOf("--" + k); return i < 0 ? undefined : a[i + 1]; }, o = {}; for (const k of ["floor", "seed", "pick", "tries"]) if (v(k)) o[k] = +v(k); for (const k of ["shape", "machine", "fill"]) if (v(k)) o[k] = v(k);
  if (o.shape && !SHAPES[o.shape]) { console.error("沒有這種外形：" + o.shape + "（" + Object.keys(SHAPES).join("、") + "）"); process.exit(1); } if (o.machine && !MACHINES[o.machine]) { console.error("沒有這種機關：" + o.machine + "（" + Object.keys(MACHINES).join("、") + "）"); process.exit(1); }
  let sc = null; if (v("scene")) { const [w, d] = v("scene").split("/"), L = JSON.parse(fs.readFileSync(new URL("../../../content/story/帳本.json", import.meta.url), "utf8")); sc = (((L.extend.weeks[w] || {}).cellar || {})[d] || {}).scene; if (!sc) { console.error(`帳本裡 ${v("scene")} 沒有地下場景`); process.exit(1); } o.floor = sc.floor; }
  const t = Date.now(), { out, tried } = makeMaps(o); out.forEach((x, i) => { console.log(`\n${i + 1}．外形 ${x.d.shape}　分數 ${x.s.toFixed(1)}　${x.why.join("、")}`); show(x).forEach(l => console.log("   " + l)); if (a.includes("--json")) console.log(JSON.stringify(x.m)); });
  if (sc && v("out") && out.length) { const n = dress(sc, out[0]), bad = scCheck(n); fs.writeFileSync(v("out"), JSON.stringify(n)); console.log(`\n第一張套上〈${sc.title}〉，存到 ${v("out")}　${bad.length ? "格式不過：" + bad.join("；") : "格式過了"}`); }
  console.log(`\n排了 ${tried} 張能過的，挑出 ${out.length} 張（${((Date.now() - t) / 1000).toFixed(1)} 秒）`);
}
