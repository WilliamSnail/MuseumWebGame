// ================================================================
//  地下重造（決定 0207）：壹個場景的立體畫面。規則全部在 shared/cellar/board.js，這裡只照 s 畫、把事件 ev 演出來。
//    makeBoardView({ s, art, on })  → { sync, play, pick, at, show, free, … }；art ＝每個隊員、怪物、東西的圖（board_ui.js 準備）
//    sync(ui)     照 s 擺好：立牌、暗的格子、地上的記號（圓點、波浪、高處、會被打到）
//    play(ev, s)  照順序演；數字和字（DOM）交給 on.pop、on.banner
//    pick(x, y)   點到什麼：先看點到哪壹格（走得到的空格優先），再看立牌
//  鏡頭固定不轉。壹個方向的影子只有「你」那盞燈（壹盞會投影子的燈）。
// ================================================================
import { AmbientLight, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DirectionalLight, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, OrthographicCamera, PointLight, Points, PointsMaterial, Scene, SpotLight, Vector3 } from "three";
import { makeCap } from "./board_caps.js";
import { sway } from "./board_hats.js";
import { bdBlocked, bdDanger, bdHigh, bdLit, bdReach, bdTile, bdTouch } from "../../../../shared/cellar/board.js";
import { canvasOf, clothCanvas, coverBack, dotTex, easeIn, freeAll, hop, linear, loadImg, makeDecals, makeFaces, planks, plane, seeded, stage, standee, texOf, tileTex } from "./gl_kit.js";
import { scStray } from "../../../../shared/cellar/scene.js";
import { makeWater } from "./board_water.js";
import { makeWax } from "./board_wax.js";
import { makeFx } from "./board_fx.js";

export const LV = 0.6; // 高壹階有多高
const WALL = 1.25, LOW = 0.42, DIP = 0.2; // LOW：地圖中間的牆只做矮櫃那麼高，不然站在後面的隊員只看得到帽子（12-22 招領走道）
// 每層的地板、牆、光（美術統籌 12-22 定的）。top：地圖中間的牆，頂面多暗（跟地板要分得開）
const LOOK = {
  1: { floor: "map-b1", wall: "/cellar/kit/stone.webp", tone: [1, 0.96, 0.9], lamp: "#ffb45e", sky: "#9a8fb8" },
  2: { own: 2, top: 0.8, back: 0.7, tone: [0.76, 0.79, 0.85], lamp: "#e4ecff", sky: "#8f9dc0" }, // own：這層有自己的壹套圖（tools/assets/cellar_layers.py）
  3: { own: 3, n: 2, top: 1, tone: [1.05, 1, 0.95], lamp: "#ffd98a", sky: "#8f8f88" }, // n：地板圖是幾格乘幾格
  4: { own: 4, litter: "/cellar_board/litter-4.webp", top: 0.9, back: 1.25, tone: [1.1, 1.08, 1], lamp: "#ffc25a", sky: "#9a8a72" },
  5: { pale: 1, floor: "map-b5", wall: "/cellar_fight/map-b5.webp", top: 0.4, tone: [0.5, 0.485, 0.475], lamp: "#ffffff", sky: "#c8c4d0" },
};
const picTex = (im, w, h) => (im ? texOf(canvasOf(w, h, g => g.drawImage(im, 0, 0, w, h))) : null);
// 電腦上地圖轉壹點點，看得到架子的側面，高低才分得出來（翊文 12-24：「稍微一點點點的轉個角度」）；手機格子小，不轉
const TURN = () => (innerWidth > 760 ? 6 * Math.PI / 180 : 0);
const DARK = [0.3, 0.33, 0.52]; // 暗的格子：整格連側面都蓋壹層深藍

// ---------- 地上的記號（形狀都不壹樣，不靠顏色也分得出來） ----------
const dot = dark => g => { g.beginPath(); g.arc(64, 64, dark ? 20 : 15, 0, 7); g.lineWidth = dark ? 13 : 11; g.strokeStyle = "#120c0a"; g.stroke(); if (dark) { g.lineWidth = 7; g.strokeStyle = "#fff"; g.stroke(); } else { g.fillStyle = "#fff"; g.fill(); } };
// 走到這裡就推得到牠：圓點外面加壹圈金色（翊文 12-22：「我什麼粉色還有動作，介面上看不出來」）
const touch = hot => g => { g.beginPath(); g.arc(64, 64, 34, 0, 7); g.lineWidth = 17; g.strokeStyle = "#120c0a"; g.stroke(); g.lineWidth = 10; g.strokeStyle = "#ffd257"; g.stroke(); g.beginPath(); g.arc(64, 64, 15, 0, 7); g.fillStyle = hot ? "#ff6f58" : "#fff"; g.fill(); g.lineWidth = 4; g.strokeStyle = "#120c0a"; g.stroke(); };
const risky = g => { g.beginPath(); g.arc(32, 94, 11, 0, 7); g.lineWidth = 6; g.strokeStyle = "#120c0a"; g.stroke(); g.fillStyle = "#fff"; g.fill(); }; // 走得到，但是會被打
const hatch = (label, red) => g => {
  const c = red ? ["#170202f0", "#e8402c", "#a32a1e"] : ["#0c0319f0", "#8f5fe0", "#5b2f9a"]; // 先墊壹層深的：跟亮地板的明暗才分得開（以前只差 1.01 倍，只靠顏色分）
  g.save(); g.beginPath(); g.rect(4, 4, 120, 120); g.clip(); g.fillStyle = c[0]; g.fillRect(0, 0, 128, 128); g.strokeStyle = c[1]; g.lineWidth = 4; for (let i = -128; i < 128; i += 32) { g.beginPath(); if (red) { g.moveTo(i, 128); g.lineTo(i + 128, 0); } else { g.moveTo(i, 0); g.lineTo(i + 128, 128); } g.stroke(); } g.restore(); if (!label) return;
  g.beginPath(); g.arc(94, 34, 29, 0, 7); g.fillStyle = c[2]; g.fill(); g.lineWidth = 5; g.strokeStyle = "#fff"; g.stroke(); g.font = "bold 36px sans-serif"; g.textAlign = "center"; g.fillStyle = "#fff"; g.fillText(label, 93, 47);
};
const edge = red => g => { const r = g.createLinearGradient(0, 0, 0, 128); r.addColorStop(0, red ? "#ff5a4200" : "#b27bff00"); r.addColorStop(0.42, red ? "#ff6b52" : "#c49bff"); r.addColorStop(0.5, "#fff"); r.addColorStop(0.58, red ? "#ff6b52" : "#c49bff"); r.addColorStop(1, red ? "#ff5a4200" : "#b27bff00"); g.fillStyle = r; g.fillRect(0, 0, 128, 128); };
const shade = g => { const r = g.createLinearGradient(0, 0, 0, 128); r.addColorStop(0, "#0a020200"); r.addColorStop(0.5, "#0a0202e6"); r.addColorStop(1, "#0a020200"); g.fillStyle = r; g.fillRect(0, 0, 128, 128); };
const ring = (color, w, dash) => g => { g.beginPath(); g.arc(64, 64, 50, 0, 7); if (dash) g.setLineDash(dash); g.lineWidth = w + 5; g.strokeStyle = "#120c0a"; g.stroke(); g.lineWidth = w; g.strokeStyle = color; g.stroke(); };
const up = n => g => { g.font = "bold 30px sans-serif"; g.lineWidth = 8; g.strokeStyle = "#241208"; g.fillStyle = "#ffe6b0"; g.strokeText("▲".repeat(n), 8, 36); g.fillText("▲".repeat(n), 8, 36); };
const arrow = dir => g => { g.translate(64, 64); g.rotate(dir * Math.PI / 2); g.beginPath(); g.moveTo(-40, -13); g.lineTo(6, -13); g.lineTo(6, -34); g.lineTo(48, 0); g.lineTo(6, 34); g.lineTo(6, 13); g.lineTo(-40, 13); g.closePath(); g.fillStyle = "#ffd257"; g.strokeStyle = "#241208"; g.lineWidth = 7; g.stroke(); g.fill(); };

export async function makeBoardView({ s: first, art, on = {}, floor = 1, me = null, tint: hue = null }) {
  let s = first, sized = [1, 1]; const st = stage(), look = LOOK[floor] || LOOK[1], H = s.map.length, W = s.map[0].length;
  const scene = new Scene(); scene.onBeforeRender = () => { if (wax) wax.step(); }; scene.background = new Color("#0f0b0e"); const back = await coverBack(scene, 1.7);
  const cam = new OrthographicCamera(-1, 1, 1, -1, 0.1, 60), world = new Group(), props = new Group(), pieces = new Map(), marks = makeDecals(W * H * 2), now = makeDecals(W * H); scene.add(world, props, marks.group, now.group);
  const wx = x => x - (W - 1) / 2, wz = y => y - (H - 1) / 2, topOf = (x, y) => bdHigh(s, x, y) * LV - (bdTile(s, x, y) === "~" ? DIP : 0), spot = (x, y, dy = 0) => new Vector3(wx(x), topOf(x, y) + dy, wz(y));
  const EDGE = 0.36, wallTop = y => (y === 0 ? WALL : LOW); // 最後面那排是真的牆
  const own = k => (look.own ? loadImg(`/cellar_board/layer-${look.own}-${k}.webp`) : null), cloth = look.own === 2, [imBack, imBlock, imTop, imCloth, imHang] = await Promise.all([own("back"), own("block"), own("top"), cloth ? loadImg("/cellar_board/sheet-top.webp") : null, cloth ? loadImg("/cellar_board/sheet-hang.webp") : null]), imLitter = look.litter ? await loadImg(look.litter) : null;
  const [imFloor, imWall, imLamp, imNight] = await Promise.all([own("floor") || loadImg(`/cellar_fight/${look.floor}.webp`), look.wall ? loadImg(look.wall) : null, loadImg("/cellar/lantern.webp"), loadImg("/cellar_board/prop-nightlight.webp")]), [imSide, imFrame] = await Promise.all([own("side") || loadImg("/cellar_board/crate-side.webp"), loadImg("/cellar_board/frame-wood.webp")]);

  // ---------- 燈 ----------
  const amb = new AmbientLight(look.sky, 2.1), sun = new DirectionalLight("#ffe9cf", 0.75), you = new SpotLight(look.lamp, 60, 9, 1.05, 1, 1.5), glow = new PointLight(look.lamp, 7, 3.2, 1.5);
  sun.position.set(-4, 9, 6); you.castShadow = true; you.shadow.mapSize.set(1024, 1024); you.shadow.bias = -0.002; you.shadow.normalBias = 0.03; you.shadow.camera.near = 0.5; you.shadow.camera.far = 12; scene.add(amb, sun, you, you.target, glow);

  // ---------- 地圖 ----------
  let board = null, papers = null, wax = null; const water = makeWater();
  function build() {
    if (board) freeAll(board); if (wax) { wax.free(); scene.remove(wax.group); } wax = makeWax({ s, W, H, imFloor, n: look.n || 3, light: !!look.pale, wx, wz, topOf });
    const F = makeFaces(), N = look.n || 3, third = (x, y) => { const u = x / N, v = 1 - y / N, k = 1 / N; return [[u, v - k], [u + k, v - k], [u + k, v], [u, v]]; }, g = 0.485, B = -0.95;
    const front = (mat, x, y, from, to, tag, tone) => F.quad(mat, [[wx(x) - g, from, wz(y) + g], [wx(x) + g, from, wz(y) + g], [wx(x) + g, to, wz(y) + g], [wx(x) - g, to, wz(y) + g]], [0, 0, 1], mat === "side" ? [[x, 1 - Math.min(1, to - from)], [x + 1, 1 - Math.min(1, to - from)], [x + 1, 1], [x, 1]] : [[x / 2, 0], [x / 2 + 0.5, 0], [x / 2 + 0.5, (to - from) / 2], [x / 2, (to - from) / 2]], tag, tone); // 側面的圖上緣有銅釘，要對齊最上面
    const flat = (mat, x, y, h, uv, tag, tone, k = g) => F.quad(mat, [[wx(x) - k, h, wz(y) + k], [wx(x) + k, h, wz(y) + k], [wx(x) + k, h, wz(y) - k], [wx(x) - k, h, wz(y) - k]], [0, 1, 0], uv, tag, tone);
    const right = (mat, x, y, from, to, tag, tone, k = g) => F.quad(mat, [[wx(x) + k, from, wz(y) + k], [wx(x) + k, from, wz(y) - k], [wx(x) + k, to, wz(y) - k], [wx(x) + k, to, wz(y) + k]], [1, 0, 0], mat === "side" ? [[y, 1 - Math.min(1, to - from)], [y + 1, 1 - Math.min(1, to - from)], [y + 1, 1], [y, 1]] : [[0, 0], [1, 0], [1, 1], [0, 1]], tag, tone); // 轉了角度才看得到
    const rimF = (x, y, h, tag, tone, k = g) => F.quad("trim", [[wx(x) - k, h - 0.045, wz(y) + g + 0.012], [wx(x) + k, h - 0.045, wz(y) + g + 0.012], [wx(x) + k, h + 0.012, wz(y) + g - 0.02], [wx(x) - k, h + 0.012, wz(y) + g - 0.02]], [0, 0.6, 0.8], unit, tag, tone), rimR = (x, y, h, tag, tone, k = g) => F.quad("trim", [[wx(x) + k + 0.012, h - 0.045, wz(y) + k], [wx(x) + k + 0.012, h - 0.045, wz(y) - k], [wx(x) + k - 0.02, h + 0.012, wz(y) - k], [wx(x) + k - 0.02, h + 0.012, wz(y) + k]], [0.8, 0.6, 0], unit, tag, tone); // 上緣的亮邊：前面、右邊
    const unit = [[0, 0], [1, 0], [1, 1], [0, 1]], side = (x, y) => (x + 1 >= W ? 9 : bdTile(s, x + 1, y) === "#" ? wallTop(y) : topOf(x + 1, y)), bottom = (x, y) => (y + 1 >= H ? B : bdTile(s, x, y + 1) === "#" ? 9 : topOf(x, y + 1));
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const t = bdTile(s, x, y), tag = x + "," + y, h = topOf(x, y), hi = bdHigh(s, x, y);
      if (t === "#") { const top = wallTop(y); flat(imTop ? "top" : "wall", x, y, top, imTop ? unit : third(x, y), null, look.top || 0.55, 0.5); const b = y + 1 >= H ? B : topOf(x, y + 1); if (!(y + 1 < H && bdTile(s, x, y + 1) === "#")) { if (imBlock && y) F.quad("block", [[wx(x) - 0.5, b, wz(y) + g], [wx(x) + 0.5, b, wz(y) + g], [wx(x) + 0.5, top, wz(y) + g], [wx(x) - 0.5, top, wz(y) + g]], [0, 0, 1], unit, null, 0.95); else if (imBack) F.quad("back", [[wx(x) - 0.5, b, wz(y) + g], [wx(x) + 0.5, b, wz(y) + g], [wx(x) + 0.5, top, wz(y) + g], [wx(x) - 0.5, top, wz(y) + g]], [0, 0, 1], [[x / W, 0], [(x + 1) / W, 0], [(x + 1) / W, 0.8], [x / W, 0.8]], null, 0.95); else front("wall", x, y, b, top, null, 0.9); if (y) rimF(x, y, top, null, EDGE, 0.5); } const r = side(x, y); if (r < top) { right(imBlock && y ? "block" : imBack && !imBlock ? "back" : "wall", x, y, r, top, null, look.pale ? 0.52 : 0.8, 0.5); if (y) rimR(x, y, top, null, EDGE * 0.8, 0.5); } continue; }
      if (t === "~") { flat("water", x, y, h, [[x, -y - 1], [x + 1, -y - 1], [x + 1, -y], [x, -y]], tag, 1, 0.5); F.quad("side", [[wx(x) - 0.5, h, wz(y) - 0.5], [wx(x) + 0.5, h, wz(y) - 0.5], [wx(x) + 0.5, h + DIP, wz(y) - 0.5], [wx(x) - 0.5, h + DIP, wz(y) - 0.5]], [0, 0, 1], unit, tag, 0.6); if (x && bdTile(s, x - 1, y) !== "~") F.quad("side", [[wx(x) - 0.5, h, wz(y) + 0.5], [wx(x) - 0.5, h, wz(y) - 0.5], [wx(x) - 0.5, h + DIP, wz(y) - 0.5], [wx(x) - 0.5, h + DIP, wz(y) + 0.5]], [1, 0, 0], unit, tag, 0.5); continue; }
      if (t === "=") { flat("wax", x, y, h, wax.uv(x, y), tag, look.pale ? 0.8 : 1.2, 0.5); flat("gloss", x, y, h + 0.004, wax.uv(x, y), null, 1, 0.5); } else flat("floor", x, y, h, third(x, y), tag, hi === 2 ? 1.22 : hi ? 1.1 : (x + y) % 2 ? 0.93 : 1);
      if (t === "%") { // 白布：地上壹塊，前面再垂壹片，站進去的人只露出上半身
        flat("cloth", x, y, h + 0.03, unit, tag, 1, 0.47); const z = wz(y) + 0.4, l = wx(x) - 0.47, r = wx(x) + 0.47, top = h + 0.36;
        F.quad("drape", [[l, h, z + 0.05], [r, h, z + 0.05], [r, top, z], [l, top, z]], [0, 0.3, 1], unit, tag, 1);
      }
      const b = bottom(x, y); if (b < h) front("side", x, y, b, h, tag, 0.85);
      if (hi && b < h) rimF(x, y, h, tag, 1); // 高處的亮邊
      const r = side(x, y); if (r < h) { right("side", x, y, r, h, tag, 0.7); if (hi) rimR(x, y, h, tag, 0.8); }
    }
    // 地上散著的紙（look.litter：一張圖 2×2 種）：同壹張地圖每次都在壹樣的地方；水上、有東西的格子、樓梯口不放
    if (imLitter && !papers) { // 只排壹次：打到壹半地圖重蓋，紙不會跳到別的地方
      const r = seeded(W * 131 + H * 17 + [...s.map.join("")].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7)), full = new Set([...s.things, ...s.units].map(o => o.x + "," + o.y).concat((s.decor || []).map(d => d[1] + "," + d[2]))), spots = [];
      for (let y = 0; y < H - 1; y++) for (let x = 0; x < W; x++) { const t = bdTile(s, x, y); if ((t !== "~" && t !== "=" && t !== "%") && !(t === "#" && y === 0) && !full.has(x + "," + y)) spots.push([x, y, r()]); }
      const pick = []; spots.sort((a, b) => a[2] - b[2]).forEach(([x, y]) => { if (pick.length < 7 && pick.every(p => Math.abs(p[0] - x) + Math.abs(p[1] - y) > 1)) pick.push([x, y]); });
      papers = pick.map(p => p.concat(r(), r(), r(), r()));
    }
    if (papers) papers.forEach(([x, y, ra, rk, rx, rz], i) => { if (bdTile(s, x, y) === "~") return; const wall = bdTile(s, x, y) === "#", h = (wall ? wallTop(y) : topOf(x, y)) + 0.012, a = ra * 6.28, k = 0.5 + rk * 0.08, cx = wx(x) + (rx - 0.5) * 0.16, cz = wz(y) + (rz - 0.5) * 0.12, p = (u, v) => [cx + (u * Math.cos(a) - v * Math.sin(a)) * k, h, cz + (u * Math.sin(a) + v * Math.cos(a)) * k], u0 = (i % 2) / 2, v0 = (i >> 1) % 2 / 2; F.quad("litter", [p(-1, 1), p(1, 1), p(1, -1), p(-1, -1)], [0, 1, 0], [[u0, v0], [u0 + 0.5, v0], [u0 + 0.5, v0 + 0.5], [u0, v0 + 0.5]], wall ? null : x + "," + y, 0.9); });
    // 箱子：後面的牆、左右和前面的木框
    const zb = wz(0) - 0.5, zf = wz(H - 1) + 0.5, xl = wx(0) - 0.5, xr = wx(W - 1) + 0.5, rim = 0.3, up1 = 0.34;
    if (imBack) F.quad("back", [[xl, 0, zb], [xr, 0, zb], [xr, 1.55, zb], [xl, 1.55, zb]], [0, 0, 1], unit, null, look.back || 0.95); else F.quad("wall", [[xl, B, zb], [xr, B, zb], [xr, 1.55, zb], [xl, 1.55, zb]], [0, 0, 1], [[0, 0], [3.2, 0], [3.2, 1.1], [0, 1.1]], null, 0.72);
    const slab = (a, b, c, d, y) => { const up = d - c > b - a, n = (up ? d - c : b - a) / 2.4; F.quad("wood", [[a, y, d], [b, y, d], [b, y, c], [a, y, c]], [0, 1, 0], up ? [[0, 0], [0, 1], [n, 1], [n, 0]] : [[0, 0], [n, 0], [n, 1], [0, 1]], null, 1.05); }; // 外框的圖上下有金邊：直的那兩條要轉 90 度
    slab(xl - rim, xl, zb - rim, zf + rim, up1); slab(xr, xr + rim, zb - rim, zf + rim, up1); slab(xl - rim, xr + rim, zb - rim, zb, 1.55); slab(xl - rim, xr + rim, zf, zf + rim * 0.7, up1 - 0.36);
    F.quad("wood", [[xl - rim, B - 0.5, zf + rim * 0.7], [xr + rim, B - 0.5, zf + rim * 0.7], [xr + rim, up1 - 0.36, zf + rim * 0.7], [xl - rim, up1 - 0.36, zf + rim * 0.7]], [0, 0, 1], [[0, 0], [3.2, 0], [3.2, 1], [0, 1]], null, 0.75);
    // 箱子的右邊外面、左邊裡面：轉了角度才看得到
    F.quad("wood", [[xr + rim, B - 0.5, zf + rim * 0.7], [xr + rim, B - 0.5, zb - rim], [xr + rim, up1, zb - rim], [xr + rim, up1, zf + rim * 0.7]], [1, 0, 0], [[0, 0], [3.6, 0], [3.6, 1], [0, 1]], null, 0.6); F.quad("wood", [[xr + rim, up1, zb], [xr + rim, up1, zb - rim], [xr + rim, 1.55, zb - rim], [xr + rim, 1.55, zb]], [1, 0, 0], [[0, 0], [0.2, 0], [0.2, 1], [0, 1]], null, 0.6); F.quad("wood", [[xl, 0, zf], [xl, 0, zb], [xl, up1, zb], [xl, up1, zf]], [1, 0, 0], [[0, 0], [3.6, 0], [3.6, 0.4], [0, 0.4]], null, 0.7);
    const lam = (o, k = {}) => new MeshLambertMaterial(Object.assign({ vertexColors: true, side: DoubleSide }, o, k));
    const mats = { floor: lam({ map: tileTex(imFloor) }), wall: lam({ map: tileTex(imWall) }), back: lam({ map: picTex(imBack, 1400, 200) }), block: lam({ map: picTex(imBlock, 256, 108) }), top: lam({ map: picTex(imTop, 256, 256) }), side: lam({ map: imSide ? tileTex(imSide) : planks(3, "#7d5636", "#4a2f1e") }), wood: lam({ map: imFrame ? tileTex(imFrame) : planks(8, "#8a5f3b", "#53351f") }), water: water.mat, wax: lam({ map: wax ? wax.base : null, depthWrite: false }), gloss: new MeshBasicMaterial({ map: wax ? wax.gloss : null, transparent: true, depthWrite: false, side: DoubleSide }), cloth: lam({ map: picTex(imCloth, 256, 256) || texOf(clothCanvas(false)) }), drape: lam({ map: picTex(imHang, 256, 256) || texOf(clothCanvas(true)), transparent: true, alphaTest: 0.4 }), litter: lam({ map: picTex(imLitter, 512, 512), transparent: true, depthWrite: false }), trim: new MeshBasicMaterial({ vertexColors: true, color: "#ffe2a4", side: DoubleSide }) }; board = F.build(mats);
    world.add(board); tint();
    if (wax) { scene.add(wax.group); board.children.forEach(m => { if (m.material === mats.gloss) m.renderOrder = -1; if (m.material === mats.back && imBack) m.userData.wide = true; }); wax.reflect(board.children.filter(m => m.userData.wide), 0.5); }
  }
  const tint = () => board.userData.tint(tag => { const [x, y] = tag.split(",").map(Number), k = bdLit(s, x, y) ? look.tone : DARK; return k; });

  // ---------- 立牌 ----------
  const discUs = new CylinderGeometry(0.3, 0.33, 0.07, 22), discFoe = new CylinderGeometry(0.44, 0.49, 0.06, 4), sizeOf = u => (u.kind === "you" ? 1.08 : u.kind === "pepe" ? 1.14 : u.big ? 1.72 : 1.08);
  function makePiece(u) {
    const g = new Group(), k = sizeOf(u), pic = standee(art.tex(u), k), base = new Mesh(u.side === "us" ? discUs : discFoe, new MeshLambertMaterial({ color: u.side === "us" ? (hue ? hue(u.owner) : u.kind === "you" ? "#e0b04a" : "#b98a34") : "#4b2b40" })), body = new Group();
    pic.rotation.x = -0.42; pic.position.set(0, k * 0.46, 0.02); if (u.side === "foe") base.rotation.y = Math.PI / 4; base.position.y = 0.035; base.receiveShadow = true; body.add(pic); g.add(body, base); g.userData = { pic, base, body, k, id: u.id, face: "" }; pic.userData.lamp = u.kind === "you"; props.add(g); g.position.copy(spot(u.x, u.y)); return g;
  }
  // 地上的東西：小紙板，撿起來就不見
  const thingAt = new Map();
  function syncThings() {
    for (const t of s.things) {
      const show = !t.held && !t.gone && !t.low; let g = thingAt.get(t.id);
      if (!show) { if (g) { freeAll(g); thingAt.delete(t.id); } continue; }
      if (!g) { g = new Group(); const k = t.solid ? 0.98 : 0.6, pic = standee(art.thing(t), k, { glow: 0.5 }); pic.rotation.x = -0.42; pic.position.y = k * 0.48; g.add(pic); props.add(g); thingAt.set(t.id, g); }
      g.position.copy(spot(t.x, t.y)); g.position.z -= 0.12;
    }
  }
  // 拿在手上的：縮小、亮著，貼在拿的那隻旁邊跟著走（翊文 12-24：「目前誰握有這個東西不明顯」）
  const handAt = new Map(), HAND = { x: 0.38, y: 0.4, z: 0.2, size: 0.54 }; let halo = null;
  const handPic = t => { const m = standee(art.thing(t), HAND.size, { glow: 0.95 }); m.rotation.x = -0.42; m.castShadow = false; m.renderOrder = 3;
    const g = new Mesh(plane, new MeshBasicMaterial({ map: (halo = halo || dotTex()), color: "#ffc24a", transparent: true, opacity: 0.85, depthWrite: false })); g.scale.set(1.75, 1.75, 1); g.position.z = -0.03; m.add(g); return m; }; // 後面一圈金光：暗的地方也看得到
  function syncHands() {
    const n = {};
    for (const t of s.things) {
      const g = t.held && !t.gone && pieces.get(t.held), old = handAt.get(t.id), host = g && g.userData.body; if (old && old.parent !== host) { freeAll(old); handAt.delete(t.id); } if (!host) continue;
      if (!handAt.has(t.id)) { const m = handPic(t); host.add(m); handAt.set(t.id, m); } const i = n[t.held] = (n[t.held] || 0) + 1; handAt.get(t.id).position.set(HAND.x - (i - 1) * 0.72, HAND.y, HAND.z); // 拿兩樣：左右各壹樣
    }
  }
  // 給動畫用：拿起來、遞、還的時候，先把原本那壹張收掉，飛到了再貼上
  const hands = { sync: syncHands, pic: id => { const t = s.things.find(x => x.id === id); return t ? handPic(t) : null; }, at: id => { const g = pieces.get(id); return g ? g.position.clone().add(new Vector3(HAND.x, HAND.y, HAND.z)) : null; },
    off(id) { const g = thingAt.get(id), m = handAt.get(id), p = g ? g.position.clone().add(new Vector3(0, 0.28, 0)) : null; if (g) { freeAll(g); thingAt.delete(id); } if (m) { freeAll(m); handAt.delete(id); } return p; } };
  // 常設房的擺設：靠後面的牆，或放在牆頭上。只是好看，不擋路、點不到（號碼機例外：board_ui.js 蓋壹顆鈕）
  const decor = new Group(), stray = scStray(s, me); let odd = null; props.add(decor);
  for (const [i, [k, x0, y0]] of (s.decor || []).entries()) { const [x, y] = stray && stray.i === i ? [stray.x, stray.y] : [x0, y0], onWall = bdTile(s, x, y) === "#", d = art.thing({ art: k }), z = 0.86, m = standee(d, z, { glow: 0.22 }); m.rotation.x = -0.3; m.position.set(wx(x), (onWall ? wallTop(y) : topOf(x, y)) + z * 0.47, wz(y) - (onWall ? 0.05 : 0.4)); m.castShadow = false; m.userData.art = k; decor.add(m); if (stray && stray.i === i) odd = m; }
  // 有人站在它後面：變淡，臉才不會被擋住（原本位置的都在裡面，擋不到什麼）
  function thin() { if (!odd) return; const on = s.units.some(u => !u.gone && u.x === stray.x && u.y === stray.y - 1), m = odd.material; m.opacity = on ? 0.3 : 1; m.alphaTest = on ? 0.05 : 0.3; m.depthWrite = !on; }
  const lampGroup = new Group(); props.add(lampGroup);
  let lampN = 0; // 小夜燈會多放：只加新的
  function buildLamps() { for (const [x, y, kind] of s.lamps.slice(lampN)) { lampN++; const p = new PointLight(look.lamp, 8, 4.2, 1.5), pic = standee(texOf(art.canvas(kind === "night" ? imNight : imLamp, { edge: 0 })), 0.46, { glow: 0.95 }); p.position.copy(spot(x, y, 0.85)); pic.rotation.x = -0.42; pic.position.copy(spot(x, y, 0.62)); pic.position.x += 0.3; pic.position.z -= 0.28; pic.castShadow = false; pic.userData.lamp = kind === "night" ? "night" : "lamp"; lampGroup.add(p, pic); } }

  // ---------- 照規則的狀態擺好 ----------
  let ui = { sel: null, focus: null, reach: true, preview: null, aim: null };
  function sync(next) {
    if (next) ui = Object.assign(ui, next);
    for (const u of s.units) {
      let g = pieces.get(u.id); if (u.gone) { if (g) { freeAll(g); pieces.delete(u.id); } continue; }
      if (!g) { g = makePiece(u); pieces.set(u.id, g); } g.position.copy(spot(u.x, u.y)); pose(g, u);
    }
    for (const [id, g] of pieces) if (!s.units.some(u => u.id === id)) { freeAll(g); pieces.delete(id); }
    // 前後站在壹起：左右各讓壹點，兩隻都看得到臉（變半透明會疊成壹團）；只有大的整個擋住後面，才淡壹點
    for (const u of s.units) { const g = pieces.get(u.id); if (!g) continue; const near = (dy, big) => s.units.some(v => !v.gone && !v.down && v !== u && v.x === u.x && v.y === u.y + dy && !!v.big === big); if (u.down) continue; const off = u.big ? 0 : near(-1, false) ? 0.15 : near(1, false) ? -0.15 : 0; g.userData.body.position.x = off; g.userData.off = off; const pickd = s.units.find(v => v.id === ui.sel), front = pickd && !pickd.gone && u !== pickd && u.x === pickd.x && u.y === pickd.y + 1; const hides = u.big && s.units.some(v => !v.gone && v.x === u.x && (v.y === u.y - 1 || v.y === u.y - 2)); g.userData.pic.material.opacity = front ? 0.5 : hides ? 0.78 : 1; }
    syncThings(); syncHands(); thin(); if (wax) { const all = []; props.traverse(o => { if (o.isMesh && (o.geometry === plane && o.material.emissiveMap || o.userData.cap3d)) all.push(o); }); wax.reflect(all); } tint(); light(); drawMarks(); st.kick();
  }
  // 立體的帽子：換了帽子（帽盒）就換壹頂，戴回舊的那種就拿掉
  function wear(g, u) { const c = art.cap ? art.cap(u) : null, d = g.userData, key = c ? c.key : ""; if (d.capKey !== key) { if (d.cap) { d.body.remove(d.cap); d.cap.traverse(o => { if (o.material) o.material.dispose(); }); d.cap = null; } if (c) { d.cap = makeCap({ tex: c.tex, geo: c.geo, up: c.up, turn: c.turn, alive: c.alive, spot: c.spot, k: d.k, pic: d.pic }); d.body.add(d.cap); } d.capKey = key; } if (d.cap) d.cap.userData.cap.rest(); }
  // 隊員自己亮壹點、少吃燈的顏色（我們就是用顏色叫牠們的）
  function pose(g, u) { const { pic, body, k } = g.userData, face = art.face(u); if (g.userData.face !== face) { const t = art.tex(u); pic.material.map = t; pic.material.emissiveMap = t; g.userData.face = face; } wear(g, u); body.rotation.set(0, 0, u.down ? 1.25 : 0); body.position.set(u.down ? 0.34 : 0, u.down ? 0.12 : 0, 0); body.scale.setScalar(1); pic.position.set(0, k * 0.46, 0.02); const st1 = (ui.state || {})[u.id], spent = u.side === "us" && s.mode === "turn" && !s.over && (st1 ? st1 === "none" || st1 === "fin" : u.acted); pic.material.color.set(u.wet ? "#9fc4e6" : spent ? "#6f6a72" : "#ffffff"); pic.material.emissiveIntensity = spent ? 0.1 : u.side === "us" ? 0.62 : 0.36; if (u.side === "us" && !spent && !u.wet) pic.material.color.set("#b9b2bd"); if (u.side === "us") g.userData.base.material.color.set(spent ? "#4d4750" : u.kind === "you" ? "#e0b04a" : "#b98a34"); } // 這回合做過事的變灰：壹眼看得出還有誰沒動
  function light() { const y = s.units.find(u => u.kind === "you" && u.id === (ui.lead || "you")) || s.units.find(u => u.kind === "you"); if (!y) return; const p = pieces.has(y.id) ? pieces.get(y.id).position : spot(y.x, y.y), dim = Math.max(0.35, 1 + (s.dim || 0) * 0.3); you.position.set(p.x + 0.5, p.y + 3.6, p.z + 1.5); you.target.position.set(p.x, p.y, p.z - 0.4); you.intensity = 60 * dim; glow.position.set(p.x + 0.2, p.y + 0.9, p.z + 0.45); glow.intensity = 7 * dim; }
  // 每壹塊壹樣高的地方只標壹個（最前面、最左邊那格），不然記號黏成壹片
  const peaks = () => { const seen = new Set(), out = []; for (let y = H - 1; y >= 0; y--) for (let x = 0; x < W; x++) { const n = bdHigh(s, x, y); if (!n || bdTile(s, x, y) === "#" || seen.has(x + "," + y)) continue; out.push([x, y, n]); const q = [[x, y]]; seen.add(x + "," + y); while (q.length) { const [a, b] = q.pop(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = (a + dx) + "," + (b + dy); if (!seen.has(k) && bdHigh(s, a + dx, b + dy) === n && bdTile(s, a + dx, b + dy) !== "#") { seen.add(k); q.push([a + dx, b + dy]); } } } } return out; };
  const put = (x, y, id, draw, size, order) => marks.put(id, draw, wx(x), topOf(x, y), wz(y), size, order);
  function drawMarks() {
    marks.clear(); const u = s.units.find(v => v.id === ui.sel && !v.gone);
    peaks().forEach(([x, y, n]) => put(x, y, "up" + n, up(n), 0.94, 1));
    s.things.filter(t => !t.held && !t.gone && !t.low && !t.seen).forEach(t => put(t.x, t.y, "thing", ring("#eadfc4", 6, [16, 12]), 0.84, 1)); // 還沒看過的東西：虛線圈
    if (s.over) return;
    const pv = ui.preview;
    if (s.mode === "turn") {
      const cells = new Map(); (pv && pv.danger ? pv.danger : bdDanger(s)).forEach(d => { const k = d.x + "," + d.y, o = cells.get(k) || { n: 0, san: 0, hide: false, by: new Set() }; o.by.add(d.by); if (d.n == null) o.hide = true; else { o.n += d.n; o.san += d.san || 0; } cells.set(k, o); });
      const tell = new Set([...cells.values()].flatMap(o => [...o.by])), only = tell.size > 1 && tell.has(ui.focus) ? ui.focus : null; // 兩隻以上要動手：點了誰就只亮誰的
      cells.forEach((o, k) => { const [x, y] = k.split(",").map(Number), red = o.n > 0 || o.hide; let t = o.hide ? "？" : "−" + (o.n || o.san); const who = s.units.some(v => !v.gone && v.x === x && v.y === y), dim = only && !o.by.has(only); if (who) t = ""; put(x, y, (dim ? "soft" : "hit") + red + t, hatch(t, red), 0.98, 2);
        [[0, -1, 0], [0, 1, 0], [-1, 0, 1], [1, 0, 1]].forEach(([dx, dy, up]) => { const v = cells.get((x + dx) + "," + (y + dy)); if (dim || (v && (v.n > 0 || v.hide) === red)) return; marks.put("rimdark", shade, wx(x) + dx * 0.53, topOf(x, y) + 0.005, wz(y) + dy * 0.53, 1.12, 2, up ? Math.PI / 2 : 0, 0.2); marks.put("rim" + red, edge(red), wx(x) + dx * 0.485, topOf(x, y) + 0.01, wz(y) + dy * 0.485, 1.06, 3, up ? Math.PI / 2 : 0, 0.17); }); }); // 只描整塊的外框：看得出是同壹招打的範圍
      if (u && !u.moved && !u.down && ui.reach && !ui.aim) bdReach(s, u).forEach(p => { const dark = !bdLit(s, p.x, p.y) && u.color !== "dark" && !(u.light > 0); const hot = cells.has(p.x + "," + p.y); if (!u.acted && bdTouch(s, u, p.x, p.y)) put(p.x, p.y, "touch" + hot, touch(hot), 0.8, 3); else if (hot) put(p.x, p.y, "risky", risky, 0.94, 3); else put(p.x, p.y, "dot" + dark, dot(dark), 0.72, 3); }); marks.fade(id => id.startsWith("dot"), 0.78);
      marks.fade(id => id.startsWith("soft"), 0.3);
    }
    if (s.mode === "turn") s.units.filter(v => /^(todo|walked|go)$/.test((ui.state || {})[v.id]) && !v.gone && v !== u).forEach(v => { const fresh = ui.state[v.id] === "todo"; put(v.x, v.y, "todo" + fresh, ring(fresh ? "#a6e36e" : "#7cc8ff", 8), 0.92, 3); }); // 還能動的：腳下的圈跟隊員那排的標籤同色，待命綠、走過了藍
    if (me && hue) s.units.filter(v => v.side === "us" && v.owner !== me && !v.gone && !v.down).forEach(v => put(v.x, v.y, "who" + hue(v.owner), ring(hue(v.owner), 7), 0.98, 3)); // 別人的：腳下是他的顏色
    if (u) put(u.x, u.y, "sel", ring("#ffd257", 9), 1.02, 3);
    const f = s.units.find(v => v.id === ui.focus && !v.gone && v.side === "foe"); if (f) put(f.x, f.y, "focus", ring("#ff9a86", 7, [22, 10]), 1.1, 3);
    (ui.aim || []).forEach(([x, y]) => put(x, y, "aim", ring("#8ff0b8", 9, [18, 12]), 0.96, 4)); // 道具：可以點的地方
    if (pv && pv.arrow) put(pv.arrow.x, pv.arrow.y, "arrow" + pv.arrow.dir, arrow(pv.arrow.dir), 0.9, 4);
  }

  // ---------- 鏡頭 ----------
  const shake = new Vector3(); let zoom = 1, zoomAt = new Vector3();
  function fit(w, h) {
    sized = [w, h]; const a = w / h, turn = TURN(), sn = Math.sin(turn), cs = Math.cos(turn), need = (W + 0.42) * cs + (H - 0.6) * sn, tall = 8.1 * (cs + 0.55 * sn), vw = Math.max(need, tall * a), k = vw / 2 / zoom; cam.left = -k; cam.right = k; cam.top = k / a; cam.bottom = -k / a;
    const c = zoomAt.clone().multiplyScalar(1 - 1 / zoom); cam.position.set(c.x + shake.x + 11.66 * sn, 13 + c.y + shake.y, c.z - 0.5 + 11.66 * cs); cam.lookAt(c.x + shake.x, c.y + shake.y, c.z - 0.5); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }
  const at = (x, y, dy = 0, free = null) => { const r = st.canvas.getBoundingClientRect(), v = (free || spot(x, y, dy)).clone(); if (free) v.y += dy; v.project(cam); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; };
  // 點到誰：格子優先（高的、前面的先），不在格子上才看立牌的身體，最後才找最近的
  function pick(px, py) {
    const o0 = at(0, 0, 0, new Vector3()), ex = at(0, 0, 0, new Vector3(1, 0, 0)).map((v, i) => v - o0[i]), ez = at(0, 0, 0, new Vector3(0, 0, 1)).map((v, i) => v - o0[i]), det = ex[0] * ez[1] - ex[1] * ez[0], cw = Math.hypot(...ex), ch = Math.abs(ez[1]), u = s.units.find(v => v.id === ui.sel), can = new Set(u && !u.down && (s.mode === "walk" || !u.moved) ? bdReach(s, u).map(p => p.x + "," + p.y) : []);
    const inside = (dx, dy) => Math.abs((dx * ez[1] - dy * ez[0]) / det) <= 0.5 && Math.abs((ex[0] * dy - ex[1] * dx) / det) <= 0.5; let cell = null; // 格子是斜的：換算成往右幾格、往前幾格
    for (let y = H - 1; y >= 0 && !cell; y--) for (let x = 0; x < W; x++) { if (bdTile(s, x, y) === "#") continue; const [cx, cy] = at(x, y); if (inside(px - cx, py - cy)) { cell = { x, y }; break; } }
    const has = c => s.units.find(v => !v.gone && v.x === c.x && v.y === c.y), info = c => { const o = has(c); return { cell: c, unit: o || null, thing: s.things.find(t => !t.held && !t.gone && !t.low && t.x === c.x && t.y === c.y) || null, can: can.has(c.x + "," + c.y) }; };
    const free = cell && can.has(cell.x + "," + cell.y); if (cell && (has(cell) || info(cell).thing || (s.mode === "turn" && free))) return info(cell);
    const bodies = s.units.filter(v => !v.gone && !(free && v.side === "us")) /* 走得到的格子贏過隊友的上半身：要換隊員點牠的腳下或下面的卡 */.map(v => { const k = sizeOf(v), [cx, cy] = at(v.x, v.y), tall = k * ch * 1.2; return { v, in: Math.abs(px - cx) <= k * cw * 0.36 + 4 && py <= cy + 6 && py >= cy - tall }; }).filter(b => b.in).sort((a, b) => b.v.y - a.v.y);
    if (bodies.length) return info({ x: bodies[0].v.x, y: bodies[0].v.y });
    if (cell) return info(cell);
    let best = null; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { if (bdBlocked(s, x, y)) continue; const [cx, cy] = at(x, y), d = Math.hypot(px - cx, (py - cy) * 1.2); if (d < 44 && (!best || d < best.d)) best = { d, x, y }; }
    return best ? Object.assign(info({ x: best.x, y: best.y }), { near: true }) : null; // near：不在那格上，只是離得最近
  }
  // 滑鼠底下是什麼：誰手上拿的、燈、地上的東西、怪物、擺設。{ thing, by }、{ lamp }、{ foe } 或 { decor }；沒有就 null
  function under(px, py) {
    const cw = Math.abs(at(0, 0, 0, new Vector3(1, 0, 0))[0] - at(0, 0, 0, new Vector3())[0]), w = new Vector3(), on = (m, k) => { const [x, y] = at(0, 0, 0, m.getWorldPosition(w)); return Math.abs(px - x) <= cw * k / 2 && Math.abs(py - y) <= cw * k / 2; };
    for (const [id, m] of handAt) if (on(m, 0.6)) { const t = s.things.find(x => x.id === id); return { thing: t, by: t.held }; }
    const l = lampGroup.children.find(m => m.userData.lamp && on(m, 0.5)); if (l) return { lamp: l.userData.lamp }; // 燈畫得比那壹格高：先問燈，不然會說成後面那壹格的東西
    const p = pick(px, py), t = p && (p.thing || (p.unit && s.things.find(x => x.held === p.unit.id && !x.gone))); if (t && !p.near) return { thing: t, by: t.held || null }; if (p && p.unit && !p.near) return p.unit.side === "foe" ? { foe: p.unit } : null;
    const d = decor.children.find(m => on(m, 0.86)); return d ? { decor: d.userData.art } : null;
  }

  build(); buildLamps();
  // 空氣裡的灰塵：燈照得到的地方才看得見
  const N = 34, dust = new Points(new BufferGeometry(), new PointsMaterial({ map: dotTex(), color: "#ffe2b0", size: 3, sizeAttenuation: false, transparent: true, opacity: 0.42, depthWrite: false })), dr = seeded(floor * 31), motes = Array.from({ length: N }, () => [dr() * 5 - 2.5, 0.3 + dr() * 1.7, dr() * 4.4 - 2.2, dr() * 6.28, 0.5 + dr()]); dust.geometry.setAttribute("position", new BufferAttribute(new Float32Array(N * 3), 3)); dust.frustumCulled = false; scene.add(dust);
  const flames = lampGroup.children.filter(o => o.isPointLight);
  // 有人在玩的時候：水在流、燈火輕輕晃、灰塵飄、怪物微微喘氣。k 快停時降到 0，回到原來的樣子
  st.live((t, k) => {
    sway(t, k); // 觸手帽的觸手
    water.time(t); const f = 1 + k * (Math.sin(t * 7.3) * 0.035 + Math.sin(t * 12.7) * 0.025); glow.intensity = 7 * f * Math.max(0.35, 1 + (s.dim || 0) * 0.3); flames.forEach((p, i) => { p.intensity = 8 * (1 + k * Math.sin(t * 6.1 + i * 2) * 0.07); });
    const p = dust.geometry.attributes.position, c = you.target.position; motes.forEach((m, i) => p.setXYZ(i, c.x + m[0] + Math.sin(t * 0.35 * m[4] + m[3]) * 0.4, c.y + 0.1 + ((m[1] + t * 0.05 * m[4]) % 1.9), c.z + m[2] + Math.cos(t * 0.3 * m[4] + m[3]) * 0.3)); p.needsUpdate = true;
    for (const u of s.units) { const g = pieces.get(u.id); if (g && u.side === "foe" && !u.quiet && !u.gone) g.userData.pic.scale.set(g.userData.k * (1 - k * 0.012 * Math.sin(t * 2.6 + u.x)), g.userData.k * (1 + k * 0.022 * Math.sin(t * 2.6 + u.x)), 1); }
  });
  const view = { draw(ren) { ren.render(scene, cam); if (view.over) view.over(ren); }, over: null, scene, cam, props, pieces, spot, wx, wz, topOf, at, pick, under, sync, light, drawMarks, look,
    async warn() { await st.run(1.05, (e, t) => marks.fade(id => /^(hit|rim)/.test(id), 0.35 + 0.65 * Math.abs(Math.cos(t * Math.PI * 3))), linear); marks.fade(id => /^(hit|rim)/.test(id), 1); }, // 亮招：閃三下就停
    // 牠真的出手的那壹刻：先讓那幾格亮壹下（數字不寫），回傳收掉的函式
    async strike(list, red) { now.clear(); list.forEach(([x, y]) => { now.put("s" + red, hatch("", red), wx(x), topOf(x, y) + 0.01, wz(y), 0.98, 4); }); await st.run(0.24, (e, t) => now.fade(() => true, 0.45 + 0.55 * hop(t)), linear); return () => st.run(0.3, e => now.fade(() => true, 1 - e)).then(() => { now.clear(); now.fade(() => true, 1); }); },
    hands, hush() { marks.clear(); st.kick(); }, add(u) { if (!pieces.has(u.id)) pieces.set(u.id, makePiece(u)); return pieces.get(u.id); },
    get s() { return s; }, set(next) { s = next; }, rebuild: build, moreLamps: buildLamps,
    fit(w, h) { st.size(w, h); back.fit(w, h); fit(w, h); }, refit: () => fit(...sized),
    async shake(n = 0.09, sec = 0.26) { await st.run(sec, (e, t) => { shake.set(Math.sin(t * 34) * n * (1 - t), Math.cos(t * 27) * n * 0.6 * (1 - t), 0); fit(...sized); }, linear); shake.set(0, 0, 0); fit(...sized); },
    async push(x, y, to = 1.25, sec = 0.4) { zoomAt = spot(x, y); const from = zoom; await st.run(sec, e => { zoom = from + (to - from) * e; fit(...sized); }); },
    async arrive(full = false) { // full：第一次進這間，鏡頭先帶去看牠；再來壹次就直接亮起來
      const o = s.units.find(u => u.side === "us" && !u.gone) || { x: 3, y: H - 1 }, foe = s.units.find(u => u.side === "foe" && !u.gone && !u.extra && !u.minion) || s.things.find(t => t.id === s.goalAt), A = spot(o.x, o.y), B = foe ? spot(foe.x, foe.y) : A, R = W + H, far = (x, y) => Math.hypot(x - o.x, y - o.y), wave = (d, t) => { const v = Math.max(0, Math.min(1, (t * (R + 2) * 0.62 - d) / 1.6)); return v * v * (3 - 2 * v); };
      const clear = (t, a, z) => { const v = Math.max(0, Math.min(1, (t - a) / (z - a))); return v * v * (3 - 2 * v); }, us = s.units.filter(u => u.side === "us" && pieces.has(u.id)), foes = s.units.filter(u => u.side === "foe" && pieces.has(u.id)), base = { you: you.intensity, amb: amb.intensity, sun: sun.intensity, glow: glow.intensity }, mats = foes.map(u => { const m = pieces.get(u.id).userData.pic.material; return [m, m.color.clone(), m.emissiveIntensity]; }), lit = flames.map(() => false), pops = [...thingAt.entries()].map(([id, g]) => { const t = s.things.find(x => x.id === id); return [g, t ? far(t.x, t.y) : 0]; });
      const lines = board.children.filter(m => m.material && m.material.isMeshBasicMaterial).map(m => [m.material, m.material.color.clone(), m.material.opacity]); // 格線、打蠟的光：不吃燈，要自己暗
      marks.clear(); const T = full ? 2 : 0.8, look2 = full && foe && far(foe.x, foe.y) > 2;
      await st.run(T, (_, t) => {
        const w = full ? Math.min(1, t / 0.72) : t, up = clear(w, 0, 0.8); you.intensity = base.you * (0.25 + 0.75 * up); amb.intensity = base.amb * (0.03 + 0.97 * clear(w, 0.35, 1)); sun.intensity = base.sun * clear(w, 0.4, 1); glow.intensity = base.glow * (0.6 + 0.4 * up); scene.backgroundIntensity = 0.04 + 0.96 * clear(w, 0.35, 1); /* 後面的石牆：從地板縫透出來 */ lines.forEach(([m, c, op]) => { const v = clear(w, 0.3, 0.95); m.color.copy(c).multiplyScalar(0.05 + 0.95 * v); if (m.transparent) m.opacity = op * v; });
        board.userData.tint(tag => { const [x, y] = tag.split(",").map(Number), k = bdLit(s, x, y) ? look.tone : DARK, v = 0.05 + 0.95 * wave(far(x, y), w); return [k[0] * v, k[1] * v, k[2] * v]; });
        flames.forEach((p, i) => { const l = s.lamps[i], v = l ? wave(far(l[0], l[1]), w) : 1; p.intensity = 8 * v * (v < 1 && v > 0 ? 0.7 + 0.5 * Math.abs(Math.sin(t * 60 + i)) : 1); if (v > 0.5 && !lit[i]) { lit[i] = true; if (full && on.snd) on.snd("lampOn"); } });
        us.forEach((u, i) => { const g = pieces.get(u.id).userData, k = clear(w, 0.04 + i * 0.07, 0.3 + i * 0.07); g.body.position.y = (1 - k) * 1.5 + Math.sin(k * Math.PI) * 0.22; g.body.position.z = (1 - k) * 0.9; });
        pops.forEach(([g, d]) => { const v = wave(d, w), k = v * (1 + 0.35 * Math.sin(v * Math.PI)); g.scale.setScalar(Math.max(0.001, k)); });
        mats.forEach(([m, c, e], i) => { const u = foes[i], v = full ? clear(t, 0.42, 0.66) : wave(far(u.x, u.y), w); m.color.copy(c).multiplyScalar(0.04 + 0.96 * v); m.emissiveIntensity = e * (0.12 + 0.88 * v); const g = pieces.get(u.id).userData; g.body.position.x = (g.off || 0) + (v > 0 && v < 1 ? Math.sin(t * 95) * 0.045 : 0); });
        if (look2) { const p = clear(t, 0.16, 0.5), q = clear(t, 0.68, 1); zoomAt = A.clone().lerp(B, p); zoom = (2 - 0.35 * p) * (1 - q) + q; } else { zoomAt = A.clone(); zoom = 1 + (full ? 0.9 : 0.4) * (1 - clear(t, 0.1, 1)); } fit(...sized);
      }, linear);
      us.forEach(u => { const g = pieces.get(u.id); if (g) g.userData.body.position.set(g.userData.off || 0, 0, 0); }); pops.forEach(([g]) => g.scale.setScalar(1)); mats.forEach(([m, c, e]) => { m.color.copy(c); m.emissiveIntensity = e; }); lines.forEach(([m, c, op]) => { m.color.copy(c); m.opacity = op; }); scene.backgroundIntensity = 1; you.intensity = base.you; amb.intensity = base.amb; sun.intensity = base.sun; glow.intensity = base.glow; flames.forEach(p => { p.intensity = 8; }); zoom = 1; fit(...sized); sync(); st.wake && st.wake(); fx.enter();
    },
    dimTo(v) { amb.intensity = 2.1 * v; you.intensity = 60 * v; },
    water, free() { st.live(null); fx.free(); [discUs, discFoe].forEach(g => g.dispose()); art.free(); back.free(); freeAll(scene); if (st.view === view) st.view = null; pieces.clear(); thingAt.clear(); } };
  const fx = makeFx({ st, view, on, plane, easeIn, hop }); view.play = fx.play; view.dice = fx.dice;
  st.view = view; return view;
}
