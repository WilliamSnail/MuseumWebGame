// ================================================================
//  拚經濟的小街（three.js，12-24，翊文：「拚經濟也可以重新做一下嗎」）：海上壹座碼頭、五塊空地，過壹關蓋壹棟、窗戶亮起來；爆掉整條街沉到海裡。
//    town()  整個遊戲只有壹份，畫在牌桌那張畫布上（glTable，跟 21 點輪流用）
//      .host(框)  把畫布放進框裡；每次重畫都叫，大小壹樣就不重算    .set(幾棟, 沉了沒)  直接變成那個樣子（中途進來、跳過）
//      .build(第幾棟)  擲的時候：蓋到壹半在抖    .finish  過關：蓋好、亮燈    .drop  沒過：垮掉    .sink  整條街沉下去    .cheer  收手、到頂：灑金粉
//    townWarm()  先準備好，畫面檔載入時叫
//  結果是伺服器決定的，這裡只演。材料從 fx/gl_mats.js。只能用 import() 載入；沒有顯示卡的用平面的關數（ui_casino_econ.js）。
// ================================================================
import { BoxGeometry, ConeGeometry, CylinderGeometry, DirectionalLight, Fog, Group, HemisphereLight, Mesh, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, RingGeometry, Scene, SphereGeometry, Vector3 } from "three";
import { canvasOf, easeOut, glTable, hop, linear, seeded, texOf } from "../../fx/gl_stage.js";
import { mat, roomLight } from "../../fx/gl_mats.js";
import { sparks } from "../../fx/gl_props.js";

const N = 5, GAP = 2, SEA = -0.32, xOf = i => (i - (N + 1) / 2) * GAP; // 第幾棟（1～5）在哪裡
const box = (w, h, d) => new BoxGeometry(w, h, d);
function put(to, geo, m, x = 0, y = 0, z = 0) { const o = new Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; to.add(o); return o; }
// 有窗戶的牆：同壹張排法畫兩次，壹張是牆的顏色，壹張是晚上亮的窗
function wall(cols, rows, tone, seed) {
  const W = 64 * cols, H = 72 * rows, r = seeded(seed), on = Array.from({ length: cols * rows }, () => r() > 0.22), each = (g, f) => { for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) f(x * 64 + 14, y * 72 + 12, on[y * cols + x]); };
  const map = texOf(canvasOf(W, H, g => { g.fillStyle = tone; g.fillRect(0, 0, W, H); for (let i = 0; i < W * 3; i++) { g.fillStyle = r() > 0.5 ? "#ffffff0c" : "#0000000f"; g.fillRect(r() * W, r() * H, 3, 2); } for (let y = 1; y < rows; y++) { g.fillStyle = "#0003"; g.fillRect(0, y * 72 - 2, W, 3); } each(g, (x, y) => { g.fillStyle = "#3a2a1e"; g.fillRect(x - 4, y - 4, 44, 52); g.fillStyle = "#26323a"; g.fillRect(x, y, 36, 44); g.fillStyle = "#3a2a1e"; g.fillRect(x + 16, y, 4, 44); g.fillStyle = "#fff3"; g.fillRect(x - 6, y + 48, 48, 4); }); }));
  const lit = texOf(canvasOf(W, H, g => { g.fillStyle = "#000"; g.fillRect(0, 0, W, H); each(g, (x, y, o) => { if (!o) return; g.fillStyle = "#ffd27a"; g.fillRect(x, y, 16, 44); g.fillRect(x + 20, y, 16, 44); }); }));
  return new MeshStandardMaterial({ map, emissiveMap: lit, emissive: "#ffc766", emissiveIntensity: 0, roughness: 0.85 });
}
const lampMat = () => new MeshStandardMaterial({ color: "#fff1c8", emissive: "#ffcf70", emissiveIntensity: 0, roughness: 0.5 });
const awning = () => texOf(canvasOf(128, 32, g => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? "#f4e6c8" : "#a8303a"; g.fillRect(i * 16, 0, 16, 32); } }));

// 五棟：攤子、騎樓老屋、會議大樓、銀行、博物館。lit 是會亮的材質，h 是多高（埋進地下多深才看不見）
const HOUSES = [
  g => { const l = lampMat(), wood = mat("wood", { color: "#8a5a36" }); put(g, box(1.2, 0.5, 0.7), wood, 0, 0.25, 0); put(g, box(1.3, 0.06, 0.8), mat("wood", { color: "#c08a54" }), 0, 0.52, 0); [-0.55, 0.55].forEach(x => put(g, box(0.05, 1.1, 0.05), wood, x, 0.55, 0.3));
    const a = put(g, box(1.45, 0.05, 0.95), new MeshStandardMaterial({ map: awning(), roughness: 0.9 }), 0, 1.12, 0.12); a.rotation.x = 0.28; [-0.35, 0, 0.35].forEach(x => put(g, new SphereGeometry(0.07, 12, 10), l, x, 0.95, 0.42)); return { h: 1.4, lit: [l] }; },
  g => { const w = wall(3, 2, "#cdb48a", 3), l = lampMat(), trim = mat("clay", { color: "#9a4a38" }); put(g, box(1.35, 1.05, 0.95), w, 0, 1.0, 0); put(g, box(1.35, 0.48, 0.5), mat("clay", { color: "#3a2a22" }), 0, 0.24, -0.22); [-0.6, 0, 0.6].forEach(x => put(g, box(0.13, 0.48, 0.13), trim, x, 0.24, 0.38));
    put(g, box(1.45, 0.08, 1.05), trim, 0, 0.5, 0); put(g, box(1.45, 0.12, 1.05), trim, 0, 1.57, 0); put(g, box(0.5, 0.22, 0.06), l, 0, 0.66, 0.52); return { h: 1.75, lit: [w, l] }; },
  g => { const w = wall(4, 5, "#8f9ba0", 9); put(g, box(1.3, 2.1, 1), w, 0, 1.1, 0); put(g, box(1.4, 0.1, 1.1), mat("clay", { color: "#5c6468" }), 0, 0.05, 0); put(g, box(1.38, 0.08, 1.08), mat("clay", { color: "#5c6468" }), 0, 2.18, 0); put(g, new CylinderGeometry(0.17, 0.17, 0.26, 20), mat("brass"), 0.34, 2.34, -0.15); return { h: 2.55, lit: [w] }; },
  g => { const stone = () => mat("clay", { color: "#d9cdb2" }), l = lampMat(); put(g, box(1.6, 0.12, 1.2), stone(), 0, 0.06, 0); put(g, box(1.48, 0.12, 1.08), stone(), 0, 0.18, 0); put(g, box(1.2, 1.1, 0.7), mat("clay", { color: "#6d5a48" }), 0, 0.78, -0.12); put(g, box(0.36, 0.72, 0.04), l, 0, 0.6, 0.25);
    [-0.56, -0.19, 0.19, 0.56].forEach(x => put(g, new CylinderGeometry(0.075, 0.09, 1.1, 16), stone(), x, 0.79, 0.4)); put(g, box(1.44, 0.14, 1.06), stone(), 0, 1.4, 0); const p = put(g, new CylinderGeometry(0.5, 0.5, 0.98, 3), mat("brass"), 0, 1.6, 0); p.rotation.set(Math.PI / 2, 0, Math.PI); p.scale.set(1.62, 1, 0.55); return { h: 2.1, lit: [l] }; },
  g => { const stone = () => mat("clay", { color: "#e6d8b8" }), w = wall(5, 1, "#cbb892", 21), l = lampMat(); put(g, box(1.8, 0.14, 1.3), stone(), 0, 0.07, 0); put(g, box(1.6, 0.95, 0.9), w, 0, 0.62, -0.05); [-0.7, -0.35, 0.35, 0.7].forEach(x => put(g, new CylinderGeometry(0.07, 0.085, 0.95, 16), stone(), x, 0.62, 0.52)); put(g, box(1.75, 0.13, 1.25), stone(), 0, 1.16, 0);
    put(g, new CylinderGeometry(0.52, 0.56, 0.36, 28), l, 0, 1.4, 0); put(g, new CylinderGeometry(0.6, 0.6, 0.07, 28), stone(), 0, 1.6, 0); put(g, new SphereGeometry(0.56, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), mat("brass", { rough: 0.32 }), 0, 1.62, 0); put(g, new ConeGeometry(0.05, 0.36, 10), mat("brass"), 0, 2.32, 0); return { h: 2.6, lit: [w, l] }; },
];

let T = null;
export const town = () => T || (T = make());
function make() {
  const st = glTable(), scene = new Scene(), cam = new PerspectiveCamera(26, 1, 1, 60), sun = new DirectionalLight("#ffe2b0", 2.3);
  scene.fog = new Fog("#24505e", 15, 44); scene.background = texOf(canvasOf(1024, 512, g => { const s = g.createLinearGradient(0, 0, 0, 512); [[0, "#0b1524"], [0.22, "#1b3a4a"], [0.36, "#24505e"], [1, "#24505e"]].forEach(a => s.addColorStop(...a)); g.fillStyle = s; g.fillRect(0, 0, 1024, 512); const r = seeded(5); for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(255,244,214,${0.25 + r() * 0.5})`; g.fillRect(r() * 1024, r() * 110, 2, 2); } })); scene.environment = roomLight(); scene.environmentIntensity = 0.55; scene.add(new HemisphereLight("#9fc3d8", "#3a2a20", 0.75), sun, sun.target);
  sun.position.set(-5, 8, 7); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -6.5, right: 6.5, top: 5, bottom: -4, near: 1, far: 22 }); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.02;
  // 海：壹大片會起伏的面
  const seaGeo = new PlaneGeometry(110, 60, 64, 34), sea = new Mesh(seaGeo, new MeshStandardMaterial({ color: "#0f4450", roughness: 0.22, metalness: 0.15 })); seaGeo.rotateX(-Math.PI / 2); sea.position.set(0, SEA, -20); sea.receiveShadow = true; scene.add(sea);
  const P = seaGeo.attributes.position, sx = Array.from({ length: P.count }, (_, i) => P.getX(i)), sz = Array.from({ length: P.count }, (_, i) => P.getZ(i));
  const waves = (t, rough = 1) => { for (let i = 0; i < P.count; i++) P.setY(i, (Math.sin(sx[i] * 1.1 + t * 1.3) * 0.035 + Math.sin(sz[i] * 1.7 - t * 1.1 + sx[i] * 0.4) * 0.03) * rough); P.needsUpdate = true; seaGeo.computeVertexNormals(); };
  // 碼頭：石頭檯面、銅邊、五塊空地、四盞路燈
  const land = new Group(); scene.add(land); put(land, box(N * GAP + 0.5, 0.6, 2.7), mat("clay", { color: "#94866c", repeat: [12, 3] }), 0, -0.3, 0); put(land, box(N * GAP + 0.56, 0.07, 0.06), mat("brass"), 0, -0.05, 1.36);
  const plots = Array.from({ length: N }, (_, k) => { const m = new Mesh(new RingGeometry(0.98, 1.06, 4), new MeshStandardMaterial({ color: "#c99a45", emissive: "#ffc65a", emissiveIntensity: 0, roughness: 0.4 })); m.rotation.set(-Math.PI / 2, 0, Math.PI / 4); m.position.set(xOf(k + 1), 0.012, 0); m.receiveShadow = true; land.add(m); return m; });
  const lamps = Array.from({ length: N - 1 }, (_, k) => { const g = new Group(), l = lampMat(); put(g, new CylinderGeometry(0.025, 0.04, 0.9, 8), mat("dark"), 0, 0.45, 0); put(g, new SphereGeometry(0.085, 14, 12), l, 0, 0.94, 0); g.position.set(xOf(k + 1) + GAP / 2, 0, 1.05); land.add(g); return l; });
  const houses = HOUSES.map((f, k) => { const g = new Group(), x = f(g); g.position.x = xOf(k + 1); g.rotation.y = (2 - k) * 0.05; land.add(g); return { g, ...x, up: 0, on: 0 }; });
  const dots = sparks(90); scene.add(dots.mesh); const hide = () => { for (let i = 0; i < dots.n; i++) dots.put(i, 0, 0, 0, 0, "#fff", 0); dots.done(); };
  const view = { draw(ren) { ren.render(scene, cam); } };
  const edge = new Vector3(); let wide = "", low0 = 6; let n = -1, gone = false, mid = false, turn = 0, w = 0, hh = 0;
  const pose = (h, up, on) => { h.up = up; h.on = on; h.g.visible = up > 0.001; h.g.position.y = -h.h * (1 - up); h.lit.forEach(m => { m.emissiveIntensity = on * 1.25; }); };
  const lights = (k, dim = 1) => { lamps.forEach((l, i) => { l.emissiveIntensity = i < k ? 2 * dim : 0; }); plots.forEach((p, i) => { p.material.emissiveIntensity = i === k ? 0.9 * dim : 0; }); };
  const low = k => { land.position.y = -4.2 * k; land.rotation.set(0.1 * k, 0, 0.16 * Math.min(1, k * 1.8)); };
  const run = (sec, f, ease = linear) => { const me = turn; return st.run(sec, (v, t) => { if (me === turn) f(v, t); }, ease); };
  // 灑出去的小點：從 at(i) 噴，g 是掉多快
  const burst = (sec, at, { up = 2.4, side = 1.6, g = 4, size = 0.16, tone = ["#ffd768", "#fff3cf"] } = {}) => { const r = seeded(Math.floor(performance.now())), q = Array.from({ length: dots.n }, (_, i) => ({ p: at(i, r), x: (r() - 0.5) * 2 * side, y: up * (0.45 + r() * 0.75), s: size * (0.5 + r()), w: r() * 0.25 })); return run(sec, (_, t) => { q.forEach((d, i) => { const u = Math.max(0, t - d.w) / (1 - d.w), s = u * sec; dots.put(i, d.p[0] + d.x * s, d.p[1] + d.y * s - g * 0.5 * s * s, d.p[2], u > 0 ? d.s : 0, tone[i % tone.length], u > 0 ? 1 - u : 0); }); dots.done(); }).then(hide); };
  const me = {
    st, canvas: st.canvas,
    host(el) {
      if (st.view !== view) { st.stopJobs(); st.view = view; st.onLost = () => { T = null; }; w = 0; st.live((t, k) => { if (st.view !== view || !st.canvas.isConnected) { st.live(null); return; } waves(t, 1); if (!st.busy()) houses.forEach((h, i) => { if (h.on > 0.9) h.lit[0].emissiveIntensity = 1.25 + Math.sin(t * 2.2 + i * 1.7) * 0.12 * k; }); }); st.wake(); }
      if (st.canvas.parentNode !== el) el.prepend(st.canvas);
      queueMicrotask(() => { // 框放進頁面以後才有大小
        const W = el.clientWidth, H = el.clientHeight; if (!W || !H || st.canvas.parentNode !== el) return; if (W === w && H === hh) { el.style.setProperty("--ec-town", wide); el.style.setProperty("--ec-low", low0 + "px"); return; } w = W; hh = H;
        const seeH = Math.max(3.7, (N * GAP + 0.7) / (W / H), 3.25 * H / Math.max(40, H - 48)), D = seeH / 2 / Math.tan(cam.fov * Math.PI / 360); cam.aspect = W / H; cam.position.set(0, seeH / 2 + 1.9, D); cam.lookAt(0, seeH / 2 - 1.15, 0); cam.clearViewOffset(); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
        const at = (y, z) => (edge.set(0, y, z).project(cam).y + 1) / 2 * H, low = at(0, 0.95), need = Math.max(0, 48 - low), up = need + Math.max(0, H - at(2.7, 0) - need) * 0.35; // 底下留 48 點給關數的圓牌，不壓到房子；上面空的天空多就往中間抬
        cam.setViewOffset(W, H, 0, up, W, H); el.style.setProperty("--ec-low", (low0 = Math.round(low + up - 42)) + "px");
        wide = (N * GAP) / (seeH * W / H) * 100 + "%"; el.style.setProperty("--ec-town", wide); st.size(W, H); // 關數的圓牌照這個寬度排，會落在每棟的正下方
      });
    },
    set(k, down = false) { if (!mid && k === n && down === gone) return; mid = false; turn++; n = k; gone = down; houses.forEach((h, i) => { h.g.rotation.z = 0; h.g.scale.set(1, 1, 1); pose(h, i < k ? 1 : 0, i < k ? 1 : 0); }); lights(k); low(down ? 1 : 0); land.visible = !down; hide(); waves(0); st.kick(); },
    build(i) { const h = houses[i - 1]; if (!h) return null; turn++; mid = true; st.wake(); return run(0.9, (_, t) => { pose(h, 0.42 * easeOut(Math.min(1, t * 1.25)) + (t > 0.3 ? Math.sin(t * 60) * 0.012 : 0), 0); h.g.rotation.z = Math.sin(t * 44) * 0.012; }); },
    async finish(i) { const h = houses[i - 1]; if (!h) return; const my = ++turn, from = h.up; n = i; gone = false; burst(0.9, (_, r) => [xOf(i) + (r() - 0.5) * 1.5, 0.1, 0.7], { up: 1.8, side: 1.3, tone: ["#ffe2a0", "#d8c7a4"] }); h.g.rotation.z = 0;
      await run(0.42, (_, t) => { const u = easeOut(t); pose(h, Math.min(1, from + (1 - from) * u), 0); h.g.scale.set(1 - hop(t) * 0.05, 1 + hop(t) * 0.1, 1 - hop(t) * 0.05); }); await run(0.3, v => { pose(h, 1, v); lights(i, v); }); if (my === turn) mid = false; },
    drop(i) { const h = houses[i - 1]; if (!h) return null; const my = ++turn, from = h.up; return run(0.55, (_, t) => { pose(h, from * (1 - t * t), 0); h.g.rotation.z = 0.35 * t * t; }).then(() => { if (my === turn) h.g.rotation.z = 0; }); },
    async sink() { const my = ++turn; st.wake(); gone = true; burst(1.5, (_, r) => [(r() - 0.5) * 10, SEA, 1.3 + r()], { up: 2.6, side: 0.5, g: 5, size: 0.13, tone: ["#bfe6ee", "#ffffff"] }); await run(1.5, (_, t) => { low(t * t); waves(t * 9, 1 + hop(t) * 4); houses.forEach((h, i) => { if (h.up) h.lit.forEach(m => { m.emissiveIntensity = t < 0.55 ? (Math.sin(t * 90 + i * 2) > -0.2 ? 1.2 : 0.1) : 0; }); }); lights(n, t < 0.4 ? 1 : 0); }); if (my === turn) land.visible = false; }, // 已經換下壹輪：不要把新的街藏掉
    cheer() { turn++; st.wake(); return burst(1.4, (i, r) => { const k = 1 + (i % Math.max(1, n)); return [xOf(k) + (r() - 0.5) * 0.8, houses[k - 1].h * 0.85, 0.4]; }, { up: 3.2, side: 1.2, g: 4.4, size: 0.13, tone: ["#ffc93f", "#ffe08a"] }); },
  };
  me.warm = async () => { // 畫法先編好、圖先傳給顯示卡：蓋第壹棟才不會頓壹下。每張圖中間讓壹下路
    const maps = new Set(); scene.traverse(o => { const m = o.material; if (m) ["map", "emissiveMap", "normalMap", "roughnessMap", "bumpMap"].forEach(k => m[k] && maps.add(m[k])); });
    for (const x of maps) { st.ren.initTexture(x); await new Promise(ok => setTimeout(ok)); } if (st.ren.compileAsync) await st.ren.compileAsync(scene, cam);
  };
  me.set(0); return me;
}
// 畫面檔載入的時候叫：準備好才算載好
export async function townWarm() { try { await Promise.race([town().warm(), new Promise(ok => setTimeout(ok, 1500))]); } catch (e) { /* 沒先準備好也能畫，只是第壹下會頓 */ } }
