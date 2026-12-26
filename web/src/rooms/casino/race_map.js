// 賽道鳥瞰小圖（樣圖用，之後開跑前和跑的時候共用這一支，不要各畫一份）。
//   trackMap(t, dots) → SVG 字串。t＝shared/casino/race_track.js 的 casTrackMake；dots＝[{ d: 跑到第幾格, lane: 0～4 }]，跑的時候才給。
//   正上方看：白線＝起點、黑白格＝終點、箭頭＝方向、亮橘＝上坡（^）、暗紅＝下坡（v）、金邊＝橋上。
const DOT = ["#E8553F", "#F4C531", "#4FB84A", "#2B2B2B", "#DDF3F6"];
const f = n => n.toFixed(2);
export function trackMap(t, dots = []) {
  const pts = [];
  for (let i = 0; i <= t.L * 3; i++) { const d = Math.min(t.L - 1e-6, i / 3), q = t.lane(d, 2); pts.push({ x: q.x, y: q.y, h: q.h, c: t.cells[Math.floor(d)] }); }
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y), x0 = Math.min(...xs) - 2.5, y0 = Math.min(...ys) - 2.5, w = Math.max(...xs) - x0 + 2.5, h = Math.max(...ys) - y0 + 2.5;
  const seg = (a, b, col, wd) => `<path d="M${f(a.x)} ${f(a.y)}L${f(b.x)} ${f(b.y)}" stroke="${col}" stroke-width="${wd}" stroke-linecap="round" fill="none"/>`;
  // 地面先畫；橋整段一起畫：先整條金邊、再整條路面（一格一格畫金邊會互相蓋成一整條金色）
  const color = c => (c === "up" ? "#FF9C6A" : c === "down" ? "#6E2430" : "#C8545C");
  const pairs = pts.slice(1).map((b, k) => [pts[k], b]), runs = [];
  let run = null;
  for (const p of pairs) { if (p[0].h > 0.6) { if (!run) runs.push(run = []); run.push(p); } else run = null; }
  const surface = list => list.map(([a, b]) => seg(a, b, color(a.c), 2.8)).join("");
  const casing = list => `<path d="M${f(list[0][0].x)} ${f(list[0][0].y)}${list.map(([, b]) => `L${f(b.x)} ${f(b.y)}`).join("")}" stroke="#FFD34D" stroke-width="3.8" stroke-linejoin="round" fill="none"/>`;
  const road = surface(pairs.filter(p => p[0].h <= 0.6)) + runs.map(l => casing(l) + surface(l)).join("");
  const at = d => { const q = t.lane(d, 2); return { x: q.x, y: q.y, deg: q.方向角 * 180 / Math.PI }; };
  const mark = (d, path, extra = "") => { const p = at(d); return `<path d="${path}" transform="translate(${f(p.x)} ${f(p.y)}) rotate(${f(p.deg)})" ${extra}/>`; };
  // 方向箭頭：每 14 格一個
  let marks = "";
  for (let d = 6; d < t.L - 4; d += 14) if (t.cells[d] === "flat" || t.cells[d] === "turn") marks += mark(d, "M-.5 -.8L.6 0L-.5 .8", 'fill="none" stroke="#FFF3CF" stroke-width=".45" stroke-linecap="round" stroke-linejoin="round"');
  // 坡：上坡兩個尖朝前（白）、下坡朝後，跟樣圖一樣
  for (const s of t.slopes) for (const k of [0.33, 0.67]) marks += mark(s.from + s.cells * k, s.dir > 0 ? "M-.5 -1L.6 0L-.5 1" : "M.5 -1L-.6 0L.5 1", 'fill="none" stroke="#fff" stroke-width=".55"');
  const start = mark(0.3, "M0 -1.8V1.8", 'stroke="#fff" stroke-width="1"');
  let flag = ""; for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) flag += `<rect x="${-1 + j}" y="${f(-1.8 + i * 0.6)}" width="1" height=".6" fill="${(i + j) % 2 ? "#1d100d" : "#fff"}"/>`;
  const e = at(t.L - 1e-3); flag = `<g transform="translate(${f(e.x)} ${f(e.y)}) rotate(${f(e.deg)})">${flag}</g>`;
  // 點畫在 0,0，用 transform 擺：跑的時候只改 transform，不用整張重畫
  const runners = dots.map(o => { const q = t.lane(o.d, o.lane); return `<g data-dot="${o.lane}" class="${o.me ? "me" : ""}" transform="translate(${f(q.x)} ${f(q.y)})"><circle class="ring" r="2.5" fill="none" stroke-width=".7"/><circle r="1.7" fill="${DOT[o.lane]}" stroke="#1d100d" stroke-width=".7"/></g>`; }).join("");
  return `<svg viewBox="${f(x0)} ${f(y0)} ${f(w)} ${f(h)}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="賽道鳥瞰圖">${road}${marks}${start}${flag}${runners}</svg>`;
}
