// ================================================================
//  看馬的兩張大圖（翊文 12-27）：賽道圖（上面看下去）和高低圖（從旁邊看）。手機、電腦共用。
//  只算位置、回 svg 字串，不碰畫面（test/web/race_board.test.cjs 拿每壹條賽道來算字有沒有疊到）。
//    boardMap(t, W, H, fs)、boardRoute(t, W, H, fs) → { svg, boxes, lost }
//    t：casTrackMake 做的賽道（可以轉過）。boxes：每個字牌佔的方框。lost：放不下的字牌名字。
//  兩張圖的彎道號碼、上下坡、橋是同壹份（boardFacts），對得起來。fs 是畫面上最小的字（px），不在圖裡縮小。
// ================================================================
const UP = "#FF9A3C", DOWN = "#57B4F0", ROAD = "#F3EBD8", DARK = "#0B1F15", STEP = 4; // STEP：每格取幾個點
const HIGH = 1.2; // 比這個高就是橋上
const f1 = n => n.toFixed(1);
// 字寬估寬壹點：中文 1、數字和符號 0.66、空白 0.3
export const textWidth = (t, fs) => [...t].reduce((n, c) => n + (c === " " ? 0.3 : /[\u2E80-\uFFEF▲▼]/.test(c) ? 1 : 0.66), 0) * fs;

const line = (d, color, wide, more = "") => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${wide}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
const text = (x, y, t, fs, fill, more = "") => `<text x="${f1(x)}" y="${f1(y + fs * 0.36)}" text-anchor="middle" font-size="${f1(fs)}" font-weight="900" fill="${fill}" ${more}>${t}</text>`;
const pill = (cx, cy, w, h, fill, ink, t, fs) => `<rect x="${f1(cx - w / 2)}" y="${f1(cy - h / 2)}" width="${f1(w)}" height="${f1(h)}" rx="${f1(h / 2)}" fill="${fill}" stroke="${DARK}" stroke-width="1.5"/>` + text(cx, cy, t, fs, ink);
const circle = (cx, cy, r, n, fs) => `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r)}" fill="#1D4B8F" stroke="#fff" stroke-width="1.5"/>` + text(cx, cy, n, fs, "#fff");

const cache = new WeakMap();
export function boardFacts(t) {
  if (cache.has(t)) return cache.get(t);
  const pts = []; for (let d = 0; d <= t.L * STEP; d++) { const p = t.at(d / STEP); pts.push([p.x, p.y, p.h]); }
  const n = pts.length - 1;
  const bridges = []; let from = null;
  pts.forEach((p, i) => { if (p[2] > HIGH) { if (from == null) from = i; } else if (from != null) { bridges.push([from, i - 1]); from = null; } });
  if (from != null) bridges.push([from, n]);
  // 彎：方向壹直在變的壹段；連在壹起的大彎照規則給的彎數拆開
  const head = i => { const q = pts[Math.min(n, i + 1)], o = pts[Math.max(0, i - 1)]; return Math.atan2(q[1] - o[1], q[0] - o[0]); };
  const turnBy = i => { const d = head(i) - head(i - 1); return Math.atan2(Math.sin(d), Math.cos(d)); };
  const bend = (a, b) => { let s = 0; for (let i = a + 1; i <= b; i++) s += turnBy(i); return Math.abs(s); };
  const corners = []; let run = null;
  const close = () => { if (run && Math.abs(run.sum) > 0.6) corners.push([run.a, run.b]); run = null; };
  for (let i = 1; i <= n; i++) {
    const d = turnBy(i);
    if (Math.abs(d) > 0.02) {
      if (run && Math.sign(d) !== run.sign) close();
      if (!run) run = { a: i, b: i, sum: 0, sign: Math.sign(d) };
      run.sum += d; run.b = i;
    } else if (run && i - run.b > 2) close();
  }
  close();
  while (corners.length && corners.length < t.turns) {
    let best = 0; corners.forEach((c, i) => { if (bend(...c) > bend(...corners[best])) best = i; });
    const [a, b] = corners[best], m = (a + b) >> 1; corners.splice(best, 1, [a, m], [m + 1, b]);
  }
  const slopes = t.slopes.map(s => ({ a: s.from * STEP, b: Math.min(n, (s.from + s.cells) * STEP), cells: s.cells, up: s.dir > 0 }));
  const facts = { pts, corners, bridges, slopes };
  cache.set(t, facts);
  return facts;
}

// 周圍的格點，由近到遠排好（算壹次記著）
const near = new Map();
function rings(max) {
  const size = Math.ceil(max / 64) * 64;
  if (!near.has(size)) {
    const list = [];
    for (let y = -size; y <= size; y += 3) for (let x = -size; x <= size; x += 3) list.push([x, y, Math.hypot(x, y)]);
    near.set(size, list.sort((a, b) => a[2] - b[2]));
  }
  return near.get(size);
}

// 放字牌：在整張圖裡找離 at 最近、不疊到別的字牌的位置；先找也不壓到路的
function placer(W, H, road, roadWide) {
  const boxes = [], lost = [];
  const free = r => r.x0 >= 1 && r.y0 >= 1 && r.x1 <= W - 1 && r.y1 <= H - 1 && !boxes.some(b => r.x0 < b.x1 && r.x1 > b.x0 && r.y0 < b.y1 && r.y1 > b.y0);
  // 這個方框蓋住幾個路的取樣點
  const hides = r => road.reduce((n, p) => n + (p[0] > r.x0 - roadWide / 2 && p[0] < r.x1 + roadWide / 2 && p[1] > r.y0 - roadWide / 2 && p[1] < r.y1 + roadWide / 2 ? 1 : 0), 0);
  const take = (name, cx, cy, w, h) => { boxes.push({ name, x0: cx - w / 2, y0: cy - h / 2, x1: cx + w / 2, y1: cy + h / 2 }); return [cx, cy]; };
  const find = (at, w, h, avoidRoad, reach, wrong) => {
    let best = null, least = Infinity;
    for (const [dx, dy, dist] of rings(Math.max(W, H))) { // 由近到遠
      if (best && dist > reach) break; // 太遠了就挑蓋住最少的
      const x = at[0] + dx, y = at[1] + dy, r = { x0: x - w / 2 - 1, y0: y - h / 2 - 1, x1: x + w / 2 + 1, y1: y + h / 2 + 1 };
      if (!free(r)) continue;
      if (!avoidRoad) return [x, y];
      const cost = hides(r) * 8 + dist / 8 + (wrong && wrong(x, y) ? 1000 : 0); // wrong：放在那裡會被看成別人的（寧可壓到路）；再來才是不蓋路、靠近
      if (cost < least) { least = cost; best = [x, y]; if (cost === dist / 8) break; }
    }
    return best;
  };
  const put = (name, at, w, h, avoidRoad = true, reach = h * 10, wrong) => { const p = find(at, w, h, avoidRoad, reach, wrong); if (!p) { lost.push(name); return null; } return take(name, p[0], p[1], w, h); };
  return { boxes, lost, put, take };
}
// 拉到字牌邊上的虛線
const leader = (at, p, gap) => (Math.hypot(p[0] - at[0], p[1] - at[1]) > gap ? line(`M${f1(at[0])} ${f1(at[1])}L${f1(p[0])} ${f1(p[1])}`, ROAD, 1.5, 'stroke-dasharray="3 3"') : "");

export function boardMap(t, W, H, fs) {
  const F = boardFacts(t), r = Math.round(fs * (H < 160 ? 0.6 : 0.65)), th = Math.round(fs * (H < 160 ? 1.25 : 1.5)), wide = Math.max(8, Math.round(fs * 0.7));
  // 四邊留壹點放字牌的空。框是扁的、賽道是高的（或反過來）就整條轉 90 度，圖才大
  const padX = fs * 1.8, padY = fs * 1.2;
  const span = list => Math.max(...list) - Math.min(...list) || 1;
  const fit = q => Math.min((W - 2 * padX) / span(q.map(p => p[0])), (H - 2 * padY) / span(q.map(p => p[1])));
  // 這是示意圖，不照比例：橫的直的各自拉滿框。轉不轉 90 度看哪邊變形得少
  const turned = F.pts.map(p => [p[1], -p[0]]);
  const scale = q => [(W - 2 * padX) / span(q.map(p => p[0])), (H - 2 * padY) / span(q.map(p => p[1]))];
  const bent = q => Math.abs(Math.log(scale(q)[0] / scale(q)[1]));
  const Q = bent(turned) < bent(F.pts) ? turned : F.pts;
  const x0 = Math.min(...Q.map(p => p[0])), y0 = Math.min(...Q.map(p => p[1])), [kx, ky] = scale(Q), ox = padX, oy = padY;
  const S = Q.map(p => [ox + (p[0] - x0) * kx, oy + (p[1] - y0) * ky]), n = S.length - 1;
  const path = (a, b) => S.slice(a, b + 1).map((p, i) => (i ? "L" : "M") + f1(p[0]) + " " + f1(p[1])).join("");
  const butt = 'style="stroke-linecap:butt"';
  let g = line(path(0, n), DARK, wide + 5) + line(path(0, n), ROAD, wide);
  for (const s of F.slopes) g += line(path(s.a, s.b), s.up ? UP : DOWN, wide + 1, s.up ? 'class="bd-up"' : "");
  for (const [a, b] of F.bridges) {
    g += line(path(a, b), DARK, wide + 8, butt) + line(path(a, b), "#E9C77B", wide + 3, butt) + line(path(a, b), ROAD, wide - 3);
    for (const s of F.slopes) { const i = Math.max(a, s.a), j = Math.min(b, s.b); if (j > i) g += line(path(i, j), s.up ? UP : DOWN, wide - 3, butt); }
  }
  const arrow = (i, size) => { const p = S[i], q = S[Math.min(n, i + 2)], o = S[Math.max(0, i - 2)], deg = Math.atan2(q[1] - o[1], q[0] - o[0]) * 180 / Math.PI; return `<path d="M${-size} ${-size}L${size * 0.6} 0L${-size} ${size}" fill="none" stroke="${DARK}" stroke-width="2" transform="translate(${f1(p[0])} ${f1(p[1])}) rotate(${f1(deg)})"/>`; };
  for (const k of [0.08, 0.3, 0.52, 0.74, 0.92]) g += arrow(Math.round(k * n), wide * 0.3);

  const P = placer(W, H, S, wide);
  let tags = "", leads = ""; // 虛線全部畫在字牌底下，才不會從號碼上面穿過去
  // 起終點旗子先佔位
  const loop = Math.hypot(S[0][0] - S[n][0], S[0][1] - S[n][1]) < wide;
  const flag = (name, p, fill) => { const fw = fs, fh = Math.round(fs * 1.5), c = P.put(name, [p[0] + fw / 2, p[1] - fh / 2], fw, fh, false); if (!c) return ""; const x = c[0] - fw / 2, y = c[1] + fh / 2; return `<path d="M${f1(x + 1)} ${f1(y)}v${-fh}" stroke="#fff" stroke-width="2"/><path d="M${f1(x + 2)} ${f1(y - fh)}h${fw - 3}v${f1(fh * 0.5)}h${-(fw - 3)}z" fill="${fill}" stroke="${DARK}" stroke-width="1.2"/>`; };
  const flags = flag("起旗", S[0], "#2F9E5B") + flag("終旗", S[n], "#C8322A");
  // 彎的號碼：放在那個彎的路旁邊、拉壹條虛線；路旁沒地方才壓在路上（蓋住路會看不出形狀）
  const mids = F.corners.map(([a, b]) => S[Math.round((a + b) / 2)]);
  F.corners.forEach((c, i) => {
    const at = mids[i], p = P.put(`彎${i + 1}`, at, r * 2, r * 2, true, r * 8, (x, y) => mids.some(m => Math.hypot(x - m[0], y - m[1]) < Math.hypot(x - at[0], y - at[1]) - 4)); // 號碼貼自己的彎：不能比較靠近別的彎（不然順序看起來像 1、4、2、3）
    if (p) leads += leader(at, p, r); if (p) tags += `<g class="bd-turn">${circle(p[0], p[1], r, i + 1, fs)}</g>`;
  });
  const tag = (name, at, t2, fill, ink) => {
    const tw = textWidth(t2, fs) + (H < 160 ? fs * 0.5 : fs), p = P.put(name, at, tw, th);
    if (p) leads += leader(at, p, th); if (p) tags += pill(p[0], p[1], tw, th, fill, ink, t2, fs);
  };
  if (loop) tag("起終點", S[0], H < 160 ? "起終點" : "起點也是終點", "#FFF3D6", "#160C04");
  else { tag("起點", S[0], "起點", "#2F9E5B", "#fff"); tag("終點", S[n], "終點", "#C8322A", "#fff"); }
  F.slopes.forEach((s, i) => tag(`坡${i + 1}`, S[(s.a + s.b) >> 1], H < 160 ? `${s.up ? "▲" : "▼"}${s.cells}` : W < 480 ? `${s.up ? "▲" : "▼"}${s.cells}格` : `${s.up ? "▲ 上坡" : "▼ 下坡"} ${s.cells} 格`, s.up ? UP : DOWN, "#160C04"));
  F.bridges.forEach(([a, b], i) => tag(`橋${i + 1}`, S[(a + b) >> 1], "橋", "#E9C77B", "#2A1608"));
  return { svg: `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${g}${leads}${flags}${tags}</svg>`, boxes: P.boxes, lost: P.lost, road: S };
}

// 橫著排成壹排：擠到就往兩邊推，推不出框
function spread(list, lo, hi) {
  list.sort((a, b) => a.x - b.x);
  for (let k = 0; k < 80; k++) {
    for (let i = 1; i < list.length; i++) {
      const need = (list[i].w + list[i - 1].w) / 2 + 1, gap = list[i].x - list[i - 1].x;
      if (gap < need) { const m = (need - gap) / 2; list[i - 1].x -= m; list[i].x += m; }
    }
    for (const t of list) t.x = Math.max(lo + t.w / 2, Math.min(hi - t.w / 2, t.x));
  }
  return list;
}

export function boardRoute(t, W, H, fs) {
  const F = boardFacts(t), n = F.pts.length - 1, r = Math.round(fs * 0.7), th = Math.round(fs * 1.4);
  const hs = F.pts.map(p => p[2]), lo = Math.min(...hs), hi = Math.max(...hs), pad = fs * 2 + 6;
  const top = th * 2 + 8, numY = H - r - 2, base = Math.max(top + 6, numY - r - fs * 1.2);
  const X = i => pad + (W - 2 * pad) * i / n, Y = i => base - (base - top) * (hs[i] - lo) / (hi - lo || 1);
  const path = (a, b) => { let d = ""; for (let i = a; i <= b; i++) d += (i === a ? "M" : "L") + f1(X(i)) + " " + f1(Y(i)); return d; };
  const boxes = [], lost = [], box = (name, x, y, w, h) => boxes.push({ name, x0: x - w / 2, y0: y - h / 2, x1: x + w / 2, y1: y + h / 2 });
  let g = `<path d="${path(0, n)}L${f1(X(n))} ${f1(base + 5)}L${f1(X(0))} ${f1(base + 5)}z" fill="${DARK}" opacity=".55"/>`, over = "";

  const nums = spread(F.corners.map(([a, b], i) => ({ i: i + 1, at: (a + b) >> 1, x: X((a + b) / 2), w: 2 * r })), 2, W - 2);
  for (const q of nums) {
    g += line(`M${f1(X(q.at))} ${f1(Y(q.at))}V${f1(base + 3)}L${f1(q.x)} ${f1(numY - r)}`, "#8FB8E8", 1, 'stroke-dasharray="2 3"');
    box(`彎${q.i}`, q.x, numY, 2 * r, 2 * r); over += circle(q.x, numY, r, q.i, fs);
  }
  g += line(path(0, n), DARK, 11);
  for (const [a, b] of F.bridges) g += line(path(a, b), "#E9C77B", 10, 'style="stroke-linecap:butt"');
  g += line(path(0, n), ROAD, 5.5);
  for (const s of F.slopes) g += line(path(s.a, s.b), s.up ? UP : DOWN, 8);

  // 坡的牌子排在最上面壹排；長的排不下就用短的
  const full = s => `${s.up ? "▲ 上坡" : "▼ 下坡"} ${s.cells} 格`, short = s => `${s.up ? "▲" : "▼"}${s.cells}格`;
  const sum = say => F.slopes.reduce((m, s) => m + textWidth(say(s), fs) + fs * 0.8 + 1, 0);
  const say = sum(full) <= W - 8 ? full : short;
  const tops = spread(F.slopes.map((s, i) => ({ i, s, say: say(s), x: X((s.a + s.b) / 2), w: textWidth(say(s), fs) + fs * 0.8 })), 2, W - 2);
  for (const q of tops) { box(`坡${q.i + 1}`, q.x, th / 2 + 2, q.w, th); over += pill(q.x, th / 2 + 2, q.w, th, q.s.up ? UP : DOWN, "#160C04", q.say, fs); }
  // 起點、終點放在圖的左右兩邊，跟路壹樣高
  const side = (name, x, y) => { const w = fs * 2; box(name, x, y, w, th); over += text(x, y, name, fs, name === "起點" ? "#8FE3B0" : "#FF9C8C", `stroke="${DARK}" stroke-width="3" paint-order="stroke"`); };
  side("起點", fs + 2, Math.max(top, Y(0))); side("終點", W - fs - 2, Math.max(top, Y(n)));
  // 橋的牌子放在橋下面；下面沒位置就放上面
  F.bridges.forEach(([a, b], i) => {
    const w = textWidth("橋", fs) + fs, x = X((a + b) / 2), y = Y((a + b) >> 1);
    const hit = (cx, cy) => boxes.some(q => cx - w / 2 < q.x1 && cx + w / 2 > q.x0 && cy - th / 2 < q.y1 && cy + th / 2 > q.y0);
    // 先橋正下方、正上方，再往兩邊挪
    let at = null;
    for (let dx = 0; dx <= W / 2 && !at; dx += 4) for (const cx of [x - dx, x + dx]) {
      const cy = [y + 6 + th / 2, y - 6 - th / 2].find(v => !hit(cx, v) && v + th / 2 <= H && v - th / 2 >= 0 && cx - w / 2 >= 1 && cx + w / 2 <= W - 1);
      if (cy != null) { at = [cx, cy]; break; }
    }
    if (!at) { lost.push(`橋${i + 1}`); return; }
    box(`橋${i + 1}`, at[0], at[1], w, th); over += pill(at[0], at[1], w, th, "#E9C77B", "#2A1608", "橋", fs);
  });
  return { svg: `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${g}${over}</svg>`, boxes, lost };
}
