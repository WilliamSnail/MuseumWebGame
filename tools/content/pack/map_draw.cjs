// 館外地圖的底圖：照點的位置和「畫到第幾步」畫成一張 SVG（web/public/map/town-<步>.svg）。map_pack.cjs 會叫它，不用自己跑。
// 要改畫法改這裡，改完把 VER 加一，再跑 node tools/content/pack/map_pack.cjs。圖上的名字和圖示是網頁疊上去的（web/src/rooms/ui_map.js），這裡只幫它們留空地。
// 每一塊各用自己的骰子（rng），步數或點變了，其他地方的房子和海岸不會跟著亂跳。
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const VER = 1, TAU = Math.PI * 2, C = 500, INK = "#3a2412";
const rng = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const r1 = v => Math.round(v * 10) / 10;
const poly = (L, close = true) => { let x = r1(L[0][0]), y = r1(L[0][1]), s = `M${x} ${y}l`; for (let i = 1; i < L.length; i++) { const a = r1(L[i][0]), b = r1(L[i][1]); s += (i > 1 ? " " : "") + r1(a - x) + " " + r1(b - y); x = a; y = b; } return s + (close ? "z" : ""); };
const line = (a, b) => poly([a, b], false);
const at = (a, q) => [C + Math.cos(a) * q, C + Math.sin(a) * q];

// 只跟畫出來的樣子有關的東西才算進指紋；指紋沒變就不重寫檔案
const inputOf = (spots, bend) => ({ v: VER, bend, pts: spots.filter(s => s.place !== "clip" && s.id !== "m-hall").map(s => [s.x, s.y, Math.max(String(s.short || s.name).length, s.need ? 3 : 0)]).sort((a, b) => a[0] - b[0] || a[1] - b[1]) });
const stampOf = (spots, bend) => crypto.createHash("sha1").update(JSON.stringify(inputOf(spots, bend))).digest("hex").slice(0, 8);

function drawTown(spots, bend) {
  const { pts } = inputOf(spots, bend), T = Math.max(0, Math.min(1, bend)), S = T * 2;
  const mix = (a, b, c) => (S <= 1 ? a + (b - a) * S : b + (c - b) * (S - 1)); // 三個樣子中間慢慢換
  let o = "";
  // ---------- 街的位置：整齊的方格，加一點手畫的歪 ----------
  const wob = (x, y) => [Math.sin(x * .011 + 1.3) * Math.cos(y * .009 + .4) * 15 + Math.sin(y * .021) * 5, Math.sin(y * .012 + 2.1) * Math.cos(x * .01 + 1) * 15 + Math.sin(x * .023 + 1) * 5];
  const cosG = Math.cos(-.16), sinG = Math.sin(-.16);
  const W = (u, v) => {
    const x0 = u * cosG - v * sinG, y0 = u * sinG + v * cosG, x1 = u * Math.sqrt(Math.max(.02, 1 - v * v / 2)), y1 = v * Math.sqrt(Math.max(.02, 1 - u * u / 2)), q = Math.hypot(x1, y1) || 1e-6, z = Math.pow(q, 1.12) / q;
    const w = 1.15 * Math.pow(1 - Math.min(1, q), 1.3) * mix(.6, .6, 1) * T, x2 = (x1 * Math.cos(w) - y1 * Math.sin(w)) * z, y2 = (x1 * Math.sin(w) + y1 * Math.cos(w)) * z;
    const X = C + 392 * (x0 * (1 - T) + x2 * T), Y = C + 392 * (y0 * (1 - T) + y2 * T), n = wob(X, Y), m = .75 * (1 - T * .6); return [X + n[0] * m, Y + n[1] * m];
  };
  const k = mix(1.75, .8, .1), coast = a => mix(372, 382, 388) + k * (17 * Math.sin(a * 3 + 1) + 12 * Math.sin(a * 5 + 2.2) + 8 * Math.sin(a * 11 + .6) + 4 * Math.sin(a * 23));
  const ring = (d, n = 200) => poly(Array.from({ length: n }, (_, i) => at(i / n * TAU, coast(i / n * TAU) + d)));

  // ---------- 紙 ----------
  const rp = rng(11), E = []; for (let i = 0; i <= 44; i++) E.push([6 + i * 22.4, 6 + rp() * 6]); for (let i = 1; i <= 44; i++) E.push([994 - rp() * 6, 6 + i * 22.4]); for (let i = 1; i <= 44; i++) E.push([994 - i * 22.4, 994 - rp() * 6]); for (let i = 1; i < 44; i++) E.push([6 + rp() * 6, 994 - i * 22.4]);
  const curl = mix(44, 66, 100), sheet = poly(E.filter(p => p[0] - p[1] < 994 - curl)), paper = fs.readFileSync(path.join(__dirname, "..", "..", "..", "web", "public", "map", "paper.webp")).toString("base64");
  o += `<defs><pattern id="pp" width="520" height="520" patternUnits="userSpaceOnUse"><image href="data:image/webp;base64,${paper}" width="520" height="520" preserveAspectRatio="none"/></pattern><radialGradient id="ag" r=".74"><stop offset=".5" stop-color="#e9d3a0" stop-opacity=".25"/><stop offset=".82" stop-color="#c39a5c" stop-opacity=".42"/><stop offset="1" stop-color="#6d4520" stop-opacity=".75"/></radialGradient><filter id="wb" x="-3%" y="-3%" width="106%" height="106%"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="2" seed="5"/><feDisplacementMap in="SourceGraphic" scale="3.2"/></filter><filter id="st" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".006 .008" numOctaves="4" seed="9"/><feColorMatrix values="0 0 0 0 .36  0 0 0 0 .2  0 0 0 0 .07  1.9 0 0 0 -.95"/></filter><clipPath id="pc"><path d="${sheet}"/></clipPath><linearGradient id="cu" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#f7e6b8"/><stop offset=".6" stop-color="#d9b878"/><stop offset="1" stop-color="#7a5228"/></linearGradient></defs>`;
  o += `<path d="${sheet}" fill="#ecd9ac"/><path d="${sheet}" fill="url(#pp)" opacity=".75"/><path d="${sheet}" fill="url(#ag)"/><g clip-path="url(#pc)">`;
  // 圖框：雙線、黑白刻度、格號
  let fr = "", nm = "", gl = ""; for (let i = 0; i < 20; i += 2) { const v = 40 + (i + 1) * 46 - 46; if (i) fr += `M${v} 32h46v8h-46zM${v} 960h46v8h-46zM32 ${v}h8v46h-8zM960 ${v}h8v46h-8z`; }
  for (let i = 0; i < 5; i++) { const v = 40 + i * 184 + 92; nm += `<text x="${v}" y="26">${"甲乙丙丁戊"[i]}</text><text x="${v}" y="987">${"甲乙丙丁戊"[i]}</text><text x="18" y="${v + 6}">${"壹貳參肆伍"[i]}</text><text x="982" y="${v + 6}">${"壹貳參肆伍"[i]}</text>`; if (i) gl += `M${40 + i * 184} 40V960M40 ${40 + i * 184}H960`; }
  o += `<path d="M32 32H968V968H32ZM40 40H960V960H40Z" fill="none" stroke="${INK}" stroke-width="2.2"/><path d="${fr}" fill="${INK}"/><g font-size="17" font-weight="700" text-anchor="middle" fill="${INK}">${nm}</g><path d="${gl}" stroke="${INK}" opacity=".2"/>`;

  // ---------- 島 ----------
  o += `<g filter="url(#wb)"><path d="${ring(0)}" fill="#f3e5bd" stroke="${INK}" stroke-width="4"/>`;
  const rc = rng(23), N = Math.round(mix(200, 176, 150)); let ct = "";
  for (let i = 0; i < N; i++) { const a = i / N * TAU, j = k * rc(); if (Math.abs(Math.atan2(Math.sin(a + .17), Math.cos(a + .17))) < .04) continue; ct += line(at(a, coast(a) + mix(3, 4, 5)), at(a + mix(0, .008, .016), coast(a) + mix(11 + j * 10, 16 + j * 5, 21))); } // 河口那裡斷開
  o += `<path d="${ct}" stroke="${INK}" stroke-width="${r1(mix(1.7, 2.3, 3))}" stroke-linecap="round" opacity=".75"/><path d="${ring(-7)}" fill="none" stroke="#b08a50" stroke-width="7" opacity=".35"/>`;
  for (let j = 0; j < 9; j++) { const rr = 112 + j * 33; o += `<path d="${poly(Array.from({ length: 90 }, (_, i) => { const a = i / 90 * TAU; return at(a, Math.min(coast(a) - 14, rr * (1 + (.05 + .05 * k) * Math.sin(a * 2 + j * .35) + .035 * Math.sin(a * 5 + j * .6)))); }))}" fill="none" stroke="#b0793a" stroke-width="${j % 4 ? 1.1 : 2}" opacity=".5"/>`; } // 等高線
  // 河：細細地從街裡開始，到海岸變寬
  const RV = [[398, 344], [450, 316], [520, 306], [590, 312], [660, 340], [730, 385], [800, 414], [880, 425], [960, 430]], rs = [];
  for (let i = 0; i < RV.length - 1; i++) for (let t = 0; t < 1; t += .12) { const p = [RV[Math.max(0, i - 1)], RV[i], RV[i + 1], RV[Math.min(RV.length - 1, i + 2)]], h = j => .5 * (2 * p[1][j] + (p[2][j] - p[0][j]) * t + (2 * p[0][j] - 5 * p[1][j] + 4 * p[2][j] - p[3][j]) * t * t + (3 * p[1][j] - p[0][j] - 3 * p[2][j] + p[3][j]) * t * t * t); rs.push([h(0), h(1)]); }
  const toRiver = (x, y) => rs.reduce((m, p) => Math.min(m, Math.hypot(p[0] - x, p[1] - y)), 1e9), toHall = (x, y) => Math.hypot(x - C, y - C);

  // ---------- 街廓和房子：地點的圖示和名字那兩塊留空 ----------
  const free = (x, y) => toHall(x, y) < coast(Math.atan2(y - C, x - C)) - 20 && toHall(x, y) > 118 && toRiver(x, y) > 20 && pts.every(([px, py, len]) => { const dx = Math.abs(px * 10 - x), dy = y - py * 10, n = len * 17.5 + 8; return (dx > 31 || dy < -38 || dy > 16) && (dx > n || dy <= 10 || dy > 50); });
  const GN = 8, GS = 1 / 6.6, H = { a: "", b: "", c: "", sh: "" }; let green = "", trees = "", big = "", small = "", bridge = "";
  for (let i = -GN; i < GN; i++) for (let j = -GN; j < GN; j++) {
    const rb = rng(1009 * (i + 20) + 9176 * (j + 20) + 7); rb(); const z = rb(), Q = Array.from({ length: 30 }, rb), pad = n => (n % 3 === 0 ? .026 : .012);
    const u0 = i * GS + pad(i), u1 = (i + 1) * GS - pad(i + 1), v0 = j * GS + pad(j), v1 = (j + 1) * GS - pad(j + 1);
    const quad = (a0, a1, b0, b1) => { const L = []; for (let u = 0; u <= 3; u++) L.push(W(a0 + (a1 - a0) * u / 3, b0)); for (let u = 3; u >= 0; u--) L.push(W(a0 + (a1 - a0) * u / 3, b1)); return L; };
    if (z < .1) { const q = quad(u0, u1, v0, v1); if (q.every(p => free(p[0], p[1]))) { green += poly(q); for (let u = 0; u < 8; u++) { const p = W(u0 + (u1 - u0) * (.12 + Q[u] * .76), v0 + (v1 - v0) * (.15 + Q[u + 8] * .7)); trees += `<circle cx="${r1(p[0])}" cy="${r1(p[1])}" r="${r1(2.8 + Q[u + 16] * 2.2)}"/>`; } continue; } }
    const hz = z > .55, m = z > .93 ? 1 : z > .86 ? 2 : 3, len = hz ? u1 - u0 : v1 - v0, dep = hz ? v1 - v0 : u1 - u0, l0 = hz ? u0 : v0, d0 = hz ? v0 : u0;
    for (let u = 0; u < m; u++) for (let v = 0; v < 2; v++) {
      const w = Q[u * 2 + v]; if (w < .05) continue;
      const a = l0 + len * u / m + .002, b = l0 + len * (u + 1) / m - .002, e0 = v ? d0 + dep * .54 : d0 + Q[8 + u] * .008, e1 = v ? d0 + dep - Q[12 + u] * .008 : d0 + dep * (.38 + Q[16 + u] * .1), q = hz ? quad(a, b, e0, e1) : quad(e0, e1, a, b);
      if (!q.every(p => free(p[0], p[1]))) continue; H[w < .17 ? "c" : w < .58 ? "b" : "a"] += poly(q); H.sh += poly(q.map(p => [p[0] + 2, p[1] + 2.4]));
    }
  }
  // 街：三條一條大街；小街停在河邊，大街過河的地方是橋
  for (let i = -GN; i <= GN; i++) for (const h of [0, 1]) {
    const main = i % 3 === 0; let L = [], wet = null, dry = null; const flush = () => { if (L.length > 2) { if (main) big += poly(L, false); else small += poly(L, false); } L = []; wet = dry = null; };
    for (let t = -1.3; t <= 1.3; t += .02) {
      const p = h ? W(t, i * GS) : W(i * GS, t), d = toRiver(p[0], p[1]);
      if (toHall(p[0], p[1]) >= coast(Math.atan2(p[1] - C, p[0] - C)) - (main ? 17 : 24) || toHall(p[0], p[1]) <= 96) { flush(); continue; }
      if (d <= 15) { if (!main) { flush(); continue; } (wet = wet || []).push(p); } else { if (wet && wet.length < 6) bridge += poly([dry].concat(wet, [p]).filter(Boolean), false); wet = null; dry = p; }
      L.push(p);
    }
    flush();
  }
  big += poly(Array.from({ length: 60 }, (_, i) => at(i / 60 * TAU, 104)));
  o += `<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${small}" stroke="#8a6436" stroke-width="7.6" opacity=".6"/><path d="${big}" stroke="#5b3a1a" stroke-width="18"/><path d="${small}" stroke="#fdf4d8" stroke-width="5.4"/><path d="${big}" stroke="#fdf4d8" stroke-width="14"/></g>`;
  o += `<path d="${green}" fill="#b9bf8c" stroke="#6c7646" stroke-width="1.2"/><g fill="#7f8f58" stroke="#4d5a30">${trees}</g><path d="${H.sh}" fill="#6b4620" opacity=".38"/><g stroke="#4a2e16" stroke-width="1.15" stroke-linejoin="round"><path d="${H.a}" fill="#e6cd98"/><path d="${H.b}" fill="#d6b27a"/><path d="${H.c}" fill="#b9705c"/></g>`;
  const side = (s, e) => rs.map((p, i) => { const q = rs[Math.min(rs.length - 1, i + 1)], b = rs[Math.max(0, i - 1)], n = Math.hypot(q[0] - b[0], q[1] - b[1]) || 1, w = (Math.min(1, i / 16) * 11.5 + .6 + e) * s; return [p[0] - (q[1] - b[1]) / n * w, p[1] + (q[0] - b[0]) / n * w]; }), river = e => poly(side(1, e).concat(side(-1, e).reverse()));
  o += `<clipPath id="ic"><path d="${ring(3)}"/></clipPath><g clip-path="url(#ic)"><path d="${river(2.4)}" fill="${INK}"/><path d="${river(0)}" fill="#b5c7bb"/><path d="${poly(rs.slice(9), false)}" fill="none" stroke="#71897f" stroke-width="1.2" stroke-dasharray="22 13"/></g>${bridge ? `<path d="${bridge}" fill="none" stroke="${INK}" stroke-width="18.5"/><path d="${bridge}" fill="none" stroke="#fdf4d8" stroke-width="13"/>` : ""}`;

  // ---------- 館 ----------
  const rh = rng(41), hr = (a, q) => at(a, q + mix(1, .45, 0) * (7 * Math.sin(a * 2 + .7) + 5 * Math.sin(a * 3 + 2.4) + 2 * Math.sin(a * 7))), hall = q => poly(Array.from({ length: 90 }, (_, i) => hr(i / 90 * TAU, q))); let hc = "";
  for (let i = 0; i < 120; i++) { const a = i / 120 * TAU, d = rh() * 8; if (Math.sin(a - .35) >= mix(.12, -.45, -2)) hc += line(hr(a, 95), hr(a, 100 + d)); }
  o += `<path d="${hall(94)}" fill="#f8ecc8" stroke="${INK}" stroke-width="2"/>${T ? `<path d="${hall(85)}" fill="none" stroke="${INK}" opacity="${r1(T * 6) / 10}"/>` : ""}<path d="${hc}" stroke="#4d3015" stroke-width="1.4" opacity=".6"/>`;
  o += `<g transform="translate(500 510) scale(1.04)" stroke="${INK}" stroke-width="2.8" stroke-linejoin="round"><ellipse cy="36" rx="76" ry="9" fill="#7a5227" opacity=".35" stroke="none"/><path d="M-68 28H68V37H-68Z" fill="#dcc08a"/><path d="M-60 28V-16H60V28Z" fill="#f4e4ba"/><path d="M-40 -16V-38H40V-16Z" fill="#ead09a"/><path d="M-68 -14L0 -50L68 -14Z" fill="#a4574a"/><path d="M-25 -39Q-25 -72 0 -74Q25 -72 25 -39Z" fill="#8d9b84"/><path d="M0 -74V-86"/><circle cy="-24" r="7" fill="#f4e4ba"/>${[-50, -32, -14, 14, 32, 50].map(x => `<path d="M${x - 4} 26V-10H${x + 4}V26Z" fill="#fff4d2" stroke-width="1.8"/>`).join("")}<path d="M-8 28V4Q0 -5 8 4V28Z" fill="${INK}"/></g></g>`;
  // 圖名、指北針、折痕、翹起來的紙角
  o += `<path d="M58 58H206V128H58Z" fill="#f6e8c4" stroke="${INK}" stroke-width="2.4"/><path d="M64 64H200V122H64Z" fill="none" stroke="${INK}"/><text x="132" y="104" font-size="31" font-weight="900" text-anchor="middle" fill="${INK}">館外全圖</text>`;
  o += `<g transform="translate(862 125)" stroke="${INK}" stroke-width="1.8"><circle r="46" fill="#f6e8c4"/><circle r="37" fill="none"/>${Array.from({ length: 16 }, (_, i) => `<path d="M0 -46V${i % 4 ? -41 : -33}" transform="rotate(${i * 22.5})"/>`).join("")}<path d="M0 -34L8 0H-8Z" fill="#9C2A22"/><path d="M0 34L8 0H-8Z" fill="#fdf4d8"/><circle r="3.5" fill="${INK}"/></g>`;
  o += `<rect width="1000" height="1000" filter="url(#st)" opacity=".42"/><path d="M500 0V1000M0 520H1000" stroke="#6b4420" stroke-width="2.4" opacity=".2"/><path d="M503 0V1000M0 523H1000" stroke="#fff6da" stroke-width="2" opacity=".45"/></g>`;
  o += `<path d="${sheet}" fill="none" stroke="#5b3817" stroke-width="2.6" opacity=".7"/><path d="M${r1(994 - curl)} 8Q${r1(994 - curl * .86)} ${r1(curl * .5)} ${r1(998 - curl)} ${r1(curl)}Q${r1(994 - curl * .5)} ${r1(curl * .86)} 991 ${r1(curl + 6)}Z" fill="url(#cu)" stroke="#5b3817" stroke-width="2.2"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" width="1000" height="1000" font-family="'Noto Serif TC','Songti TC',PMingLiU,serif"><!-- ${stampOf(spots, bend)} -->${o}</svg>\n`;
}
module.exports = { drawTown, stampOf };
