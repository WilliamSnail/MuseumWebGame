// ================================================================
//  賽馬展廳空地上的展品（three.js，12-26，翊文：「展品可以放一些更有我們特色的東西」「展品照這樣放」）。race_course.js 用。
//    spotsOf({ track, samples, boards, small })   每件放哪 [{ kind, x, z, r, k 縮多少, lane 銅像是第幾隻 }]：照賽道編號算，大家看到的壹樣（手機和電腦的賽道方向不同，各擺各的）
//        不擋跑道、佩佩、箭頭、格子號碼；壹個畫面最多 MOST 件；挑跑的時候看得到的空地，沿著路分散
//    putShow(g, spots, { track, brass, night, small, ready })   做好放進 g：全部展品加起來只多兩塊（東西、玻璃），銅的跟欄杆合在壹起
//    showReady()            轉盤、卡片的圖畫好留著，下壹場不再畫。跑道在準備的時候就開始叫，跑到壹半現做會卡
//  五隻佩佩的銅像照跑道的順序沿路分散，底下牌子只寫顏色：不寫名次、數字，不要讓人以為在說哪壹隻會贏。跟別的展品合成同壹塊，不多畫壹次。
//  帽子每場換壹頂，從九頂鴨舌帽裡挑，旁邊不寫字。只放現在館裡看得到的東西。
//  加壹件：在 MAKE 加壹個、SIZE 寫多大多高、KINDS 排進去。顏色用 one()，圖用 pic()，銅用 gold()，不要另外開材質，不然會多畫壹次。
// ================================================================
import { BackSide, BoxGeometry, BufferAttribute, CircleGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, Group, LatheGeometry, Mesh, MeshLambertMaterial, PlaneGeometry, SphereGeometry, TorusGeometry, Vector2 } from "three";
import { CAP_ART } from "../../core/art_caps.js";
import { canvasOf, seeded, texOf } from "../../fx/gl_stage.js";
import { gavel } from "../../fx/hammer_3d.js";
import { statueOf } from "../../fx/pepe_body.js";
import { cardFace, cardReady } from "../../fx/things_diner.js";
import { capSpot, capTex, makeCap } from "../cellar/board_caps.js";
import { FONT, NAME, makeCushion, onUv, tinted } from "./race_props.js";
import { RACE_WHO } from "./race_who.js";

const HALF = 2.04, STEP = [1.6, 0.6], MOST = 4, LOOK = 0.87; // 跑道半寬；要離開多遠（電腦壹格；手機窄，離壹格就看不到了，只離半格，剛好在格子號碼外面）；鏡頭往下看，壹單位高的東西會蓋到後面多少
const SIZE = { pillow: [1.75, 0.9], cart: [1.35, 2.3], cap: [0.85, 1.9], wheel: [1.05, 2.3], card: [0.9, 1.8], gavel: [1.05, 1.7], bell: [0.75, 1.2], statue: [0.7, 2.1], plant: [0.5, 1.4] }; // [半徑, 多高]
const BIT = 0.68; // 手機的展品縮小壹點：畫面只有 5.5 格寬，跑道就佔 4 格，原來的大小放在哪都會被切掉
const KINDS = ["pillow", "cart", "wheel", "cap", "card", "gavel", "bell"], CAST = Array(5).fill("statue"), PLANTS = ["plant", "plant"];
// 五座銅像要到齊，少哪壹隻都像在偏心。放不滿就換下壹種排法 [先後, 銅像縮多少]：縮小、跟別的穿插，最後才讓銅像先放（這時候可能少壹兩件別的）
const WAYS = [[[...KINDS, ...CAST], 1], [[...KINDS, ...CAST], 0.8], [KINDS.flatMap((k, i) => (i > 0 && i < 6 ? [k, "statue"] : [k])), 0.8], [[...CAST, ...KINDS], 0.8]];

// 跑到 p 的時候，(x, z) 的東西在畫面哪裡：路越高，地上的東西在畫面越下面
const down = (z, p) => z - p.z + LOOK * p.y;
const seen = (x, z, p, small) => (small ? Math.abs(x - p.x) < 3.4 && Math.abs(down(z, p)) < 5 : Math.abs(x - p.x) < 9 && Math.abs(down(z, p)) < 3.4);
// 看得到幾成：上面不躲到頭像和泡泡後面、下面不切掉。手機窄，露出壹部分也算壹點分
const clear = (x, z, p, size, high, small) => {
  const k = down(z, p), dx = Math.abs(x - p.x);
  if (small) return dx < 3.4 && k > -3.8 && k < 5.4 ? (k > LOOK * high - 2.2 && k < 4.5 - size * 0.7 ? 1 : 0.15) * (dx < 2.8 - size ? 1 : 0.3) : 0;
  return k > LOOK * high - 1.4 && k < 2.6 - size * 0.7 && dx < 8.6 - size ? 1 : 0;
};

export function spotsOf({ track, samples, boards, small }) {
  const gap = STEP[small ? 1 : 0], r = seeded((track || 0) + 5), road = samples.filter((_, i) => i % 2 === 0).map(([, p]) => p), list = [], xs = road.map(p => p.x), zs = road.map(p => p.z);
  for (let z = Math.min(...zs) - 6; z <= Math.max(...zs) + 6; z += 0.9) for (let x = Math.min(...xs) - 8; x <= Math.max(...xs) + 8; x += 0.9) {
    const X = x + (r() - 0.5) * 0.4, Z = z + (r() - 0.5) * 0.4; let free = 99, up = 99; // free：離最近的路多遠；up：這裡往後面能多高才不會蓋到路
    for (const p of road) { const dx = Math.abs(p.x - X), dz = p.z - Z; free = Math.min(free, Math.hypot(dx, dz), Math.hypot(dx, dz - LOOK * p.y)); if (dz < 0 && dx < HALF + gap) up = Math.min(up, -dz - Math.sqrt(Math.max(0, (HALF + gap) ** 2 - dx * dx))); }
    if (free > HALF + gap + 0.5 && free < 8) list.push({ x: X, z: Z, free, up });
  }
  const sights = new Map(), close = new Map(), around = q => { if (!close.has(q)) close.set(q, road.map((_, k) => k).filter(k => Math.abs(q.x - road[k].x) < 9 && Math.abs(down(q.z, road[k])) < 7)); return close.get(q); }; // 太遠的路段壹定看不到，不用算
  const near = q => road.reduce((m, p, k) => { const d = Math.hypot(p.x - q.x, p.z - q.z); return d < m[0] ? [d, k] : m; }, [99, 0])[1]; let done;
  for (const [kinds, k] of WAYS) { done = place([...kinds, ...PLANTS], k); if (new Set(done.map(q => q.kind)).size > KINDS.length && done.filter(q => q.kind === "statue").length === 5) break; }
  done.filter(q => q.kind === "statue").sort((a, b) => near(a) - near(b)).forEach((q, i) => { q.lane = i; }); // 照跑道的順序：先跑到的那座是第壹條的
  return done;

  function place(kinds, less) {
    const done = [];
    const sight = (q, size, high) => { const key = size + "," + high; if (!sights.has(key)) sights.set(key, new Map()); const m = sights.get(key); if (!m.has(q)) { const out = []; for (const k of around(q)) { const v = clear(q.x, q.z, road[k], size, high, small); if (v) out.push(k, v); } m.set(q, out); } return m.get(q); }; // 哪幾段路看得到 [第幾段, 幾成, …]：同樣大小的只算壹次，五座銅像才不會讓開場卡壹下
    const many = road.map(() => 0), full = road.map(() => 0); // 跑到每壹段的時候：畫面裡有幾件、整件看得到的有幾件
    kinds.forEach(kind => {
      const k0 = kind === "statue" ? less : 1, [size, high] = SIZE[kind].map(v => v * k0 * (small ? BIT : 1)); let best = null, most = 0;
      for (const q of list) {
        if (q.free < HALF + gap + size || q.up < high * LOOK + size * 0.7 || boards.some(([x, z]) => Math.abs(x - q.x) < 1.5 + size && q.z > z - high * LOOK - size - 0.4 && q.z < z + 2.4 + size) || done.some(o => Math.hypot(o.x - q.x, (o.z - q.z) * 0.8) < o.r + size + 1)) continue;
        let score = 0; const see = sight(q, size, high); for (let i = 0; i < see.length; i += 2) score += see[i + 1] / 4 ** full[see[i]]; // 那段路已經看得到別件的，分數變少，才會分散
        if (kind === "statue" && done.some(o => o.kind === kind && Math.hypot(o.x - q.x, o.z - q.z) < 9)) score *= 0.12; // 銅像不擠在壹起，真的沒地方才放旁邊
        if (score > most && !road.some((p, k) => many[k] >= MOST && seen(q.x, q.z, p, small))) { most = score; best = q; }
      }
      if (best) { done.push({ kind, x: best.x, z: best.z, r: size, k: k0 }); road.forEach((p, k) => { if (seen(best.x, best.z, p, small)) many[k]++; if (clear(best.x, best.z, p, size, high, small) > 0.5) full[k]++; }); }
    });
    return done;
  }
}

// ---------- 圖：全部的展品壹張。左上角壹小塊白的給沒有圖的用 ----------
const CELL = { white: [0, 0, 16, 16], wheel: [0, 0, 512, 512], card: [512, 0, 512, 324], cap: [512, 328, 256, 256], dots: [768, 328, 256, 256], awn: [0, 516, 256, 64], leaf: [260, 516, 64, 64] }, SHEET = 672;
CELL.white = [330, 520, 40, 40]; NAME.forEach((_, i) => { CELL["name" + i] = [4 + i * 176, 588, 168, 80]; });
const uvOf = name => { const [x, y, w, h] = CELL[name]; return [(x + 1) / 1024, 1 - (y + h - 1) / SHEET, (x + w - 1) / 1024, 1 - (y + 1) / SHEET]; };

// 銅像的形狀：整個網頁只捏壹次，每場拿去用的是複製的。準備跑道的時候就壹座壹座先捏，不擠在同壹格
const cast = []; const statue = i => { if (!cast[i]) { const [color, mood, hat] = RACE_WHO[i]; cast[i] = statueOf([color, mood], { round: hat, spot: { ...capSpot({ kind: "pepe", key: "", pick: { 稀有度: "普通", 心情: mood, 顏色: color, 帽子: hat, 姿勢: "站著" } }), lift: hat === "棒球帽" ? 10 : 4 } }); } return cast[i].clone(); };

// 轉盤、昱佩嵐卡的圖：整個網頁只畫壹次。沒讀到的是 null，展品就留素色的，下壹場再試
let drawn = null; const pics = {};
const keepPic = (name, image) => { pics[name] = canvasOf(CELL[name][2], CELL[name][3], (g, w, h) => g.drawImage(image, 0, 0, w, h)); };
const early = i => { if (i < RACE_WHO.length) setTimeout(() => { statue(i).dispose(); early(i + 1); }, 0); };
export const showReady = () => drawn || (cast.length || early(0), drawn = Promise.all([
  Promise.all([import("./casino_wheel_3d.js"), import("./ui_casino_wheel.js")]).then(([w, u]) => keepPic("wheel", w.wheelFace(u.SLOTS3D, CELL.wheel[2]))),
  cardReady().then(() => { const face = cardFace(); if (face) keepPic("card", face); }),
].map(p => p.catch(() => { drawn = null; }))));

export function putShow(g, spots, { track = 0, brass, night, small, ready }) {
  const sheet = canvasOf(1024, SHEET, () => {}), q = sheet.getContext("2d"), tex = texOf(sheet), stuff = new MeshLambertMaterial({ map: tex, vertexColors: true, side: DoubleSide, shadowSide: BackSide, color: new Color("#ffffff").multiplyScalar(night ? 1.45 : 1.05) }), glass = new MeshLambertMaterial({ color: "#dff2ff", transparent: true, opacity: 0.16, depthWrite: false }), stone = night ? ["#d5cbbe", "#a99d90"] : ["#f3ead8", "#ddcfb4"], put = (geo, m, x, y, z) => { const o = new Mesh(geo, m); o.position.set(x, y, z); return o; };
  const one = (geo, color, x = 0, y = 0, z = 0) => { const o = tinted(put(geo, stuff, x, y, z), color), [a, b, c, d] = uvOf("white"), u = geo.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, (a + c) / 2, (b + d) / 2); return o; }, pic = (geo, name, x = 0, y = 0, z = 0) => onUv(tinted(put(geo, stuff, x, y, z), "#ffffff"), uvOf(name)), gold = (geo, x = 0, y = 0, z = 0) => put(geo, brass, x, y, z);
  const box = (w, h, d) => new BoxGeometry(w, h, d), cyl = (a, b, h, n = 20) => new CylinderGeometry(a, b, h, n), ball = (r, n = 12) => new SphereGeometry(r, n, Math.round(n * 0.7)), lathe = (list, n = 20) => new LatheGeometry(list.map(a => new Vector2(...a)), n), turned = (o, x, y = 0, z = 0) => { o.rotation.set(x, y, z); return o; };
  const WOOD = night ? "#7a4b2e" : "#8a5230", RED = "#a3222f", stand = (h, w = 1.15) => [one(box(w + 0.16, 0.12, w + 0.16), stone[1], 0, 0.06), one(box(w, h - 0.2, w), stone[0], 0, 0.02 + h / 2), one(box(w + 0.12, 0.09, w + 0.12), stone[1], 0, h - 0.045)];
  q.fillStyle = "#ffffff"; q.fillRect(...CELL.white); q.fillStyle = "#ec8fa6"; q.fillRect(...CELL.dots); q.fillStyle = "#fff1dc"; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { q.beginPath(); q.arc(768 + 16 + x * 30 + (y % 2) * 14, 328 + 16 + y * 32, 6, 0, 7); q.fill(); }
  for (let i = 0; i < 9; i++) { q.fillStyle = i % 2 ? "#f6ead0" : "#b52a36"; q.fillRect(i * 256 / 9, 516, 29, 64); } q.fillStyle = "#33465a"; q.fillRect(...CELL.card); q.fillStyle = "#3b4a44"; q.fillRect(...CELL.wheel);
  const late = []; // 圖要等的：畫好以後補進大圖
  const picture = name => { const put = () => { if (pics[name]) q.drawImage(pics[name], CELL[name][0], CELL[name][1]); }; if (pics[name]) put(); else late.push(showReady().then(put)); };
  const MAKE = {
    pillow() { // 大抱枕，圍紅絨繩
      const soft = makeCushion("", "", () => {}).children[0], geo = soft.geometry, p = geo.attributes.position, u = geo.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, Math.max(0, Math.min(1, 0.5 + p.getX(i) * 1.6)), Math.max(0, Math.min(1, 0.5 + p.getZ(i) * 1.6 - p.getY(i) * 0.5))); soft.material.dispose(); const c = pic(geo, "dots", 0, 0.4); c.scale.set(3.4, 3.3, 3.4);
      const out = [one(cyl(1.3, 1.4, 0.2, 32), stone[0], 0, 0.1), one(cyl(1.2, 1.2, 0.2, 32), RED, 0, 0.28), turned(gold(new TorusGeometry(1.2, 0.035, 6, 32), 0, 0.38), Math.PI / 2), c], n = 8, R = 1.65;
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([x, z]) => out.push(gold(ball(0.11, 10), x * 0.9, 0.7, z * 0.81), one(new ConeGeometry(0.1, 0.24, 8), "#e9c35a", x * 0.97, 0.54, z * 0.88)));
      for (let i = 0; i < n; i++) { const [x, z, X, Z] = [i + 0.5, i + 1.5].flatMap(k => [Math.cos(k / n * 6.283) * R, Math.sin(k / n * 6.283) * R]), t = one(new TorusGeometry(Math.hypot(X - x, Z - z) / 2, 0.042, 5, 10, Math.PI), RED, (x + X) / 2, 0.7, (z + Z) / 2); out.push(gold(cyl(0.045, 0.06, 0.78, 8), x, 0.39, z), gold(ball(0.085, 8), x, 0.82, z), gold(cyl(0.15, 0.18, 0.05, 12), x, 0.025, z)); t.scale.y = 0.36; t.rotation.set(0, -Math.atan2(Z - z, X - x), 0); t.rotateZ(Math.PI); out.push(t); } return out;
    },
    cap() { // 玻璃櫃裡的鴨舌帽
      const out = [one(box(1.3, 0.62, 1.3), WOOD, 0, 0.31), gold(box(1.4, 0.07, 1.4), 0, 0.64), one(box(1.12, 0.06, 1.12), RED, 0, 0.7), one(cyl(0.2, 0.3, 0.26), stone[0], 0, 0.84), put(box(1.24, 1.12, 1.24), glass, 0, 1.25, 0)]; [-0.61, 0.61].forEach(x => { [-0.61, 0.61].forEach(z => out.push(gold(box(0.035, 1.12, 0.035), x, 1.25, z))); out.push(gold(box(0.035, 0.035, 1.24), x, 1.81), gold(box(1.24, 0.035, 0.035), 0, 1.81, x)); });
      const tmp = makeCap({ tex: null, spot: { x: 100, y: 50, s: 1 }, k: 1, pic: new Mesh(new PlaneGeometry(1, 1), glass) }); let geo = null; tmp.traverse(o => { if (o.userData.cap3d) geo = o.geometry.clone(); }); geo.userData = {}; const hat = onUv(put(geo, stuff, 0, 0.96, -0.02), uvOf("cap")); hat.scale.setScalar(0.0112); hat.rotation.set(-0.1, 0.3, 0); out.push(hat);
      const names = Object.keys(CAP_ART); late.push(capTex(names[track % names.length]).then(t => { if (t) { q.drawImage(t.image, ...CELL.cap); t.dispose(); } })); return out;
    },
    cart() { // 餐車：食物做成小小的簡單形狀，這麼遠看不出細的
      const out = [one(box(2.1, 0.72, 0.95), WOOD, 0, 0.72), one(box(2.24, 0.08, 1.08), "#c98f52", 0, 1.12), gold(box(2.12, 0.05, 0.02), 0, 0.98, 0.49), gold(box(2.12, 0.05, 0.02), 0, 0.46, 0.49)];
      [-0.68, 0.68].forEach(x => { out.push(gold(new TorusGeometry(0.33, 0.055, 6, 20), x, 0.38, 0.53)); for (let i = 0; i < 4; i++) out.push(turned(gold(box(0.62, 0.035, 0.035), x, 0.38, 0.53), 0, 0, i * Math.PI / 4)); }); [-1, 1].forEach(x => out.push(gold(cyl(0.035, 0.035, 1.15, 6), x, 1.7, -0.42), gold(cyl(0.035, 0.035, 0.95, 6), x, 1.6, 0.46)));
      out.push(turned(pic(box(2.36, 0.05, 1.24), "awn", 0, 2.2, 0.03), 0.2)); for (let i = 0; i < 9; i++) out.push(turned(one(cyl(0.131, 0.131, 0.05, 12), i % 2 ? "#f6ead0" : "#b52a36", (i - 4) * 2.36 / 9, 2, 0.64), Math.PI / 2));
      out.push(one(box(0.56, 0.05, 0.4), "#c79b5c", -0.68, 1.19, 0.22)); for (let i = 0; i < 9; i++) out.push(one(ball(0.07, 7), ["#8a4316", "#9c5120", "#7a3812"][i % 3], -0.84 + (i % 3) * 0.16, 1.26, 0.1 + Math.floor(i / 3) * 0.12)); // 烤雞肉
      out.push(one(box(0.6, 0.06, 0.3), "#c08a4e", 0, 1.2, 0.22)); [-0.19, 0, 0.19].forEach(x => { const a = one(ball(0.09, 8), "#fdf8ec", x, 1.27, 0.22), b = one(ball(0.095, 8), x ? "#ef7434" : "#d8344a", x, 1.33, 0.22); a.scale.set(0.9, 0.7, 1.4); b.scale.set(1, 0.45, 1.5); out.push(a, b); }); // 握壽司
      out.push(one(cyl(0.32, 0.22, 0.06, 16), "#dfe4ea", 0.68, 1.2, 0.22)); [-0.14, 0, 0.14].forEach((x, i) => out.push(one(new ConeGeometry(0.1, 0.2, 5), "#fbf7ea", 0.68 + x, 1.33, 0.26 - (i % 2) * 0.08), one(ball(0.05, 6), i % 2 ? "#cf2f22" : "#6aa640", 0.68 + x * 1.3, 1.26, 0.06))); return out; // 飯糰
    },
    wheel() { // 佩佩轉盤：立起來往後靠
      const R = 0.95, d = new Group(), pin = gold(new ConeGeometry(0.1, 0.24, 4), 0, R + 0.02, 0.2), hub = one(ball(0.3, 14), "#2c6b4a", 0, 0, 0.1); pin.rotation.z = Math.PI; hub.scale.z = 0.5; d.add(turned(one(cyl(R, R, 0.1, 32), WOOD, 0, 0, 0.03), Math.PI / 2), pic(new CircleGeometry(R, 40), "wheel", 0, 0, 0.09), one(new TorusGeometry(R + 0.05, 0.1, 8, 36), "#8a4f2a", 0, 0, 0.04), gold(new TorusGeometry(R - 0.03, 0.025, 5, 36), 0, 0, 0.13), hub, gold(ball(0.1, 8), 0, 0, 0.27), pin); d.position.y = 1.5; d.rotation.x = -0.34;
      picture("wheel"); return [...stand(0.42, 1), one(box(0.2, 1.2, 0.14), WOOD, 0, 0.95, -0.12), d];
    },
    card() { // 昱佩嵐卡：靠在銅架上
      const e = new Group(); e.position.set(0, 1.28, 0.05); e.rotation.x = -0.42; [-0.45, 0.45].forEach(x => e.add(gold(box(0.06, 1.3, 0.05), x, 0, -0.06))); e.add(gold(box(1.5, 0.06, 0.2), 0, -0.56, 0.04), one(box(1.7, 1.07, 0.05), "#2b3e52"), pic(new PlaneGeometry(1.68, 1.06), "card", 0, 0, 0.03));
      picture("card"); return [...stand(0.7), e];
    },
    gavel() { // 拍賣槌：木座墊著
      const h = gavel(), out = [...stand(0.66, 1.3), one(cyl(0.5, 0.56, 0.16), night ? "#6b3a1c" : "#7a4522", -0.6, 0.74, 0.3), one(box(1.1, 0.05, 1.1), RED, 0, 0.67)]; h.scale.setScalar(1.35); h.position.set(0.86, 1.2, 0); h.rotation.set(0, 0.35, -0.1); h.traverse(o => { if (!o.isMesh) return; if (o.geometry.type === "CylinderGeometry") o.material = brass; else { one(o.geometry, "#9a5a2c"); o.material = stuff; } }); return [...out, h];
    },
    statue(i) { // 五隻佩佩的銅像
      const name = "name" + i, [x, y, w, h] = CELL[name], o = put(statue(i), stuff, 0, 0.58, 0); o.scale.setScalar(1.12); q.fillStyle = "#3a2110"; q.fillRect(x, y, w, h); q.strokeStyle = "#e9c35a"; q.lineWidth = 4; q.strokeRect(x + 4, y + 4, w - 8, h - 8); q.fillStyle = "#ffe9ae"; q.font = `900 62px ${FONT}`; q.textAlign = "center"; q.textBaseline = "middle"; q.fillText(NAME[i], x + w / 2, y + h / 2 + 3);
      const u = o.geometry.attributes.uv, [a, b, c, d] = uvOf("white"); for (let k = 0; k < u.count; k++) u.setXY(k, (a + c) / 2, (b + d) / 2); return [...stand(0.6, 0.95), turned(one(box(1.16, 0.56, 0.06), stone[1], 0, 0.33, 0.66), -0.75), turned(pic(new PlaneGeometry(1.08, 0.5), name, 0, 0.355, 0.684), -0.75), o] /* 牌子往後斜：鏡頭在上面，直直貼著會被底座的邊蓋住 */;
    },
    bell() { return [...stand(0.7, 1), one(cyl(0.44, 0.48, 0.09), "#6b3a1c", 0, 0.75), gold(lathe([[0.4, 0], [0.4, 0.05], [0.36, 0.2], [0.24, 0.34], [0.08, 0.4], [0, 0.4]]), 0, 0.8), gold(cyl(0.07, 0.07, 0.1, 8), 0, 1.24), gold(ball(0.1, 10), 0, 1.31)]; },
    plant() { const out = [one(lathe([[0.02, 0], [0.3, 0], [0.42, 0.5], [0.46, 0.52], [0.46, 0.6], [0.36, 0.6]], 16), stone[0])]; for (let i = 0; i < 16; i++) { const leaf = one(new ConeGeometry(0.13, 0.95, 4), i % 2 ? "#59964f" : "#3f7a45"); leaf.geometry.translate(0, 0.47, 0); leaf.scale.z = 0.25; leaf.position.y = 0.52; leaf.rotation.set(0.35 + (i % 3) * 0.3, i * 2.4, 0, "YXZ"); out.push(leaf); } return out; },
  };
  // 每件的零件都搬到第壹層，weld 才合得起來
  spots.forEach(({ kind, x, z, lane, k }) => { const o = new Group(); o.add(...MAKE[kind](lane)); o.position.set(x, 0, z); o.rotation.y = -0.08; o.scale.setScalar((small ? 1.1 * BIT : 1.1) * k); o.updateMatrixWorld(true); const parts = []; o.traverse(m => { if (m.isMesh) parts.push(m); }); parts.forEach(m => { m.removeFromParent(); m.matrixWorld.decompose(m.position, m.quaternion, m.scale); m.castShadow = m.material === stuff; m.receiveShadow = m.material === stuff; g.add(m); }); });
  late.forEach(p => p.then(() => { if (g.parent) { tex.needsUpdate = true; ready(); } }).catch(() => {})); // 圖沒讀到就留素色的
}
