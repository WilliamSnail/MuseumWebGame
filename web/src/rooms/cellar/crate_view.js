// ================================================================
//  地下重造（決定 0207）：木箱。五層疊起來的剖面，走過的亮著、下壹層只亮壹點、還沒到的是暗的（翊文 12-22：「用你three.js之類的方式畫」）
//    makeCrateView({ floors, sel, part, wide, tall })  floors：[{ n, st: "done"|"next"|"lock", foes: [怪物] }]；part：每層多高的比例（crate_ui.js 算）；wide：電腦的比例（手機的箱子比較寬、樓層比較扁）→ { select, enter, box, fit(寬, 高, wide, 四邊留幾 px 給牆上的東西 { t, r, b, l }), free }；tall：樓層拉高幾倍（電腦的視窗瘦的時候，箱子才撐得滿；crateTall 算）
//  去得了的樓層高、還沒到的矮；整個木箱壹樣高，鏡頭不用動
//  停著不畫。圖都是現成的：地板和牆 map-b1～b5、怪物 foe-*（安靜了用第三格，沒去過的塗黑）、提燈。
// ================================================================
import { AmbientLight, BoxGeometry, Color, DirectionalLight, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, OrthographicCamera, PlaneGeometry, PointLight, Scene, Vector3 } from "three";
import { canvasOf, coverBack, freeAll, linear, loadImg, paperCanvas, planks, plane, stage, standee, texOf, tileTex } from "./gl_kit.js";

const FH = 1.62, D = 1.9;
// lift：還沒走過的時候牆提亮幾倍。黑影要看得到，每層跟牆的明暗差 1.5 倍以上（crate_check 會量）
const LOOK = [
  { floor: "b1", wall: "b1", tint: "#8a7468", light: "#ffb45e", lift: 1 }, { floor: "b2", wall: "b2", tint: "#7d8596", light: "#cfe0ff", lift: 1.9 }, { floor: "b1", wall: "b3", tint: "#d4d4d4", light: "#b9d67a", lift: 4 }, { floor: "b4", wall: "b1", tint: "#7c6348", light: "#ffc25a", lift: 13.5 }, { floor: "b5", wall: "b5", tint: "#f0e6d2", light: "#ffffff", lift: 0.85 },
];
const WIDE = 5.7, NONE = { t: 0, r: 0, b: 0, l: 0 }, ROOM = [1.4, 0.95]; // ROOM：箱子外面的屋頂、底座要多留的寬和高
export const crateTall = (w, h, i, n) => Math.min(1.4, Math.max(1, ((h - i.t - i.b) / (w - i.l - i.r) * (WIDE + ROOM[0]) - ROOM[1]) / (n * FH)));
export async function makeCrateView({ floors, sel: first = 0, part, wide: big = true, tall = 1 }) {
  const W = big ? WIDE : 11.7, unit = floors.length * FH * tall / part.reduce((a, b) => a + b, 0), hs = part.map(p => p * unit), yOf = i => FH / 2 - hs.slice(0, i).reduce((a, b) => a + b, 0) - hs[i] / 2;
  const st = stage(), sc = new Scene(), body = new Group(), cam = new OrthographicCamera(-1, 1, 1, -1, 0.1, 60); sc.background = new Color("#0f0b0e"); sc.add(body); const back = await coverBack(sc, 2.4);
  const urls = [...new Set(LOOK.flatMap(l => [l.floor, l.wall]))], foes = [...new Set(floors.flatMap(f => f.foes))], im = {}; let sel = first, dead = false, size = [1, 1, false, NONE], zoom = 1;
  await Promise.all([...urls.map(async k => { im[k] = await loadImg(`/cellar_fight/map-${k}.webp`); }), ...foes.map(async k => { im["foe:" + k] = await loadImg(`/cellar_fight/foe-${k}.webp`); }), (async () => { im.lamp = await loadImg("/cellar/lantern.webp"); im.frame = await loadImg("/cellar_board/frame-wood.webp"); })(), (async () => { im.npc = await loadImg("/cellar_board/prop-number-machine.webp"); })()]);
  const dir = new DirectionalLight("#ffe6c4", 1.25); dir.position.set(-3, 5, 8); const lights = [new AmbientLight("#a79ab8", 1.7), dir]; sc.add(...lights);
  const wood = im.frame ? tileTex(im.frame) : planks(21, "#8a5f3b", "#53351f"), dark = planks(22, "#4a3020", "#2c1b12"), lam = m => new MeshLambertMaterial(m), box = (w, h, d, m, x, y, z) => { const b = new Mesh(new BoxGeometry(w, h, d), m); b.position.set(x, y, z); return b; };
  const H = floors.length * FH * tall, post = (() => { const t = wood.clone(); t.center.set(0.5, 0.5); t.rotation = Math.PI / 2; t.repeat.set(3.4, 1); t.needsUpdate = true; return lam({ map: t }); })(), frame = lam({ map: wood }), top = lam({ map: wood, color: "#e0bd92" });
  body.add(box(0.26, H + 0.3, D + 0.25, post, -W / 2 - 0.13, -H / 2 + 0.85, 0), box(0.26, H + 0.3, D + 0.25, post, W / 2 + 0.13, -H / 2 + 0.85, 0), box(W + 0.9, 0.28, D + 0.4, frame, 0, -H + 0.72, 0), box(W + 1.3, 0.2, D + 0.5, top, 0, FH - 0.62, 0));
  const surf = (k, rx, ry) => { const t = tileTex(im[k]); t.repeat.set(rx, ry); return t; };
  const foeX = big ? [-1.05, 0.1, 1.35] : [-0.75, 0.45, 1.75]; // 三隻守門的站哪
  floors.forEach((f, i) => {
    const L = LOOK[i], y = yOf(i), FH = hs[i], WR = W / 5.7, dim = f.st === "lock" ? 0.2 : f.st === "next" ? 0.62 : 1, sh = c => new Color(c).multiplyScalar(dim);
    body.add(box(W, FH, 0.08, lam({ map: surf(L.wall, 3.3 * WR * 1.62 / Math.max(FH, 1.2), 0.95), color: sh(L.tint).multiplyScalar(f.st === "done" ? 1 : L.lift) }), 0, y, -D / 2), box(W, 0.12, D, lam({ map: surf(L.floor, 3 * WR, 1), color: sh("#ffffff") }), 0, y - FH / 2 + 0.06, 0), box(W, 0.15, 0.07, lam({ map: dark, color: sh("#e8c79a") }), 0, y - FH / 2 + 0.05, D / 2 + 0.03));
    const lx = W / 2 - 0.42, m = lam({ map: wood, color: sh("#ffdca8") }); [-0.17, 0.17].forEach(d => body.add(box(0.055, FH - 0.1, 0.055, m, lx + d, y + 0.02, -D / 2 + 0.12))); for (let k = 0; k * 0.24 < FH - 0.4; k++) body.add(box(0.34, 0.045, 0.05, m, lx, y - FH / 2 + 0.3 + k * 0.24, -D / 2 + 0.13)); // 梯子
    f.foes.slice(0, 3).forEach((k, j) => { const g = j === 2, s = (g ? 1.3 : 1) * Math.min(1.45, FH / 1.62), x = foeX[j], done = f.st === "done", c = paperCanvas(im["foe:" + k], { i: done ? 2 : 0, n: 3, flat: done ? null : "#08060a", edge: done ? 1 : 0 }); const p = done ? standee(texOf(c), s, { glow: 0.3 }) : new Mesh(plane, new MeshBasicMaterial({ map: texOf(c), transparent: true, opacity: f.st === "next" ? 0.92 : 0.6 })); p.scale.set(s, s, 1); p.castShadow = false; p.position.set(x, y - FH / 2 + 0.12 + s / 2, -0.45 + j * 0.28); body.add(p); });
    if (f.st !== "lock") { const p = new PointLight(L.light, f.st === "done" ? (i === 4 ? 4.5 : 11) : 4.5, 4.4, 1.4); p.position.set(0.2, y + 0.35, 0.75); body.add(p); }
  });
  // 號碼機：站在 B1 左邊（名牌和點他的鈕在 crate_npc.js）。手機樓層矮，鈕往上長到 44px
  const nh = hs[0] * (big ? 0.46 : 0.74), NPC = { x: big ? -W / 2 + 0.72 : -W / 2 + 3.95, y: yOf(0) - hs[0] / 2 + 0.12, w: nh * 0.63, h: nh }; if (im.npc) { const p = standee(texOf(im.npc), 1, { glow: 0.42 }); p.scale.set(NPC.w, NPC.h, 1); p.castShadow = false; p.position.set(NPC.x, NPC.y + NPC.h / 2, 0.3); body.add(p); }
  // 提燈：垂到選的那壹層
  const lamp = new Group(), lt = texOf(canvasOf(256, 256, g => { if (im.lamp) { const k = 240 / im.lamp.height; g.drawImage(im.lamp, 128 - im.lamp.width * k / 2, 8, im.lamp.width * k, 240); } })), pic = new Mesh(plane, new MeshBasicMaterial({ map: lt, transparent: true })), glow = new PointLight("#ffc06a", 9, 4.2, 1.5), halo = new Mesh(plane, new MeshBasicMaterial({ transparent: true, depthWrite: false, map: texOf(canvasOf(128, 128, g => { const r = g.createRadialGradient(64, 64, 4, 64, 64, 64); r.addColorStop(0, "rgba(255,205,120,.55)"); r.addColorStop(1, "rgba(255,190,90,0)"); g.fillStyle = r; g.fillRect(0, 0, 128, 128); })) })), rope = new Mesh(new PlaneGeometry(0.03, 1), new MeshBasicMaterial({ color: "#c9a25a" }));
  pic.scale.setScalar(big ? 0.5 : 1.05); halo.scale.set(1.9, 1.9, 1); halo.position.z = -0.02; glow.position.z = 0.5; lamp.add(halo, pic, glow); sc.add(lamp, rope); let lampY = yOf(sel) + 0.22;
  const hang = () => { const t = FH - 0.6, x = big ? 0.52 : 1.02; lamp.position.set(x, lampY, 0.72); rope.scale.y = Math.max(0.1, t - lampY - 0.22); rope.position.set(x, (t + lampY + 0.22) / 2, 0.7); };
  function cams() { const [w, h, wide, i] = size, a = w / h, vh = Math.max((H + (wide ? ROOM[1] : 0.58)) * h / (h - i.t - i.b), (W + ROOM[0]) * h / (w - i.l - i.r)), k = vh / 2 / zoom, sx = (i.l - i.r) * k / h, sy = (i.t - i.b) * k / h, cy = -H / 2 + 0.98, q = 1 - 1 / zoom, ty = cy + (yOf(sel) - cy) * q; cam.left = -k * a - sx; cam.right = k * a - sx; cam.top = k + sy; cam.bottom = -k + sy; cam.position.set(0, ty + 2.1, 12); cam.lookAt(0, ty, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); }
  hang(); const view = { draw(ren) { ren.shadowMap.enabled = false; ren.render(sc, cam); ren.shadowMap.enabled = true; },
    get sel() { return sel; }, fit(w, h, wide, i = NONE) { size = [w, h, wide, i]; st.size(w, h); back.fit(w, h); cams(); },
    async select(i) { sel = i; const a = lampY, b = yOf(i) + 0.22; await st.run(Math.min(0.55, 0.2 + Math.abs(a - b) * 0.08), e => { if (sel !== i) return; lampY = a + (b - a) * e; hang(); }); },
    async enter() { // 燈先亮起來、晃兩下，鏡頭往那盞燈靠過去，別的地方暗下來
      const am = lights.map(l => l.intensity), g0 = glow.intensity; await st.run(0.78, (e, t) => { const k = t * t * (3 - 2 * t), z = t < 0.3 ? 0 : (t - 0.3) / 0.7; zoom = 1 + z * z * 3.2; lights.forEach((l, i) => { l.intensity = am[i] * (1 - k * 0.8); }); glow.intensity = g0 * (1 + Math.sin(Math.min(1, t * 1.6) * Math.PI / 2) * 2.4); halo.scale.setScalar(1.9 + k * 2.6); lamp.rotation.z = Math.sin(t * 13) * 0.2 * (1 - t * 0.5); cams(); }, linear);
      lights.forEach((l, i) => { l.intensity = am[i]; }); glow.intensity = g0; halo.scale.set(1.9, 1.9, 1); lamp.rotation.z = 0;
    }, async back() { zoom = 2.6; await st.run(0.5, e => { zoom = 2.6 - 1.6 * e; cams(); }); zoom = 1; cams(); st.kick(); },
    box(i) { const p = (x, y) => new Vector3(x, y, D / 2).project(cam), a = p(-W / 2, yOf(i) + hs[i] / 2), b = p(W / 2, yOf(i) - hs[i] / 2), X = v => (v + 1) / 2 * size[0], Y = v => (1 - v) / 2 * size[1]; return { left: X(a.x), top: Y(a.y), width: X(b.x) - X(a.x), height: Y(b.y) - Y(a.y) }; },
    // 檢查用（crate_check.cjs）：守門的黑影中間、旁邊的牆，在畫面上的哪裡
    marks(i) { const s = 1.3 * Math.min(1.45, hs[i] / 1.62), y0 = yOf(i) - hs[i] / 2 + 0.12, at = (x, y, z) => { const q = new Vector3(x, y, z).project(cam); return [(q.x + 1) / 2 * size[0], (1 - q.y) / 2 * size[1]]; }; return { foe: at(foeX[2], y0 + s * 0.45, 0.11), wall: at((foeX[1] + foeX[2]) / 2, y0 + hs[i] * 0.5, -D / 2 + 0.05) }; },
    npc() { const p = (x, y) => new Vector3(x, y, 0.3).project(cam), a = p(NPC.x - NPC.w / 2, NPC.y + NPC.h), b = p(NPC.x + NPC.w / 2, NPC.y), X = v => (v + 1) / 2 * size[0], Y = v => (1 - v) / 2 * size[1]; const w = Math.max(44, X(b.x) - X(a.x)), t = Math.max(44, Y(b.y) - Y(a.y)); return { left: (X(a.x) + X(b.x) - w) / 2, top: Y(b.y) - t, width: w, height: t }; },
    free() { if (dead) return; dead = true; back.free(); freeAll(sc); if (st.view === view) st.view = null; } };
  st.view = view; return view;
}
