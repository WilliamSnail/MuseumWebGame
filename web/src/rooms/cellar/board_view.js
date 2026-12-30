// ================================================================
//  地下重造（決定 0207）：壹個場景的立體畫面。規則全部在 shared/cellar/board.js，這裡只照 s 畫、把事件 ev 演出來。
//    makeBoardView({ s, art, on })  → { sync, play, pick, at, show, free, … }；art ＝每個隊員、怪物、東西的圖（board_ui.js 準備）
//    sync(ui)     照 s 擺好：立牌、暗的格子、地上的記號（圓點、波浪、高處、會被打到）
//    play(ev, s)  照順序演；數字和字（DOM）交給 on.pop、on.banner
//    pick(x, y)   點到什麼：先看點到哪壹格（走得到的空格優先），再看立牌
//  鏡頭固定不轉。電腦按住右鍵可以轉地圖（board_turn.js）：轉的是地板和牆，站著的東西只換位置。所以這裡的座標有兩種：wx、wz 是地圖上的（畫地板、記號用），spot、at 是轉過以後的（站著的東西、特效用）。
//    turn(弧度, 秒)  轉到哪；正在演招式的時候先記著，演完才轉。angle 現在轉了多少
//  壹個方向的影子只有「你」那盞燈（壹盞會投影子的燈）。
// ================================================================
import { AmbientLight, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DirectionalLight, DoubleSide, GreaterDepth, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, OrthographicCamera, PointLight, Points, PointsMaterial, Scene, SpotLight, Vector3 } from "three";
import { makeCap } from "./board_caps.js";
import { makeChest } from "./board_chest.js";
import { clothMats, layCloth, makeWraps } from "./board_cloth.js";
import { drawEdge } from "./board_edge.js";
import { sway } from "./board_hats.js";
import { bdBlocked, bdDanger, bdHigh, bdLit, bdReach, bdTile, bdTouch } from "../../../../shared/cellar/board.js";
import { canvasOf, coverBack, dotTex, easeIn, freeAll, hangCanvas, hop, linear, loadImg, makeDecals, makeFaces, planks, plane, seeded, stage, standee, texOf, tileTex } from "./gl_kit.js";
import { machGround, machIn } from "../../../../shared/cellar/machine.js";
import { NUM } from "../../../../shared/core/config.js";
import { scStray } from "../../../../shared/cellar/scene.js";
import { makeWater } from "./board_water.js";
import { makeWax } from "./board_wax.js";
import { makeFx } from "./board_fx.js";
import { ahead, cellAt, DIP, lens, LV, makeTurn, onBody, order, quarter, wallK, sideK, wide, wrap } from "./board_turn.js";

const WALL = 1.25, LOW = 0.42; // LOW：地圖中間的牆只做矮櫃那麼高，不然站在後面的隊員只看得到帽子（12-22 招領走道）
// 每層的地板、牆、光（美術統籌 12-22 定的）。top：地圖中間的牆，頂面多暗（跟地板要分得開）
const LOOK = {
  1: { floor: "map-b1", wall: "/cellar/kit/stone.webp", tone: [1, 0.96, 0.9], lamp: "#ffb45e", sky: "#9a8fb8" },
  2: { own: 2, top: 0.8, back: 0.7, tone: [0.76, 0.79, 0.85], lamp: "#e4ecff", sky: "#8f9dc0" }, // own：這層有自己的壹套圖（tools/assets/cellar_layers.py）
  3: { own: 3, n: 2, top: 1, tone: [1.05, 1, 0.95], lamp: "#ffd98a", sky: "#8f8f88" }, // n：地板圖是幾格乘幾格
  4: { own: 4, litter: "/cellar_board/litter-4.webp", top: 0.9, back: 1.25, tone: [1.1, 1.08, 1], lamp: "#ffc25a", sky: "#9a8a72" },
  5: { pale: 1, floor: "map-b5", wall: "/cellar_fight/map-b5.webp", top: 0.4, tone: [0.5, 0.485, 0.475], lamp: "#ffffff", sky: "#c8c4d0" },
};
const picTex = (im, w, h) => (im ? texOf(canvasOf(w, h, g => g.drawImage(im, 0, 0, w, h))) : null);
const footTex = () => texOf(canvasOf(64, 64, g => { const r = g.createRadialGradient(32, 32, 4, 32, 32, 31); r.addColorStop(0, "#000000c8"); r.addColorStop(0.55, "#00000080"); r.addColorStop(1, "#00000000"); g.fillStyle = r; g.fillRect(0, 0, 64, 64); })); // 柱子上的擺設腳下那塊影子
const DARK = [0.3, 0.33, 0.52]; // 暗的格子：整格連側面都蓋壹層深藍

// ---------- 地上的記號（形狀都不壹樣，不靠顏色也分得出來） ----------
const dot = dark => g => { g.beginPath(); g.arc(64, 64, dark ? 20 : 15, 0, 7); g.lineWidth = dark ? 13 : 11; g.strokeStyle = "#120c0a"; g.stroke(); if (dark) { g.lineWidth = 7; g.strokeStyle = "#fff"; g.stroke(); } else { g.fillStyle = "#fff"; g.fill(); } };
// 走到這裡就推得到牠：圓點外面加壹圈金色（翊文 12-22：「我什麼粉色還有動作，介面上看不出來」）
const touch = hot => g => { g.beginPath(); g.arc(64, 64, 34, 0, 7); g.lineWidth = 17; g.strokeStyle = "#120c0a"; g.stroke(); g.lineWidth = 10; g.strokeStyle = "#ffd257"; g.stroke(); g.beginPath(); g.arc(64, 64, 15, 0, 7); g.fillStyle = hot ? "#ff6f58" : "#fff"; g.fill(); g.lineWidth = 4; g.strokeStyle = "#120c0a"; g.stroke(); };
const risky = g => { g.beginPath(); g.arc(32, 94, 11, 0, 7); g.lineWidth = 6; g.strokeStyle = "#120c0a"; g.stroke(); g.fillStyle = "#fff"; g.fill(); }; // 走得到，但是會被打
const beside = ok => g => { if (ok) { g.fillStyle = "rgba(70, 235, 190, .26)"; g.fillRect(8, 8, 112, 112); } g.lineWidth = ok ? 12 : 16; if (!ok) g.setLineDash([22, 10]); g.strokeStyle = "#0b2a22"; g.strokeRect(9, 9, 110, 110); g.lineWidth = ok ? 8 : 10; g.strokeStyle = ok ? "#5ef5c4" : "#c4fff0"; g.strokeRect(9, 9, 110, 110); };
const besideFoe = g => { g.lineWidth = 11; g.strokeStyle = "#240a06"; g.strokeRect(6, 6, 116, 116); g.lineWidth = 7; g.strokeStyle = "#ff8a6a"; g.strokeRect(6, 6, 116, 116); };
const badge = (label, color = "#a32a1e") => g => { if (!label) return; g.beginPath(); g.arc(94, 34, 29, 0, 7); g.fillStyle = color; g.fill(); g.lineWidth = 5; g.strokeStyle = "#fff"; g.stroke(); g.font = "bold 36px sans-serif"; g.textAlign = "center"; g.fillStyle = "#fff"; g.fillText(label, 93, 47); }; // 格子右上角：站在這裡少幾點
const hatch = (label, red) => g => {
  const c = red ? ["#170202f0", "#e8402c", "#a32a1e"] : ["#0c0319f0", "#8f5fe0", "#5b2f9a"]; // 先墊壹層深的：跟亮地板的明暗才分得開（以前只差 1.01 倍，只靠顏色分）
  g.save(); g.beginPath(); g.rect(4, 4, 120, 120); g.clip(); g.fillStyle = c[0]; g.fillRect(0, 0, 128, 128); g.strokeStyle = c[1]; g.lineWidth = 4; for (let i = -128; i < 128; i += 32) { g.beginPath(); if (red) { g.moveTo(i, 128); g.lineTo(i + 128, 0); } else { g.moveTo(i, 0); g.lineTo(i + 128, 128); } g.stroke(); } g.restore();
  badge(label, c[2])(g);
};
const edge = red => g => { const r = g.createLinearGradient(0, 0, 0, 128); r.addColorStop(0, red ? "#ff5a4200" : "#b27bff00"); r.addColorStop(0.42, red ? "#ff6b52" : "#c49bff"); r.addColorStop(0.5, "#fff"); r.addColorStop(0.58, red ? "#ff6b52" : "#c49bff"); r.addColorStop(1, red ? "#ff5a4200" : "#b27bff00"); g.fillStyle = r; g.fillRect(0, 0, 128, 128); };
const shade = g => { const r = g.createLinearGradient(0, 0, 0, 128); r.addColorStop(0, "#0a020200"); r.addColorStop(0.5, "#0a0202e6"); r.addColorStop(1, "#0a020200"); g.fillStyle = r; g.fillRect(0, 0, 128, 128); };
const ring = (color, w, dash) => g => { g.beginPath(); g.arc(64, 64, 50, 0, 7); if (dash) g.setLineDash(dash); g.lineWidth = w + 5; g.strokeStyle = "#120c0a"; g.stroke(); g.lineWidth = w; g.strokeStyle = color; g.stroke(); };
const up = (n, big) => g => { g.font = `bold ${big ? 44 : 30}px sans-serif`; g.lineWidth = 8; g.strokeStyle = "#241208"; g.fillStyle = "#ffe6b0"; g.strokeText("▲".repeat(n), 8, big ? 46 : 36); g.fillText("▲".repeat(n), 8, big ? 46 : 36); };
// 空畫框前面那格：淡淡的框印。不用金色的圈，那個是「推得到」
const squares = (g, list) => list.forEach(([c, a, w]) => { g.strokeStyle = c; g.lineWidth = w; g.strokeRect(a, a, 128 - a * 2, 128 - a * 2); });
const frameMark = g => squares(g, [["#120c0a", 8, 10], ["#e8dcc0", 8, 5], ["#120c0a", 25, 8], ["#e8dcc0", 25, 3]]);
// 壹撞牠就會進去的那格：金色、填壹層很淡的底，看得出是壹塊地，壓在柱子的框上也不會糊在壹起。四個角有斜線，像畫框的接角，跟圓的金圈分得開（美術統籌 12-25）
const frameLit = g => { g.fillStyle = "rgba(255, 210, 87, .22)"; g.fillRect(8, 8, 112, 112); const miter = (c, w) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(([a, b]) => { const p = (k, d) => (k ? 128 - d : d); g.moveTo(p(a, 10), p(b, 10)); g.lineTo(p(a, 25), p(b, 25)); }); g.stroke(); }; squares(g, [["#120c0a", 9, 17], ["#120c0a", 25, 9]]); miter("#120c0a", 10); squares(g, [["#ffd257", 9, 9], ["#ffd257", 25, 4]]); miter("#ffd257", 4); };
// 書架會倒到的那幾格：金色的箭頭紋，指著往哪邊倒；連著倒的那座（k）底色重壹點，上面另外寫數字。指著「推倒」更亮，不變紅，紅的是牠要打的地方，常常就在隔壁
const fallNum = n => g => { g.font = "bold 62px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round"; g.lineWidth = 22; g.strokeStyle = "#3a1c06"; g.fillStyle = "#ffe9b0"; g.strokeText("扣" + n, 62, 68); g.fillText("扣" + n, 62, 68); }; // 會倒到的格子：牠的不安扣幾點（只寫「−3」看不出是什麼，兩人實測 12-25）
const foot = g => { g.strokeStyle = "#3a1c06"; g.fillStyle = "#ffe9b0"; g.lineWidth = 9; [[44, 74, -0.16], [84, 52, 0.16]].forEach(([x, y, a]) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.ellipse(0, -9, 14, 20, 0, 0, 7); g.moveTo(10, 24); g.ellipse(0, 24, 10, 10, 0, 0, 7); g.stroke(); g.fill(); g.restore(); }); }; // 站這格推
const fallIn = (hot, k, dir) => g => { g.fillStyle = hot ? "rgba(255, 196, 60, .72)" : k ? "rgba(255, 190, 60, .46)" : "rgba(255, 210, 87, .3)"; g.fillRect(0, 0, 128, 128); g.strokeStyle = hot ? "rgba(90, 40, 8, .7)" : "rgba(255, 230, 160, .5)"; g.lineWidth = 11; g.lineJoin = "miter"; g.translate(64, 64); g.rotate(dir * Math.PI / 2); [-40, 40].forEach(i => { g.beginPath(); g.moveTo(i - 16, -40); g.lineTo(i + 16, 0); g.lineTo(i - 16, 40); g.stroke(); }); }, fallRim = g => { g.fillStyle = "#120c0a"; g.fillRect(0, 0, 128, 128); g.fillStyle = "#ffd257"; g.fillRect(0, 34, 128, 60); };
// 大畫框掉在地上：四格合起來印壹個大的（四格各印壹個會疊成「井」字）
const frameBig = g => squares(g, [["#120c0a", 6, 7], ["#e8dcc0", 6, 3], ["#120c0a", 17, 6], ["#e8dcc0", 17, 2]]);
const arrow = dir => g => { g.translate(64, 64); g.rotate(dir * Math.PI / 2); g.beginPath(); g.moveTo(-40, -13); g.lineTo(6, -13); g.lineTo(6, -34); g.lineTo(48, 0); g.lineTo(6, 34); g.lineTo(6, 13); g.lineTo(-40, 13); g.closePath(); g.fillStyle = "#ffd257"; g.strokeStyle = "#241208"; g.lineWidth = 7; g.stroke(); g.fill(); };

export async function makeBoardView({ s: first, art, on = {}, floor = 1, me = null, tint: hue = null }) {
  let s = first, sized = [1, 1]; const st = stage(), look = LOOK[floor] || LOOK[1], H = s.map.length, W = s.map[0].length;
  const scene = new Scene(); scene.onBeforeRender = () => { if (wax) wax.step(); }; scene.background = new Color("#0f0b0e"); const back = await coverBack(scene, 1.7);
  const cam = new OrthographicCamera(-1, 1, 1, -1, 0.1, 60), world = new Group(), props = new Group(), pieces = new Map(), marks = makeDecals(W * H * 2), now = makeDecals(W * H); scene.add(world, props, marks.group, now.group); const tall = new Group(), alive = new Set(); world.add(tall); // world：跟著地圖轉的都放這裡，座標跟地圖壹樣。tall：靠在後面高牆上的擺設，轉地圖的時候跟著牆壹起變矮。alive：有人在玩的時候每格叫壹次 (秒, 0～1)
  const wx = x => x - (W - 1) / 2, wz = y => y - (H - 1) / 2, T = makeTurn(), turned = (x, h, z) => { const [a, b] = T.go(x, z); return new Vector3(a, h, b); }, topIn = (q, x, y) => bdHigh(q, x, y) * LV - (bdTile(q, x, y) === "~" ? DIP : 0), topOf = (x, y) => topIn(s, x, y), spot = (x, y, dy = 0) => turned(wx(x), topOf(x, y) + dy, wz(y));
  const EDGE = 0.36, LIP = 0.04, wallTop = y => (y === 0 ? WALL : LOW); // 最後面那排是真的牆
  const own = k => (look.own ? loadImg(`/cellar_board/layer-${look.own}-${k}.webp`) : null), cloth = look.own === 2, [imBack, imBlock, imTop, imHang] = await Promise.all([own("back"), own("block"), own("top"), cloth ? loadImg("/cellar_board/sheet-hang.webp") : null]), imLitter = look.litter ? await loadImg(look.litter) : null;
  const [imFloor, imWall, imLamp, imNight] = await Promise.all([own("floor") || loadImg(`/cellar_fight/${look.floor}.webp`), look.wall ? loadImg(look.wall) : null, loadImg("/cellar/lantern.webp"), loadImg("/cellar_board/prop-nightlight.webp")]), [imSide, imFrame] = await Promise.all([own("side") || loadImg("/cellar_board/crate-side.webp"), loadImg("/cellar_board/frame-wood.webp")]);

  // ---------- 燈 ----------
  const amb = new AmbientLight(look.sky, 2.1), sun = new DirectionalLight("#ffe9cf", 0.75), you = new SpotLight(look.lamp, 60, 9, 1.05, 1, 1.5), glow = new PointLight(look.lamp, 7, 3.2, 1.5);
  sun.position.set(-4, 9, 6); you.castShadow = true; you.shadow.mapSize.set(1024, 1024); you.shadow.bias = -0.002; you.shadow.normalBias = 0.03; you.shadow.camera.near = 0.5; you.shadow.camera.far = 12; scene.add(amb, sun, you, you.target, glow);

  // ---------- 地圖 ----------
  let board = null, tallG = [], sideG = [], moreG = [], drapes = [], papers = null, wax = null; const wet = makeWater(), water = Object.assign({}, wet, { drop: (x, z, big) => wet.drop(...T.back(x, z), big) });
  const hang = picTex(imHang, 256, 256) || texOf(hangCanvas()), wraps = makeWraps(hang);
  // 站在一塊布裡面（旁邊還是布）的：垂邊擋不到，身邊圍一圈。暗的格子跟地上的布一樣暗
  const wrapUp = () => wraps.userData.set(s.units.filter(u => !u.gone && bdTile(s, u.x, u.y) === "%" && [[-1, 0], [1, 0], [0, -1], [0, 1]].some(([i, j]) => bdTile(s, u.x + i, u.y + j) === "%")).map(u => ({ pos: spot(u.x, u.y), big: !!u.big, tone: bdLit(s, u.x, u.y) ? look.tone : DARK })));
  function build() {
    const G = machGround(s), topG = (x, y) => topIn(G, x, y); // 地板照書架還沒倒的樣子蓋：倒下來的書自己就有壹階高
    if (board) freeAll(board); if (wax) { wax.free(); scene.remove(wax.group); } wax = makeWax({ s: G, W, H, imFloor, n: look.n || 3, light: !!look.pale, wx, wz, topOf: topG, turn: T.go });
    const holes = new Set((s.cut || []).map(c => c.join())), gone = (x, y) => holes.has(x + "," + y), out = (x, y) => x < 0 || y < 0 || x >= W || y >= H || gone(x, y); // 外形挖掉的格子：當成地圖外面
    // F 不動的；TALL 後面那片高的牆，轉到前面會變矮；MORE、MORET 左邊和背面，轉了才看得到，平常不畫
    const F = makeFaces(), TALL = makeFaces(), MORE = makeFaces(), MORET = makeFaces(), SIDES = { L: makeFaces(), R: makeFaces() }, DR = [makeFaces(), makeFaces(), makeFaces()], N = look.n || 3, third = (x, y) => { const u = x / N, v = 1 - y / N, k = 1 / N; return [[u, v - k], [u + k, v - k], [u + k, v], [u, v]]; }, g = 0.485, B = -0.95;
    const front = (mat, x, y, from, to, tag, tone, Q = F) => Q.quad(mat, [[wx(x) - g, from, wz(y) + g], [wx(x) + g, from, wz(y) + g], [wx(x) + g, to, wz(y) + g], [wx(x) - g, to, wz(y) + g]], [0, 0, 1], mat === "side" ? [[x, 1 - Math.min(1, to - from)], [x + 1, 1 - Math.min(1, to - from)], [x + 1, 1], [x, 1]] : [[x / 2, 0], [x / 2 + 0.5, 0], [x / 2 + 0.5, (to - from) / 2], [x / 2, (to - from) / 2]], tag, tone); // 側面的圖上緣有銅釘，要對齊最上面
    const flat = (mat, x, y, h, uv, tag, tone, k = g, Q = F) => Q.quad(mat, [[wx(x) - k, h, wz(y) + k], [wx(x) + k, h, wz(y) + k], [wx(x) + k, h, wz(y) - k], [wx(x) - k, h, wz(y) - k]], [0, 1, 0], uv, tag, tone);
    const upUV = (mat, i, from, to) => (mat === "side" ? [[i, 1 - Math.min(1, to - from)], [i + 1, 1 - Math.min(1, to - from)], [i + 1, 1], [i, 1]] : [[0, 0], [1, 0], [1, 1], [0, 1]]);
    const left = (mat, x, y, from, to, tag, tone, k = g, Q = MORE) => Q.quad(mat, [[wx(x) - k, from, wz(y) - k], [wx(x) - k, from, wz(y) + k], [wx(x) - k, to, wz(y) + k], [wx(x) - k, to, wz(y) - k]], [-1, 0, 0], upUV(mat, y, from, to), tag, tone), rear = (mat, x, y, from, to, tag, tone, k = g, Q = MORE) => Q.quad(mat, [[wx(x) + k, from, wz(y) - g], [wx(x) - k, from, wz(y) - g], [wx(x) - k, to, wz(y) - g], [wx(x) + k, to, wz(y) - g]], [0, 0, -1], upUV(mat, x, from, to), tag, tone);
    const right = (mat, x, y, from, to, tag, tone, k = g, Q = F) => Q.quad(mat, [[wx(x) + k, from, wz(y) + k], [wx(x) + k, from, wz(y) - k], [wx(x) + k, to, wz(y) - k], [wx(x) + k, to, wz(y) + k]], [1, 0, 0], upUV(mat, y, from, to), tag, tone); // 轉了角度才看得到
    const rimF = (x, y, h, tag, tone, k = g) => F.quad("trim", [[wx(x) - k, h - 0.045, wz(y) + g + 0.012], [wx(x) + k, h - 0.045, wz(y) + g + 0.012], [wx(x) + k, h + 0.012, wz(y) + g - 0.02], [wx(x) - k, h + 0.012, wz(y) + g - 0.02]], [0, 0.6, 0.8], unit, tag, tone), rimL = (x, y, h, tag, tone, k = g) => MORE.quad("trim", [[wx(x) - k - 0.012, h - 0.045, wz(y) - k], [wx(x) - k - 0.012, h - 0.045, wz(y) + k], [wx(x) - k + 0.02, h + 0.012, wz(y) + k], [wx(x) - k + 0.02, h + 0.012, wz(y) - k]], [-0.8, 0.6, 0], unit, tag, tone), rimB = (x, y, h, tag, tone, k = g) => MORE.quad("trim", [[wx(x) + k, h - 0.045, wz(y) - g - 0.012], [wx(x) - k, h - 0.045, wz(y) - g - 0.012], [wx(x) - k, h + 0.012, wz(y) - g + 0.02], [wx(x) + k, h + 0.012, wz(y) - g + 0.02]], [0, 0.6, -0.8], unit, tag, tone), rimR = (x, y, h, tag, tone, k = g) => F.quad("trim", [[wx(x) + k + 0.012, h - 0.045, wz(y) + k], [wx(x) + k + 0.012, h - 0.045, wz(y) - k], [wx(x) + k - 0.02, h + 0.012, wz(y) - k], [wx(x) + k - 0.02, h + 0.012, wz(y) + k]], [0.8, 0.6, 0], unit, tag, tone); // 上緣的亮邊：前面、右邊
    const unit = [[0, 0], [1, 0], [1, 1], [0, 1]], side = (x, y) => (x + 1 >= W || gone(x + 1, y) ? 9 : bdTile(G, x + 1, y) === "#" ? wallTop(y) : topG(x + 1, y)), bottom = (x, y) => (y + 1 >= H || gone(x, y + 1) ? B : bdTile(G, x, y + 1) === "#" ? 9 : topG(x, y + 1));
    // 柱子頂面四周壹圈淡淡的邊：貼著後牆、顏色又跟牆壹樣的，才看得出那裡有壹根。旁邊也是同樣高的柱子就不畫，連成壹塊。最後面那排跟牆壹樣高，本來就是牆，不畫（畫了像浮著壹張紙）
    const stands = new Set((s.decor || []).map((d, i) => (stray && stray.i === i ? stray.x + "," + stray.y : d[1] + "," + d[2]))), post = (x, y) => !out(x, y) && bdTile(G, x, y) === "#", lip = (x, y, h, Q) => [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([i, j]) => { if (post(x + i, y + j) && wallTop(y + j) === h) return; const a = i > 0 ? 0.5 - LIP : -0.5, b = i < 0 ? LIP - 0.5 : 0.5, c = j > 0 ? 0.5 - LIP : -0.5, d = j < 0 ? LIP - 0.5 : 0.5, k = h + 0.006; Q.quad("trim", [[wx(x) + a, k, wz(y) + d], [wx(x) + b, k, wz(y) + d], [wx(x) + b, k, wz(y) + c], [wx(x) + a, k, wz(y) + c]], [0, 1, 0], unit, null, EDGE); });
    // 左邊、背面，還有最右邊那排的右面。next：旁邊那格多高（後面高的牆會變矮，照矮的算；地圖外面算 0，外框比它矮）
    const next = (x, y) => (x < 0 || y < 0 || x >= W || gone(x, y) ? 0 : bdTile(G, x, y) === "#" ? LOW : topG(x, y));
    const around = (mat, x, y, h, tag, tone, k, rim, edge) => { const Q = mat !== "side" && !y ? MORET : MORE, l = next(x - 1, y), b = next(x, y - 1); if (l < h) { left(mat, x, y, l, h, tag, tone, k, Q); if (rim) rimL(x, y, h, rim > 1 ? null : tag, edge, k); } if (b < h && (y || mat === "side")) { rear(mat, x, y, b, h, tag, tone, k, Q); if (rim) rimB(x, y, h, rim > 1 ? null : tag, edge, k); } if (out(x + 1, y) && h > 0) right(mat, x, y, 0, h, tag, tone, k, x === W - 1 ? Q : mat !== "side" && !y ? TALL : F); };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (gone(x, y)) continue; const t = bdTile(G, x, y), tag = x + "," + y, h = topG(x, y), hi = bdHigh(G, x, y);
      if (t === "#") { const top = wallTop(y), Q = y ? F : TALL; flat(imTop ? "top" : "wall", x, y, top, imTop ? unit : third(x, y), null, look.top || 1.7, 0.5, Q); if (y) lip(x, y, top, Q); if (stands.has(tag)) flat("foot", x, y, top + 0.008, unit, null, 1, 0.33, Q); around(imBlock && y ? "block" : imBack && !imBlock ? "back" : "wall", x, y, top, null, look.pale ? 0.52 : 0.8, 0.5, y ? 2 : 0, EDGE * 0.8); const b = out(x, y + 1) ? B : topG(x, y + 1); if (out(x, y + 1) || bdTile(G, x, y + 1) !== "#") { if (imBlock && y) F.quad("block", [[wx(x) - 0.5, b, wz(y) + g], [wx(x) + 0.5, b, wz(y) + g], [wx(x) + 0.5, top, wz(y) + g], [wx(x) - 0.5, top, wz(y) + g]], [0, 0, 1], unit, null, 0.95); else if (imBack) Q.quad("back", [[wx(x) - 0.5, b, wz(y) + g], [wx(x) + 0.5, b, wz(y) + g], [wx(x) + 0.5, top, wz(y) + g], [wx(x) - 0.5, top, wz(y) + g]], [0, 0, 1], [[x / W, 0], [(x + 1) / W, 0], [(x + 1) / W, 0.8], [x / W, 0.8]], null, 0.95); else front("wall", x, y, b, top, null, 0.9, Q); if (y) rimF(x, y, top, null, EDGE, 0.5); } const r = side(x, y); if (r < top) { right(imBlock && y ? "block" : imBack && !imBlock ? "back" : "wall", x, y, r, top, null, look.pale ? 0.52 : 0.8, 0.5, Q); if (y) rimR(x, y, top, null, EDGE * 0.8, 0.5); } continue; }
      if (t === "~") { flat("water", x, y, h, [[x, -y - 1], [x + 1, -y - 1], [x + 1, -y], [x, -y]], tag, 1, 0.5); F.quad("side", [[wx(x) - 0.5, h, wz(y) - 0.5], [wx(x) + 0.5, h, wz(y) - 0.5], [wx(x) + 0.5, h + DIP, wz(y) - 0.5], [wx(x) - 0.5, h + DIP, wz(y) - 0.5]], [0, 0, 1], unit, tag, 0.6); if (x && bdTile(G, x - 1, y) !== "~") F.quad("side", [[wx(x) - 0.5, h, wz(y) + 0.5], [wx(x) - 0.5, h, wz(y) - 0.5], [wx(x) - 0.5, h + DIP, wz(y) - 0.5], [wx(x) - 0.5, h + DIP, wz(y) + 0.5]], [1, 0, 0], unit, tag, 0.5); continue; }
      if (t === "=") { flat("wax", x, y, h, wax.uv(x, y), tag, look.pale ? 0.8 : 1.2, 0.5); flat("gloss", x, y, h + 0.004, wax.uv(x, y), null, 1, 0.5); } else flat("floor", x, y, h, third(x, y), tag, hi === 2 ? 1.22 : hi ? 1.1 : (x + y) % 2 ? 0.93 : 1);
      if (t === "%") layCloth({ F, DR, x, y, cx: wx(x), cz: wz(y), h, tag, same: (dx, dy) => !out(x + dx, y + dy) && bdTile(G, x + dx, y + dy) === "%" && topG(x + dx, y + dy) === h }); // 白布：站進去的人只露出上半身
      const b = bottom(x, y); if (b < h) front("side", x, y, b, h, tag, 0.85);
      if (hi && b < h) rimF(x, y, h, tag, 1); // 高處的亮邊
      const r = side(x, y); if (r < h) { right("side", x, y, r, h, tag, 0.7); if (hi) rimR(x, y, h, tag, 0.8); }
      around("side", x, y, h, tag, 0.8, g, hi ? 1 : 0, 0.9);
    }
    // 地上散著的紙（look.litter：一張圖 2×2 種）：同壹張地圖每次都在壹樣的地方；水上、有東西的格子、樓梯口不放
    if (imLitter && !papers) { // 只排壹次：打到壹半地圖重蓋，紙不會跳到別的地方
      const r = seeded(W * 131 + H * 17 + [...s.map.join("")].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7)), full = new Set([...s.things, ...s.units].map(o => o.x + "," + o.y).concat((s.decor || []).map(d => d[1] + "," + d[2]))), spots = [];
      for (let y = 0; y < H - 1; y++) for (let x = 0; x < W; x++) { const t = bdTile(G, x, y); if ((t !== "~" && t !== "=" && t !== "%") && !(t === "#" && y === 0) && !gone(x, y) && !full.has(x + "," + y)) spots.push([x, y, r()]); }
      const pick = []; spots.sort((a, b) => a[2] - b[2]).forEach(([x, y]) => { if (pick.length < 7 && pick.every(p => Math.abs(p[0] - x) + Math.abs(p[1] - y) > 1)) pick.push([x, y]); });
      papers = pick.map(p => p.concat(r(), r(), r(), r()));
    }
    if (papers) papers.forEach(([x, y, ra, rk, rx, rz], i) => { if (bdTile(G, x, y) === "~" || gone(x, y)) return; const wall = bdTile(G, x, y) === "#", h = (wall ? wallTop(y) : topG(x, y)) + 0.012, a = ra * 6.28, k = 0.5 + rk * 0.08, cx = wx(x) + (rx - 0.5) * 0.16, cz = wz(y) + (rz - 0.5) * 0.12, p = (u, v) => [cx + (u * Math.cos(a) - v * Math.sin(a)) * k, h, cz + (u * Math.sin(a) + v * Math.cos(a)) * k], u0 = (i % 2) / 2, v0 = (i >> 1) % 2 / 2; F.quad("litter", [p(-1, 1), p(1, 1), p(1, -1), p(-1, -1)], [0, 1, 0], [[u0, v0], [u0 + 0.5, v0], [u0 + 0.5, v0 + 0.5], [u0, v0 + 0.5]], wall ? null : x + "," + y, 0.9); });
    // 箱子：後面的牆、左右和前面的木框。外形有挖掉的，框沿著場地的邊走（board_edge.js）
    if (holes.size) drawEdge({ W, H, out, low: (x, y) => (bdTile(G, x, y) === "~" ? topG(x, y) : 0), ox: wx(0) - 0.5, oz: wz(0) - 0.5, F, TALL, MORE, MORET, SIDES, paper: (m0, m1, nor, a, b, Q, k) => { const x0 = wx(m0[0]) - 0.5, z0 = wz(m0[1]) - 0.5, x1 = wx(m1[0]) - 0.5, z1 = wz(m1[1]) - 0.5, p = (lo, hi) => [[x0, lo, z0], [x1, lo, z1], [x1, hi, z1], [x0, hi, z0]], v = -B / (1.55 - B) * 1.1, u = 3.2 / W; if (imBack) Q.quad("back", p(0, 1.55), nor, [[a / W, 0], [b / W, 0], [b / W, 1], [a / W, 1]], null, (look.back || 0.95) * k); else { F.quad("wall", p(B, 0), nor, [[a * u, 0], [b * u, 0], [b * u, v], [a * u, v]], null, 0.72 * k); Q.quad("wall", p(0, 1.55), nor, [[a * u, v], [b * u, v], [b * u, 1.1], [a * u, 1.1]], null, 0.72 * k); } } });
    else {
    const zb = wz(0) - 0.5, zf = wz(H - 1) + 0.5, xl = wx(0) - 0.5, xr = wx(W - 1) + 0.5, rim = 0.3, up1 = 0.34;
    if (imBack) TALL.quad("back", [[xl, 0, zb], [xr, 0, zb], [xr, 1.55, zb], [xl, 1.55, zb]], [0, 0, 1], unit, null, look.back || 0.95); else { const v = -B / (1.55 - B) * 1.1; F.quad("wall", [[xl, B, zb], [xr, B, zb], [xr, 0, zb], [xl, 0, zb]], [0, 0, 1], [[0, 0], [3.2, 0], [3.2, v], [0, v]], null, 0.72); TALL.quad("wall", [[xl, 0, zb], [xr, 0, zb], [xr, 1.55, zb], [xl, 1.55, zb]], [0, 0, 1], [[0, v], [3.2, v], [3.2, 1.1], [0, 1.1]], null, 0.72); }
    const slab = (a, b, c, d, y, Q = F) => { const up = d - c > b - a, n = (up ? d - c : b - a) / 2.4; Q.quad("wood", [[a, y, d], [b, y, d], [b, y, c], [a, y, c]], [0, 1, 0], up ? [[0, 0], [0, 1], [n, 1], [n, 0]] : [[0, 0], [n, 0], [n, 1], [0, 1]], null, 1.05); }; // 外框的圖上下有金邊：直的那兩條要轉 90 度
    slab(xl - rim, xl, zb - rim, zf + rim, up1); slab(xr, xr + rim, zb - rim, zf + rim, up1); slab(xl - rim, xr + rim, zb - rim, zb, 1.55, TALL); slab(xl - rim, xr + rim, zf, zf + rim * 0.7, up1 - 0.36);
    F.quad("wood", [[xl - rim, B - 0.5, zf + rim * 0.7], [xr + rim, B - 0.5, zf + rim * 0.7], [xr + rim, up1 - 0.36, zf + rim * 0.7], [xl - rim, up1 - 0.36, zf + rim * 0.7]], [0, 0, 1], [[0, 0], [3.2, 0], [3.2, 1], [0, 1]], null, 0.75);
    // 箱子的右邊外面、左邊裡面：轉了角度才看得到
    F.quad("wood", [[xr + rim, B - 0.5, zf + rim * 0.7], [xr + rim, B - 0.5, zb - rim], [xr + rim, up1, zb - rim], [xr + rim, up1, zf + rim * 0.7]], [1, 0, 0], [[0, 0], [3.6, 0], [3.6, 1], [0, 1]], null, 0.6); TALL.quad("wood", [[xr + rim, up1, zb], [xr + rim, up1, zb - rim], [xr + rim, 1.55, zb - rim], [xr + rim, 1.55, zb]], [1, 0, 0], [[0, 0], [0.2, 0], [0.2, 1], [0, 1]], null, 0.6); F.quad("wood", [[xl, 0, zf], [xl, 0, zb], [xl, up1, zb], [xl, up1, zf]], [1, 0, 0], [[0, 0], [3.6, 0], [3.6, 0.4], [0, 0.4]], null, 0.7);
    // 另外兩面：箱子左邊外面、背面外面、右邊和前面的裡面，還有後牆兩頭
    const zo = zf + rim * 0.7, zr = zb - rim, wood = (p, n, u, v, tone, Q = MORE) => Q.quad("wood", p, n, [[0, 0], [u, 0], [u, v], [0, v]], null, tone), wall4 = (x0, z0, x1, z1, lo, hi) => [[x0, lo, z0], [x1, lo, z1], [x1, hi, z1], [x0, hi, z0]];
    wood(wall4(xl - rim, zr, xl - rim, zo, B - 0.5, up1), [-1, 0, 0], 3.6, 1, 0.6); wood(wall4(xr + rim, zr, xl - rim, zr, B - 0.5, 0), [0, 0, -1], 3.2, 0.8, 0.7); wood(wall4(xr + rim, zr, xl - rim, zr, 0, 1.55), [0, 0, -1], 3.2, 1, 0.7, MORET);
    wood(wall4(xr, zb, xr, zf, 0, up1), [-1, 0, 0], 3.6, 0.4, 0.7); wood(wall4(xr, zf, xl, zf, B, up1 - 0.36), [0, 0, -1], 3.2, 0.5, 0.7);
    [xl - rim, xr].forEach(x => { wood(wall4(x, zb, x + rim, zb, 0, 1.55), [0, 0, 1], 0.3, 1, 0.7, MORET); }); wood(wall4(xl - rim, zr, xl - rim, zb, 0, 1.55), [-1, 0, 0], 0.2, 1, 0.6, MORET); wood(wall4(xr + rim, zb, xr + rim, zr, 0, 1.55), [1, 0, 0], 0.2, 1, 0.6, MORET);
    }
    const lam = (o, k = {}) => new MeshLambertMaterial(Object.assign({ vertexColors: true, side: DoubleSide }, o, k));
    const mats = { floor: lam({ map: tileTex(imFloor) }), wall: lam({ map: tileTex(imWall) }), back: lam({ map: picTex(imBack, 1400, 200) }), block: lam({ map: picTex(imBlock, 256, 108) }), top: lam({ map: picTex(imTop, 256, 256) }), side: lam({ map: imSide ? tileTex(imSide) : planks(3, "#7d5636", "#4a2f1e") }), wood: lam({ map: imFrame ? tileTex(imFrame) : planks(8, "#8a5f3b", "#53351f") }), water: wet.mat, wax: lam({ map: wax ? wax.base : null, depthWrite: false }), gloss: new MeshBasicMaterial({ map: wax ? wax.gloss : null, transparent: true, depthWrite: false, side: DoubleSide }), foot: new MeshBasicMaterial({ map: footTex(), transparent: true, opacity: look.pale ? 0.45 : 0.6, depthWrite: false }), litter: lam({ map: picTex(imLitter, 512, 512), transparent: true, depthWrite: false }), trim: new MeshBasicMaterial({ vertexColors: true, color: "#ffe2a4", side: DoubleSide }) }; Object.assign(mats, clothMats(hang)); board = F.build(mats);
    tallG = [TALL.build(mats), MORET.build(mats)]; sideG = [SIDES.L.build(mats), SIDES.R.build(mats)]; moreG = [MORE.build(mats), tallG[1]]; drapes = DR.map(d => d.build(mats)); const all = [board, tallG[0], ...sideG, ...moreG, ...drapes], own1 = all.map(o => o.userData.tint), kids = board.children.slice(); board.add(...all.slice(1)); board.userData.tint = fn => own1.forEach(t => t(fn)); board.userData.drape = kids.find(m => m.material === mats.drape) || null;
    world.add(board); tint(); dress();
    if (wax) { scene.add(wax.group); const flat1 = board.children.concat(tallG[0].children); flat1.forEach(m => { if (m.material === mats.gloss) m.renderOrder = -1; if (m.material === mats.back && imBack) m.userData.wide = true; }); wax.reflect(flat1.filter(m => m.userData.wide), 0.5); }
  }
  // 照現在的角度：後牆多高、另外兩面要不要畫、布簾畫哪幾面
  function dress() {
    const k = wallK(T.a), on = T.a !== 0, c = Math.cos(T.a), z = Math.sin(T.a); world.rotation.y = marks.group.rotation.y = now.group.rotation.y = T.a;
    tallG.concat(tall).forEach(o => { o.scale.y = k; }); sideG.forEach((o, i) => { o.scale.y = sideK(T.a, !i); }); moreG.forEach(o => { o.visible = on; }); drapes.forEach((o, i) => { o.visible = on && [-c, z, -z][i] > 0.02; }); if (board.userData.drape) board.userData.drape.visible = c > 0.02;
  }
  const tint = () => board.userData.tint(tag => { const [x, y] = tag.split(",").map(Number), k = bdLit(s, x, y) ? look.tone : DARK; return k; });

  // ---------- 立牌 ----------
  const discUs = new CylinderGeometry(0.3, 0.33, 0.07, 22), discFoe = new CylinderGeometry(0.44, 0.49, 0.06, 4), sizeOf = u => (u.kind === "you" ? 1.08 : u.kind === "pepe" ? 1.14 : u.big ? 1.72 : 1.08);
  function makePiece(u) {
    const g = new Group(), k = sizeOf(u), pic = standee(art.tex(u), k), base = new Mesh(u.side === "us" ? discUs : discFoe, new MeshLambertMaterial({ color: u.side === "us" ? (hue ? hue(u.owner) : u.kind === "you" ? "#e0b04a" : "#b98a34") : "#4b2b40" })), body = new Group();
    pic.rotation.x = -0.42; pic.position.set(0, k * 0.46, 0.02); if (u.side === "foe") base.rotation.y = Math.PI / 4; base.position.y = 0.035; base.receiveShadow = true; body.add(pic); g.add(body, base); g.userData = { pic, base, body, k, id: u.id, face: "" }; pic.userData.lamp = u.kind === "you"; props.add(g); g.position.copy(spot(u.x, u.y)); return g;
  }
  // 地上的東西：小紙板，撿起來就不見。寶箱是立體的（board_chest.js），跟著地圖轉
  const thingAt = new Map(), boxOf = id => { const g = thingAt.get(id); return (g && g.userData.chest) || null; }; let seep = false;
  const standThing = g => { const c = g.userData.cell, box = g.userData.chest; g.position.copy(spot(c.x, c.y)); g.position.z -= box ? 0.16 : 0.12; if (box) box.face(T.a); };
  function syncThings() {
    for (const t of s.things) {
      const show = !t.held && !t.gone && !t.low; let g = thingAt.get(t.id);
      if (!show) { if (g) { freeAll(g); thingAt.delete(t.id); } continue; }
      if (!g && (t.chest || t.deck)) { g = makeChest(!!t.deck); g.userData.chest.seep(seep); props.add(g); thingAt.set(t.id, g); }
      if (!g) { g = new Group(); const k = t.solid ? 0.98 : 0.6, pic = standee(art.thing(t), k, { glow: 0.5 }); pic.rotation.x = -0.42; pic.position.y = k * 0.48; g.add(pic); props.add(g); thingAt.set(t.id, g); }
      g.userData.cell = t; standThing(g); const box = g.userData.chest; if (box && !box.next && !box.busy) box.rest(!!t.opened, t.chest); // next：正要演打開，先不要跳到開好的樣子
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
  function standAt(m) { const c = m.userData.cell; m.position.copy(turned(wx(c.x), c.wall ? c.h - WALL * (1 - wallK(T.a)) : c.h, wz(c.y))); m.position.z -= c.back; }
  const decor = new Group(), stray = scStray(s, me); let odd = null; props.add(decor);
  for (const [i, [k, x0, y0]] of (s.decor || []).entries()) { const [x, y] = stray && stray.i === i ? [stray.x, stray.y] : [x0, y0], onWall = bdTile(s, x, y) === "#", d = art.thing({ art: k }), z = 0.86, m = standee(d, z, { glow: 0.22 }); m.rotation.x = -0.3; m.userData.cell = { x, y, h: (onWall ? wallTop(y) : topOf(x, y)) + z * 0.47, back: onWall ? 0.05 : 0.4, wall: onWall && !y }; standAt(m); m.castShadow = false; m.userData.art = k; decor.add(m); if (stray && stray.i === i) odd = m; }
  // 有人站在它後面：變淡，臉才不會被擋住（原本位置的都在裡面，擋不到什麼）
  function thin() { for (const o of decor.children) { if (o !== odd && !T.a && o.material.opacity === 1) continue; const on = (o === odd || T.a !== 0) && s.units.some(u => !u.gone && ahead(T.go, u, o.userData.cell) === 1), m = o.material; m.opacity = on ? 0.3 : 1; m.alphaTest = on ? 0.05 : 0.3; m.depthWrite = !on; } } // 轉了以後，每壹樣都可能站到前面
  const lampGroup = new Group(); props.add(lampGroup);
  const lampPos = o => { const [x, y, up, dx, dz] = o.userData.cell; o.position.copy(spot(x, y, up)); o.position.x += dx; o.position.z += dz; };
  // 轉台轉的時候跟著換格的：牠、佩佩、地上的東西、燈（燈順便記住新的那格）
  const riders = who => who.flatMap(w => { if (w.lamp == null) return [pieces.get(w.id) || thingAt.get(w.id)].filter(Boolean); const l = lampGroup.children.filter(o => o.userData.n === w.lamp); l.forEach(o => { o.userData.cell[0] = w.to[0]; o.userData.cell[1] = w.to[1]; }); return l; });
  let lampN = 0; // 小夜燈會多放：只加新的
  function buildLamps() { for (const [x, y, kind] of s.lamps.slice(lampN)) { lampN++; const p = new PointLight(look.lamp, 8, 4.2, 1.5), pic = standee(texOf(art.canvas(kind === "night" ? imNight : imLamp, { edge: 0 })), 0.46, { glow: 0.95 }); p.userData.cell = [x, y, 0.85, 0, 0]; pic.userData.cell = [x, y, 0.62, 0.3, -0.28]; pic.rotation.x = -0.42; p.userData.n = pic.userData.n = lampN - 1; [p, pic].forEach(lampPos); pic.castShadow = false; pic.userData.lamp = kind === "night" ? "night" : "lamp"; lampGroup.add(p, pic); } }

  // 影子的照出來的那壹團：地上壹圈淡淡的光，中間壹小團，沒有形狀。兩個都透得出木板，太黑會像地板破了壹個洞。牠們挑完招就收掉（只變淡）
  const shadeG = new Group(); props.add(shadeG);
  const shadeAt = () => { for (const m of shadeG.children) { const [x, y, up] = m.userData.cell; m.position.copy(spot(x, y, up)); } };
  function syncShade() {
    const k = s.shade ? s.shade.x + "," + s.shade.y : ""; if (shadeG.userData.k === k) return; shadeG.userData.k = k; shadeG.children.slice().forEach(freeAll); if (!k) return;
    const make = (draw, size, up, order) => { /* 都躺在地上 */ const m = new Mesh(plane, new MeshBasicMaterial({ map: texOf(canvasOf(128, 128, draw)), transparent: true, depthWrite: false, side: DoubleSide })); m.scale.set(size[0], size[1], 1); m.rotation.x = -Math.PI / 2; m.renderOrder = order; m.userData.cell = [s.shade.x, s.shade.y, up]; shadeG.add(m); };
    make(g => { const r = g.createRadialGradient(64, 64, 4, 64, 64, 62); r.addColorStop(0, "#ffdc8c66"); r.addColorStop(0.55, "#ffd07a4d"); r.addColorStop(0.85, "#ffc86a26"); r.addColorStop(1, "#ffc86a00"); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }, [1.25, 1.25], 0.03, 2);
    make(g => { [[64, 72, 44], [50, 64, 30], [79, 62, 28], [60, 50, 24]].forEach(([x, y, n]) => { const r = g.createRadialGradient(x, y, 0, x, y, n); r.addColorStop(0, "#2e1a0e80"); r.addColorStop(0.55, "#2e1a0e5c"); r.addColorStop(1, "#2e1a0e00"); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }); }, [0.92, 0.92], 0.05, 5); shadeAt();
  }
  const unshade = async () => { const l = shadeG.children.slice(); shadeG.userData.k = ""; await st.run(0.4, (e, t) => l.forEach(m => { m.material.opacity = 1 - t; }), linear); l.forEach(freeAll); };

  // ---------- 照規則的狀態擺好 ----------
  let ui = { sel: null, focus: null, reach: true, preview: null, aim: null, pick: null };
  function sync(next) {
    if (next) ui = Object.assign(ui, next);
    for (const u of s.units) {
      let g = pieces.get(u.id); if (u.gone) { if (g) { freeAll(g); pieces.delete(u.id); } continue; }
      if (!g) { g = makePiece(u); pieces.set(u.id, g); } g.position.copy(spot(u.x, u.y)); pose(g, u); if (u.side === "foe") backlight(g, u);
    }
    for (const [id, g] of pieces) if (!s.units.some(u => u.id === id)) { freeAll(g); pieces.delete(id); }
    crowd(); if (!wraps.parent) props.add(wraps); wrapUp();
    syncThings(); syncHands(); syncShade(); if (view.machine) view.machine.sync(s); thin(); if (wax) { const all = []; props.traverse(o => { if (o.isMesh && (o.geometry === plane && o.material.emissiveMap || o.userData.cap3d)) all.push(o); }); wax.reflect(all); } tint(); light(); drawMarks(); st.kick();
  }
  // 圖裡真的有畫到的地方：從底下算，最低到最高（0～1）。矮的（趴著的）只有下半張
  const inks = new WeakMap(), ink = map => {
    const im = map && map.image; if (!im) return [0, 1]; if (inks.has(im)) return inks.get(im); let lo = 0, hi = 1;
    try { const n = 32, c = canvasOf(n, n, g => g.drawImage(im, 0, 0, n, n)), d = c.getContext("2d").getImageData(0, 0, n, n).data, rows = Array.from({ length: n }, (_, y) => { let k = 0; for (let x = 0; x < n; x++) if (d[(y * n + x) * 4 + 3] > 100) k++; return k > 2 ? y : -1; }).filter(y => y >= 0); if (rows.length) { hi = 1 - rows[0] / n; lo = 1 - (rows[rows.length - 1] + 1) / n; } } catch (e) { /* 讀不到就當整張都有 */ }
    inks.set(im, [lo, hi]); return [lo, hi];
  };
  // 轉開以後：站前面的 u，真的蓋到選著的那隻（v）超過壹點點，才要變淡。0.914、0.67、0.75 是立牌、高低差、前後差在畫面上看起來多高
  function hidesMe(u, v) {
    const a = pieces.get(u.id).userData, b = pieces.get(v.id); if (!b) return false; const dz = T.go(u.x - v.x, u.y - v.y)[1], top = ink(a.pic.material.map)[1] * a.k * 0.914 + (topOf(u.x, u.y) - topOf(v.x, v.y)) * 0.67 - dz * 0.75, foot = ink(b.userData.pic.material.map)[0] * b.userData.k * 0.914;
    return top > foot + 0.12;
  }
  // 前後站在壹起：左右各讓壹點，兩隻都看得到臉（變半透明會疊成壹團）；只有大的整個擋住後面，才淡壹點。前後照玩家看過去的算
  function crowd() {
    for (const u of s.units) {
      const g = pieces.get(u.id); if (!g) continue; ghost(g, u); if (u.down) continue; const near = (back, big) => s.units.some(v => !v.gone && !v.down && v !== u && !!v.big === big && (back ? ahead(T.go, v, u) : ahead(T.go, u, v)) === 1), off = u.big ? 0 : near(true, false) ? 0.15 : near(false, false) ? -0.15 : 0; g.userData.body.position.x = off; g.userData.off = off;
      const pickd = s.units.find(v => v.id === ui.sel), front = pickd && !pickd.gone && u !== pickd && ahead(T.go, pickd, u) === 1, hides = u.big && s.units.some(v => !v.gone && v !== u && ahead(T.go, v, u)); g.userData.pic.material.opacity = front && T.a === 0 ? 0.5 : front && hidesMe(u, pickd) ? 0.65 : hides ? 0.78 : 1;
    }
  }
  // 轉了以後站在高架子後面：架子上透出淡淡的牠，才知道人在哪（畫在架子上，不會蓋到別隻）
  function ghost(g, u) {
    const d = g.userData, h = topOf(u.x, u.y), [px, pz] = T.go(wx(u.x), wz(u.y)), tall = q => { const [a, b] = T.back(px, pz + q), x = Math.round(a + (W - 1) / 2), y = Math.round(b + (H - 1) / 2); return x < 0 || y < 0 || x >= W || y >= H || (x === u.x && y === u.y) ? 0 : next1(x, y); }, on = T.a !== 0 && !u.down && Math.max(tall(0.8), tall(1.1)) > h + 0.3;
    if (on && !d.ghost) { const m = new Mesh(plane, new MeshBasicMaterial({ map: d.pic.material.map, transparent: true, opacity: 0.55, alphaTest: 0.2, depthFunc: GreaterDepth, depthWrite: false, side: DoubleSide })); m.renderOrder = -0.5; m.onBeforeRender = () => { m.material.map = d.pic.material.map; }; d.pic.add(m); d.ghost = m; } if (d.ghost) d.ghost.visible = on;
  }
  const next1 = (x, y) => (bdTile(s, x, y) === "#" ? LOW : topOf(x, y));
  // 立體的帽子：換了帽子（帽盒）就換壹頂，戴回舊的那種就拿掉
  // 牠站在還吊著的框底下：身後打壹圈淺光。不然暗紅的牠跟暗紅的畫布糊在壹起，分不出是牠還是框（好不好玩審查 12-25）
  function backlight(g, u) { const m = s.machine, on = !!m && m.kind !== "shelf" && !m.down && !u.gone && machIn(m, u.x, u.y), d = g.userData; if (on && !d.lit) { d.lit = new Mesh(plane, new MeshBasicMaterial({ map: (halo = halo || dotTex()), color: "#ffffff", transparent: true, opacity: 0.7, depthWrite: false })); d.lit.renderOrder = -2; /* 比變淡的框早畫：光墊在框和繩子後面，不把它們洗白 */ d.lit.scale.set(1.15, 1.15, 1); d.lit.position.z = -0.03; d.pic.add(d.lit); } if (d.lit) d.lit.visible = on; }
  function wear(g, u) { const c = art.cap ? art.cap(u) : null, d = g.userData, key = c ? c.key : ""; if (d.capKey !== key) { if (d.cap) { d.body.remove(d.cap); d.cap.traverse(o => { if (o.material) o.material.dispose(); }); d.cap = null; } if (c) { d.cap = makeCap({ tex: c.tex, geo: c.geo, up: c.up, turn: c.turn, alive: c.alive, spot: c.spot, k: d.k, pic: d.pic }); d.body.add(d.cap); } d.capKey = key; } if (d.cap) d.cap.userData.cap.rest(); }
  // 隊員自己亮壹點、少吃燈的顏色（我們就是用顏色叫牠們的）
  function pose(g, u) { const { pic, body, k } = g.userData, face = art.face(u); if (g.userData.face !== face) { const t = art.tex(u); pic.material.map = t; pic.material.emissiveMap = t; g.userData.face = face; } wear(g, u); body.rotation.set(0, 0, u.down ? 1.25 : 0); body.position.set(u.down ? 0.34 : 0, u.down ? 0.12 : 0, 0); body.scale.setScalar(1); pic.position.set(0, k * 0.46, 0.02); const st1 = (ui.state || {})[u.id], spent = u.side === "us" && s.mode === "turn" && !s.over && (st1 ? st1 === "none" || st1 === "fin" : u.acted); pic.material.color.set(u.wet ? "#9fc4e6" : spent ? "#6f6a72" : "#ffffff"); pic.material.emissiveIntensity = spent ? 0.1 : u.side === "us" ? 0.62 : s.machine && s.machine.kind === "hang" && !s.machine.down && machIn(s.machine, u.x, u.y) ? 0.85 : 0.36; /* 站在吊著的框底下：亮壹點，那裡最暗 */ if (u.side === "us" && !spent && !u.wet) pic.material.color.set("#b9b2bd"); if (u.side === "us") g.userData.base.material.color.set(spent ? "#4d4750" : u.kind === "you" ? "#e0b04a" : "#b98a34"); } // 這回合做過事的變灰：壹眼看得出還有誰沒動
  function light() { const y = s.units.find(u => u.kind === "you" && u.id === (ui.lead || "you")) || s.units.find(u => u.kind === "you"); if (!y) return; const p = pieces.has(y.id) ? pieces.get(y.id).position : spot(y.x, y.y), dim = Math.max(0.35, 1 + (s.dim || 0) * 0.3); you.position.set(p.x + 0.5, p.y + 3.6, p.z + 1.5); you.target.position.set(p.x, p.y, p.z - 0.4); you.intensity = 60 * dim; glow.position.set(p.x + 0.2, p.y + 0.9, p.z + 0.45); glow.intensity = 7 * dim; }
  // 每壹塊壹樣高的地方只標壹個（最前面、最左邊那格），不然記號黏成壹片
  const peaks = () => { const solo = !!s.machine && s.machine.kind === "shelf", seen = new Set(), out = []; /* 壹塊高的只標壹個；書架倒成的每格都標，書蓋住了才看得出是高處 */ for (let y = H - 1; y >= 0; y--) for (let x = 0; x < W; x++) { const n = bdHigh(s, x, y); if (!n || bdTile(s, x, y) === "#" || seen.has(x + "," + y)) continue; out.push([x, y, n]); const q = [[x, y]]; seen.add(x + "," + y); while (!solo && q.length) { const [a, b] = q.pop(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = (a + dx) + "," + (b + dy); if (!seen.has(k) && bdHigh(s, a + dx, b + dy) === n && bdTile(s, a + dx, b + dy) !== "#") { seen.add(k); q.push([a + dx, b + dy]); } } } } return out; };
  let quart = 0, bitten = new Set(); /* 紅格上寫著牠要打幾點的：書架的數字讓開 */ const put = (x, y, id, draw, size, order, turn = 0) => marks.put(id, draw, wx(x), topOf(x, y), wz(y), size, order, turn); // quart：上次畫的時候，字轉了幾個直角
  // 書架會倒到哪幾格：填滿、外框描壹圈，連著倒的寫牠的不安少幾點。hot：指著「推倒」；rim：只描框（點的是哪壹座）
  function falls({ cells, dir: [dx, dy], dim, rim, bare, weak }, hot) { const F = weak ? "weakfall" : "fall"; // bare：不在空格寫數字（選方向時三邊一起畫，數字寫在人頭上）；weak：壓不到牠的那邊，淡一點
    const d = dx > 0 ? 0 : dy > 0 ? 1 : dx < 0 ? 2 : 3, on = new Set(cells.map(c => c[0] + "," + c[1])); const got = cells.some(c => s.units.some(v => v.side !== "us" && !v.gone && v.x === c[0] && v.y === c[1])); /* 已經有壹隻會被壓到：別格的數字淡壹點，不然像要加起來 */ cells.forEach(([x, y, k]) => { const N = NUM.cellarBoard.machine; if (!rim) put(x, y, F + hot + !!k + d, fallIn(hot, k, d), 0.98, 1); if (!rim && !bare && !s.units.some(v => !v.gone && v.x === x && v.y === y)) { const low = bitten.has(x + "," + y), [ox, oz] = low ? T.back(-0.2, 0.2) : [0, 0]; /* 紅格的 −1 在右上角：往左下讓 */ marks.put((got ? "fallq" : "falln") + k + low, fallNum(N.shelf + k * N.row), wx(x) + ox, topOf(x, y), wz(y) + oz, low ? 0.78 : k ? 0.98 : 0.8, 3, -T.a); }
      [[0, -1, 0], [0, 1, 0], [-1, 0, 1], [1, 0, 1]].forEach(([a, b, up]) => { if (!on.has(String([x + a, y + b]))) marks.put(F + "rim", fallRim, wx(x) + a * 0.485, topOf(x, y) + 0.01, wz(y) + b * 0.485, 1.02, 3, up ? Math.PI / 2 : 0, hot ? 0.12 : 0.085); }); });
    if (got) marks.fade(id => id.startsWith("fallq"), 0.55); if (dim) marks.fade(id => id.startsWith("fall"), 0.5); if (weak) marks.fade(id => id.startsWith("weakfall"), 0.45);
  }
  function drawMarks() {
    marking = true; marks.clear(); marks.fade(id => id.startsWith("fall"), 1); /* 上次畫淡的，這次要變回來 */ bitten = new Set(); const u = s.units.find(v => v.id === ui.sel && !v.gone);
    const q = -quarter(T.a) * Math.PI / 2; quart = quarter(T.a); peaks().forEach(([x, y, n]) => put(x, y, "up" + n, up(n, !!s.machine && s.machine.kind === "shelf"), 0.94, 1, -T.a));
    // 空畫框前面。跟金圈在同壹格：框貼著格線，金圈在裡面。前面那格是柱子：會擋掉下半截，畫扁壹點、往裡面靠，角才露得出來（有金圈就不畫扁，免得疊在壹起）
    const gold = new Set(), fell = s.machine && s.machine.down && s.machine.at, fronts = () => { if (fell) { marks.put("big", frameBig, wx(fell[0] + 0.5), topOf(...fell), wz(fell[1] + 0.5), 1.62, 1); marks.fade(id => id === "big", 0.5); } (s.front || []).forEach(([x, y]) => { if (ui.snag && ui.snag[0] === x && ui.snag[1] === y) { marks.put("snag", frameLit, wx(x), topOf(x, y), wz(y), 1, 5, 0, 1, true); return; } if (fell && machIn(s.machine, x, y)) return; const hid = bdTile(s, x, y + 1) === "#" && !gold.has(x + "," + y); marks.put("front", frameMark, wx(x), topOf(x, y), wz(y) - (hid ? 0.17 : 0), 0.97, 1, 0, hid ? 0.64 : 1); }); marks.fade(id => id === "front", 0.65); };
    s.things.filter(t => !t.held && !t.gone && !t.low && !t.seen).forEach(t => put(t.x, t.y, "thing", ring("#eadfc4", 6, [16, 12]), 0.84, 1)); // 還沒看過的東西：虛線圈
    if (s.over) { fronts(); return; }
    const pv = ui.preview, nums = new Set((ui.aim ? [] : [ui.fall].concat(ui.ways || [], ui.pick || [])).flatMap(w => (w ? w.cells.map(c => c[0] + "," + c[1]).concat(w.cuts && w.now ? [w.now.stand.join()] : []).concat(w.stand ? [w.stand.join()] : []) : []))); // nums：書架會倒到、寫著數字的格子，和畫了腳印的那格
    if (s.mode === "turn") {
      const cells = new Map(), press = new Map(); (pv && pv.danger ? pv.danger : bdDanger(s)).forEach(d => { if (d.machine) { press.set(d.x + "," + d.y, d.n); return; } /* 大畫框的影子自己會變紅，不再疊紅線，只寫站在裡面少幾點 */ const k = d.x + "," + d.y, o = cells.get(k) || { n: 0, san: 0, hide: false, by: new Set() }; o.by.add(d.by); if (d.n == null) o.hide = true; else { o.n += d.n; o.san += d.san || 0; } cells.set(k, o); });
      const tell = new Set([...cells.values()].flatMap(o => [...o.by])), only = tell.size > 1 && tell.has(ui.focus) ? ui.focus : null; // 兩隻以上要動手：點了誰就只亮誰的
      cells.forEach((o, k) => { const [x, y] = k.split(",").map(Number), red = o.n > 0 || o.hide; let t = o.hide ? "？" : "−" + (o.n || o.san); const who = s.units.some(v => !v.gone && v.x === x && v.y === y), dim = only && !o.by.has(only); if (who) t = ""; else bitten.add(k); put(x, y, (dim ? "soft" : "hit") + red + t, hatch(t, red), 0.98, 2, q);
        [[0, -1, 0], [0, 1, 0], [-1, 0, 1], [1, 0, 1]].forEach(([dx, dy, up]) => { const v = cells.get((x + dx) + "," + (y + dy)); if (dim || (v && (v.n > 0 || v.hide) === red)) return; marks.put("rimdark", shade, wx(x) + dx * 0.53, topOf(x, y) + 0.005, wz(y) + dy * 0.53, 1.12, 2, up ? Math.PI / 2 : 0, 0.2); marks.put("rim" + red, edge(red), wx(x) + dx * 0.485, topOf(x, y) + 0.01, wz(y) + dy * 0.485, 1.06, 3, up ? Math.PI / 2 : 0, 0.17); }); }); // 只描整塊的外框：看得出是同壹招打的範圍
      if (u && !u.moved && !u.down && ui.reach && !ui.aim) bdReach(s, u).forEach(p => { const dark = !bdLit(s, p.x, p.y) && u.color !== "dark" && !(u.light > 0); const hot = cells.has(p.x + "," + p.y) || press.has(p.x + "," + p.y); if (!u.acted && bdTouch(s, u, p.x, p.y)) { gold.add(p.x + "," + p.y); put(p.x, p.y, "touch" + hot, touch(hot), 0.8, 3); } else if (hot) put(p.x, p.y, "risky", risky, 0.94, 3); else if (s.shade && s.shade.x === p.x && s.shade.y === p.y || nums.has(p.x + "," + p.y)) marks.put("dot" + dark, dot(dark), wx(p.x) + 0.34, topOf(p.x, p.y), wz(p.y) + 0.32, 0.5, 3); /* 影子那格、寫著數字的格子：點縮小移到角落，疊在影子中間會像壹隻眼睛 */ else put(p.x, p.y, "dot" + dark, dot(dark), 0.72, 3); }); marks.fade(id => id.startsWith("dot"), 0.78);
      marks.fade(id => id.startsWith("soft"), 0.3);
    }
    // 牠占的那格框起來；旁邊站得到的格亮青框（這回合走得到的最明顯）。跟走路的圓點、金圈分得開
    if (s.mode === "turn" && ui.beside && !ui.aim) { put(ui.beside.foe[0], ui.beside.foe[1], "mine", besideFoe, 1.04, 4); ui.beside.cells.forEach(([x, y, ok]) => put(x, y, "beside" + ok, beside(ok), 0.98, 4)); }
    fronts(); const step = (w, hot) => { const p = w.stand || [w.at[0] - w.dir[0], w.at[1] - w.dir[1]]; falls({ cells: [p], dir: [0, 0], rim: true }, hot); put(...p, "foot", foot, 0.9, 4, -T.a); }; if (ui.fall && !ui.aim) { falls(ui.fall, !!(pv && pv.machine)); if (ui.fall.cuts && ui.fall.now) step(ui.fall.now, false); /* 這回合站那格推就連得起來：下面那行說的腳印 */ } if (ui.ways && !ui.aim) ui.ways.forEach(w => { falls(w, true); step(w, true); });
    (ui.pick || []).forEach(w => { const [dx, dy] = w.dir, d = dx > 0 ? 0 : dy > 0 ? 1 : dx < 0 ? 2 : 3; falls(Object.assign({}, w, { bare: true, weak: !w.hits && ui.pick.some(o => o.hits) }), !!w.hits); w.cells.forEach(([x, y]) => { if (s.units.some(v => v.side === "us" && !v.gone && v.x === x && v.y === y)) put(x, y, "hitredpick", hatch("", true), 0.98, 2); }); const taken = ([x, y]) => s.units.some(v => !v.gone && v.x === x && v.y === y), free = w.cells.find(c => !taken(c)), [hx, hy] = free || [w.x + dx, w.y + dy], [ax, az] = free ? [0, 0] : T.back(0, 0.46); marks.put("pick" + d, arrow(d), wx(hx) + ax, topOf(hx, hy) + 0.02, wz(hy) + az, free ? 1.3 : 0.85, 5, 0, 1, true); }); /* 箭頭放在第壹個沒站人的格子（立牌和體力條會蓋住它），手機上約 32px 以上，整條黃色也都能點；整條都站著人就往後讓。畫在最上面：往裡面倒的那支不能被書架擋住 */ // 按了「推倒」：每壹邊壹支金色箭頭，點哪邊就往哪邊倒
    if (s.mode === "turn" && !ui.aim) s.units.filter(v => /^(todo|walked|go)$/.test((ui.state || {})[v.id]) && !v.gone && v !== u).forEach(v => { const fresh = ui.state[v.id] === "todo"; put(v.x, v.y, "todo" + fresh, ring(fresh ? "#a6e36e" : "#7cc8ff", 8), 0.92, 3); }); // 還能動的：腳下的圈跟隊員那排的標籤同色，待命綠、走過了藍
    if (me && hue) s.units.filter(v => v.side === "us" && v.owner !== me && !v.gone && !v.down).forEach(v => put(v.x, v.y, "who" + hue(v.owner), ring(hue(v.owner), 7), 0.98, 3)); // 別人的：腳下是他的顏色
    if (u) put(u.x, u.y, "sel", ring("#ffd257", 9), 1.02, 3);
    const f = s.units.find(v => v.id === ui.focus && !v.gone && v.side === "foe"); if (f) put(f.x, f.y, "focus", ring("#ff9a86", 7, [22, 10]), 1.1, 3);
    (ui.aim || []).forEach(([x, y]) => put(x, y, "aim", ring("#a8ffd0", 13, [22, 10]), 1, 4)); // 道具：可以點的地方，慢慢壹亮壹亮（st.live）；這時候不畫「還能動」的綠圈，不然分不出來
    if (pv && pv.arrow) put(pv.arrow.x, pv.arrow.y, "arrow" + pv.arrow.dir, arrow(pv.arrow.dir), 0.9, 4);
  }

  // ---------- 鏡頭 ----------
  const shake = new Vector3(); let zoom = 1, zoomAt = new Vector3();
  function fit(w, h) {
    sized = [w, h]; const a = w / h, { from, z: oz, need, tall } = lens(T.a, W, H, innerWidth <= 760), vw = Math.max(need, tall * a), k = vw / 2 / zoom; cam.left = -k; cam.right = k; cam.top = k / a; cam.bottom = -k / a;
    const c = zoomAt.clone().multiplyScalar(1 - 1 / zoom); cam.position.set(c.x + shake.x + from[0], from[1] + c.y + shake.y, c.z + oz + from[2]); cam.lookAt(c.x + shake.x, c.y + shake.y, c.z + oz); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }
  // ---------- 轉地圖 ----------
  let hold = 0, want = null, tween = 0; // hold：正在演（招式、進場），先記著 want，演完再轉
  function setTurn(a) {
    T.set(a); dress(); wrapUp(); for (const u of s.units) { const g = pieces.get(u.id); if (g) g.position.copy(spot(u.x, u.y)); }
    thingAt.forEach(standThing); decor.children.forEach(standAt); lampGroup.children.forEach(lampPos); shadeAt();
    crowd(); thin(); light(); if (quarter(T.a) !== quart && marking) drawMarks(); else marks.spin(id => id.startsWith("up"), -T.a); fit(...sized); st.kick(); if (on.turn) on.turn(T.a);
  }
  async function turn(a, sec = 0) {
    want = wrap(a); if (hold) return; const id = ++tween, from = T.a, d = wrap(want - from), to = want; if (!sec || Math.abs(d) < 0.002) { want = null; setTurn(to); return; }
    await st.run(sec, e => { if (id === tween) setTurn(from + d * e); }); if (id === tween) { want = null; setTurn(to); }
  }
  // 演的時候不能轉：動到壹半的先轉完，玩家這時候拖的記著，演完再轉過去
  async function still(f) { if (!hold++) { tween++; if (want !== null) { const a = want; want = null; setTurn(a); } } try { return await f(); } finally { if (!--hold && want !== null) turn(want, 0.3); } }
  const at = (x, y, dy = 0, free = null) => { const r = st.canvas.getBoundingClientRect(), v = (free || spot(x, y, dy)).clone(); if (free) v.y += dy; v.project(cam); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; };
  // 點到誰：格子優先（高的、前面的先），不在格子上才看立牌的身體，最後才找最近的
  function pick(px, py, floor = false) { // floor：只看點在哪一格地板上（書架選方向：黃格才算數，旁邊立牌的身體不搶）
    const o0 = at(0, 0, 0, new Vector3()), step = (x, z, go = T.go) => { const [a, b] = go(x, z); return at(0, 0, 0, new Vector3(a, 0, b)).map((v, i) => v - o0[i]); }, same = (x, z) => [x, z], ex = step(1, 0), ez = step(0, 1), cw = Math.hypot(...step(1, 0, same)), ch = Math.abs(step(0, 1, same)[1]), list = order(W, H, T.go), u = s.units.find(v => v.id === ui.sel), can = new Set(u && !u.down && (s.mode === "walk" || !u.moved) ? bdReach(s, u).map(p => p.x + "," + p.y) : []);
    const cell = cellAt(px, py, { list, at, ex, ez, skip: (x, y) => bdTile(s, x, y) === "#" });
    const has = c => s.units.find(v => !v.gone && v.x === c.x && v.y === c.y), info = c => { const o = has(c); return { cell: c, unit: o || null, thing: s.things.find(t => !t.held && !t.gone && !t.low && t.x === c.x && t.y === c.y) || null, can: can.has(c.x + "," + c.y) }; };
    if (floor) return cell ? info(cell) : null;
    const free = cell && can.has(cell.x + "," + cell.y);
    // 站在高處（書上）的隊友，畫面上會蓋到後面那格的中間：點在走得到那格的圓點上，算走過去
    if (s.mode === "turn" && cell && !free && (has(cell) || {}).side === "us") { const dot = [...can].map(c => c.split(",").map(Number)).find(([x, y]) => { const [cx, cy] = at(x, y); return Math.abs(px - cx) < cw * 0.3 && Math.abs(py - cy) < ch * 0.25; }); if (dot) return info({ x: dot[0], y: dot[1] }); }
    if (cell && (has(cell) || info(cell).thing || (s.mode === "turn" && free))) return info(cell);
    const bodies = s.units.filter(v => !v.gone && !(free && v.side === "us")) /* 走得到的格子贏過隊友的上半身：要換隊員點牠的腳下或下面的卡 */.map(v => { const [cx, cy] = at(v.x, v.y); return { v, in: onBody(px - cx, cy - py, sizeOf(v), cw, ch, !!free) }; }).filter(b => b.in).sort((a, b) => T.go(b.v.x, b.v.y)[1] - T.go(a.v.x, a.v.y)[1]);
    if (bodies.length) return info({ x: bodies[0].v.x, y: bodies[0].v.y });
    if (cell) return info(cell);
    let best = null; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { if (bdBlocked(s, x, y)) continue; const [cx, cy] = at(x, y), d = Math.hypot(px - cx, (py - cy) * 1.2); if (d < 44 && (!best || d < best.d)) best = { d, x, y }; }
    return best ? Object.assign(info({ x: best.x, y: best.y }), { near: true }) : null; // near：不在那格上，只是離得最近
  }
  // 滑鼠底下是什麼：誰手上拿的、燈、地上的東西、怪物、擺設。{ thing, by }、{ lamp }、{ foe } 或 { decor, at }；沒有就 null
  function under(px, py) {
    const cw = Math.abs(at(0, 0, 0, new Vector3(1, 0, 0))[0] - at(0, 0, 0, new Vector3())[0]), w = new Vector3(), on = (m, k) => { const [x, y] = at(0, 0, 0, m.getWorldPosition(w)); return Math.abs(px - x) <= cw * k / 2 && Math.abs(py - y) <= cw * k / 2; };
    for (const [id, m] of handAt) if (on(m, 0.6)) { const t = s.things.find(x => x.id === id); return { thing: t, by: t.held }; }
    const l = lampGroup.children.find(m => m.userData.lamp && on(m, 0.5)); if (l) return { lamp: l.userData.lamp }; // 燈畫得比那壹格高：先問燈，不然會說成後面那壹格的東西
    const p = pick(px, py), t = p && (p.thing || (p.unit && s.things.find(x => x.held === p.unit.id && !x.gone))); if (t && !p.near) return { thing: t, by: t.held || null }; if (p && p.unit && !p.near) return p.unit.side === "foe" ? { foe: p.unit } : null;
    // 拉桿：站在柱子上，比那壹格高。後面那格現在走得過去的，就還是走過去
    if (view.machine && !(p && p.can && !p.near)) { const l = view.machine.levers.find(({ g }) => { const [x, y] = at(0, 0, 0, g.getWorldPosition(w)); return Math.abs(px - x) <= cw * 0.5 && py <= y + cw * 0.5 && py >= y - cw * 0.75; }); if (l) return { lever: l.at }; }
    const d = decor.children.find(m => on(m, 0.86)); return d ? { decor: d.userData.art, at: [d.userData.cell.x, d.userData.cell.y] } : null;
  }

  let marking = true; build(); buildLamps();
  // 空氣裡的灰塵：燈照得到的地方才看得見
  const N = 34, dust = new Points(new BufferGeometry(), new PointsMaterial({ map: dotTex(), color: "#ffe2b0", size: 3, sizeAttenuation: false, transparent: true, opacity: 0.42, depthWrite: false })), dr = seeded(floor * 31), motes = Array.from({ length: N }, () => [dr() * 5 - 2.5, 0.3 + dr() * 1.7, dr() * 4.4 - 2.2, dr() * 6.28, 0.5 + dr()]); dust.geometry.setAttribute("position", new BufferAttribute(new Float32Array(N * 3), 3)); dust.frustumCulled = false; scene.add(dust);
  const flames = lampGroup.children.filter(o => o.isPointLight);
  // 有人在玩的時候：水在流、燈火輕輕晃、灰塵飄、怪物微微喘氣。k 快停時降到 0，回到原來的樣子
  st.live((t, k) => {
    sway(t, k); alive.forEach(fn => fn(t, k)); // 觸手帽的觸手；別的會動的（大機關）
    if (ui.aim) marks.fade(id => id === "aim", 1 - k * 0.55 * (0.5 - 0.5 * Math.cos(t * 4.4))); // 道具可以點的圈，慢慢壹亮壹亮
    if (ui.snag) marks.fade(id => id === "snag", 1 - k * 0.45 * (0.5 - 0.5 * Math.cos(t * 4.4))); // 壹撞就會進去的那個框前面，也這樣亮
    if (seep) thingAt.forEach(g => { if (g.userData.chest) g.userData.chest.breathe(t, k); }); // 縫裡的光
    water.time(t); const f = 1 + k * (Math.sin(t * 7.3) * 0.035 + Math.sin(t * 12.7) * 0.025); glow.intensity = 7 * f * Math.max(0.35, 1 + (s.dim || 0) * 0.3); flames.forEach((p, i) => { p.intensity = 8 * (1 + k * Math.sin(t * 6.1 + i * 2) * 0.07); });
    const p = dust.geometry.attributes.position, c = you.target.position; motes.forEach((m, i) => p.setXYZ(i, c.x + m[0] + Math.sin(t * 0.35 * m[4] + m[3]) * 0.4, c.y + 0.1 + ((m[1] + t * 0.05 * m[4]) % 1.9), c.z + m[2] + Math.cos(t * 0.3 * m[4] + m[3]) * 0.3)); p.needsUpdate = true;
    for (const u of s.units) { const g = pieces.get(u.id); if (g && u.side === "foe" && !u.quiet && !u.gone) g.userData.pic.scale.set(g.userData.k * (1 - k * 0.012 * Math.sin(t * 2.6 + u.x)), g.userData.k * (1 + k * 0.022 * Math.sin(t * 2.6 + u.x)), 1); }
  });
  // 進場的燈。full：第壹次進這間，鏡頭先帶去看牠；再來壹次就直接亮起來
  async function arrive(full = false) {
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
  }
  const view = { draw(ren) { ren.render(scene, cam); if (view.over) view.over(ren); }, over: null, scene, cam, props, world, tall, alive, pieces, spot, topOf, at, pick, turn, get angle() { return want === null ? T.a : want; }, cellW: () => Math.abs(at(0, 0, 0, new Vector3(1, 0, 0))[0] - at(0, 0, 0, new Vector3())[0]), under, sync, light, drawMarks, look,
    async warn() { await st.run(1.05, (e, t) => marks.fade(id => /^(hit|rim)/.test(id), 0.35 + 0.65 * Math.abs(Math.cos(t * Math.PI * 3))), linear); marks.fade(id => /^(hit|rim)/.test(id), 1); }, // 亮招：閃三下就停
    // 牠真的出手的那壹刻：先讓那幾格亮壹下（數字不寫），回傳收掉的函式
    async strike(list, red) { now.clear(); list.forEach(([x, y]) => { now.put("s" + red, hatch("", red), wx(x), topOf(x, y) + 0.01, wz(y), 0.98, 4); }); await st.run(0.24, (e, t) => now.fade(() => true, 0.45 + 0.55 * hop(t)), linear); return () => st.run(0.3, e => now.fade(() => true, 1 - e)).then(() => { now.clear(); now.fade(() => true, 1); }); },
    // 牠被撞到空畫框前面：柱子上那個框跳壹下，地上的框印亮壹下再淡掉
    async framed([x, y]) { const m = decor.children.find(o => o.userData.cell.x === x && o.userData.cell.y === y - 1), k = m && m.scale.clone(); now.clear(); now.put("snag", frameLit, wx(x), topOf(x, y) + 0.01, wz(y), 1.06, 4, 0, 1, true); await st.run(0.42, (e, t) => { if (m) m.scale.copy(k).multiplyScalar(1 + 0.24 * hop(t)); now.fade(() => true, 1 - e); }, linear); if (m) m.scale.copy(k); now.clear(); now.fade(() => true, 1); },
    // 寶箱：lid 這次看的是不是還關著的箱子。是的話先記著，蓋子掀起來才叫 then；gold ＝箱底有布包。seep：還沒打開，縫裡就透光
    box: boxOf, lid(ev, then, gold = false) { const e = ev.find(x => x.t === "see"), b = e && boxOf(e.thing); if (!b || b.opened) return false; b.next = { then, gold }; return true; }, shut: () => [...thingAt.values()].some(g => g.userData.chest && g.userData.chest.next), seep(on) { seep = !!on; thingAt.forEach(g => g.userData.chest && g.userData.chest.seep(seep)); st.kick(); },
    // 大機關（底圖有 machine 才下載）：擺上去。事件在 board_fx.js 接
    machine: null, async wire() { if (!s.machine || view.machine) return; const { makeLive } = await import("./machine_live.js"); view.machine = makeLive({ st, view, s, top: wallTop, riders, snd: k => on.snd && on.snd(k) }); },
    hands, hush() { marking = false; marks.clear(); st.kick(); }, add(u) { if (!pieces.has(u.id)) pieces.set(u.id, makePiece(u)); return pieces.get(u.id); },
    get s() { return s; }, set(next) { s = next; }, rebuild: build, moreLamps: buildLamps, shade: syncShade, unshade,
    fit(w, h) { st.size(w, h); back.fit(w, h); fit(w, h); }, refit: () => fit(...sized),
    async shake(n = 0.09, sec = 0.26) { await st.run(sec, (e, t) => { shake.set(Math.sin(t * 34) * n * (1 - t), Math.cos(t * 27) * n * 0.6 * (1 - t), 0); fit(...sized); }, linear); shake.set(0, 0, 0); fit(...sized); },
    async push(x, y, to = 1.25, sec = 0.4) { zoomAt = spot(x, y); const from = zoom; await st.run(sec, e => { zoom = from + (to - from) * e; fit(...sized); }); },
    arrive: full => still(() => arrive(full)),
    dimTo(v) { amb.intensity = 2.1 * v; you.intensity = 60 * v; },
    water, free() { st.live(null); fx.free(); if (view.machine) view.machine.free(); [discUs, discFoe].forEach(g => g.dispose()); art.free(); back.free(); freeAll(scene); if (st.view === view) st.view = null; pieces.clear(); thingAt.clear(); } };
  const fx = makeFx({ st, view, on, plane, easeIn, hop }); view.play = (ev, next, gap) => still(() => fx.play(ev, next, gap)); view.dice = fx.dice; view.burst = fx.burst;
  await view.wire(); st.view = view; return view;
}
