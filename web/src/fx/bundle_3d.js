// ================================================================
//  布包（three.js，12-24）：掉到畫面中間 → 繩結鬆開、布往四邊攤開 → 東西跳出來轉壹圈、做牠自己的動作 → 停住讓人拖著轉 → 收走。
//    bundleStage(框, 東西的 id, { x, y, R })  座標、大小是像素。沒有那樣東西、開不了畫布回 null
//      .drop() 掉下來　.open() 拆開演完　.skip() 直接到演完的樣子　.turn(左右幾像素) 拖著轉　.leave() 收走　.end() 收掉畫布
//    bundleReady(id)  材料和這樣東西要用的圖先讀好
//  字、按鈕、什麼時候叫，在 core/ui_bundle.js。東西的造型和動作：地下的道具在 things_3d.js，展台、框、帽子的料在 things_chest.js。沒有在動就不畫；只能用 import() 載入。
// ================================================================
import { AdditiveBlending, BufferAttribute, BufferGeometry, CatmullRomCurve3, DoubleSide, Group, Mesh, PlaneGeometry, ShadowMaterial, SphereGeometry, TorusGeometry, TubeGeometry, Vector3 } from "three";
import { canvasOf, easeOut, freeAll, hop, linear, seeded, texOf } from "./gl_stage.js";
import { mat, matsReady, roomLight } from "./gl_mats.js";
import { glow, overlayScene, puffTex, sparks } from "./gl_props.js";
import { c01, makeThing, span } from "./things_3d.js";
import { makePrize, prizeReady } from "./things_chest.js";

export const bundleReady = id => Promise.all([matsReady(), prizeReady(id)]);
const DROP = 0.62, OPEN = 1.5, OUT = 0.34; // 秒：掉下來、拆開到東西停住（後面接東西自己的動作）、收走
const NA = 144, NR = 34, HALF = 1.1, LOW = -0.72, PLEAT = 17, YAW = 0.42; // 布：繞壹圈幾格、從中間到邊幾格、攤開的半邊、底、幾道摺；轉多少（不要剛好壹個角對著人）
const smooth = t => t * t * (3 - 2 * t);

// ---------- 布 ----------
// 綁好的樣子：離布的中間多遠（邊是 1、角是 1.41）→ 離軸多遠、多高。1 的地方綁著，再出去是四個角
const TIED = [[0, 0, -0.72], [0.28, 0.52, -0.71], [0.46, 0.83, -0.48], [0.62, 0.9, -0.1], [0.76, 0.73, 0.28], [0.88, 0.4, 0.55], [1, 0.14, 0.72], [1.1, 0.3, 0.93], [1.25, 0.66, 1.12], [1.42, 1.02, 0.98]];
const curve = (k, x) => { let i = 0; while (i < TIED.length - 2 && x > TIED[i + 1][0]) i++; const a = TIED[i], b = TIED[i + 1], w = b[0] - a[0], t = c01((x - a[0]) / w), s = j => { const p = TIED[Math.max(0, j - 1)], q = TIED[Math.min(TIED.length - 1, j + 1)]; return (q[k] - p[k]) / (q[0] - p[0]); }, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * w * s(i) + (3 * t2 - 2 * t3) * b[k] + (t3 - t2) * w * s(i + 1); };
// 洗舊的藍布，米色線繡的小十字，邊上兩道線。中間（包起來的時候在底下）比較髒，邊邊磨得比較白，跟地下的舊木頭放在一起才像同壹個地方的東西
const clothTex = () => texOf(canvasOf(768, 768, (c, n) => {
  c.fillStyle = "#587089"; c.fillRect(0, 0, n, n); const r0 = seeded(1224), blot = (x, y, r, color, a) => { const q = c.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, color); q.addColorStop(1, color + "00"); c.globalAlpha = a; c.fillStyle = q; c.fillRect(x - r, y - r, r * 2, r * 2); };
  blot(n / 2, n / 2, n * 0.42, "#2e2a26", 0.38); for (let i = 0; i < 46; i++) blot(r0() * n, r0() * n, 30 + r0() * 90, r0() < 0.55 ? "#7d8580" : "#5a4632", 0.1 + r0() * 0.2); [[0.2, 0.32], [0.74, 0.22], [0.62, 0.8]].forEach(([x, y]) => blot(x * n, y * n, 62, "#6b4c2c", 0.42)); // 茶漬
  c.globalAlpha = 1; c.strokeStyle = "#d3c4a0"; c.lineCap = "round"; const gap = 48;
  c.lineWidth = 3.4; c.globalAlpha = 0.72; for (let y = 72; y <= n - 72; y += gap) for (let x = 72; x <= n - 72; x += gap) { const big = ((x + y - 144) / gap) % 2 === 0, r = big ? 11 : 5; c.beginPath(); c.moveTo(x - r, y); c.lineTo(x + r, y); c.moveTo(x, y - r); c.lineTo(x, y + r); c.stroke(); }
  c.globalAlpha = 1; c.strokeStyle = "#94703a"; c.lineWidth = 12; c.strokeRect(22, 22, n - 44, n - 44); c.strokeStyle = "#cbbb95"; c.lineWidth = 3; c.setLineDash([12, 9]); c.strokeRect(40, 40, n - 80, n - 80);
}));
function cloth() {
  const N = NA * NR + 1, tied = new Float32Array(N * 2), flat = new Float32Array(N * 2), ang = new Float32Array(N), far = new Float32Array(N), uv = new Float32Array(N * 2), pos = new Float32Array(N * 3), idx = [];
  const put = (n, a, rho) => {
    const u = Math.cos(a) * rho, v = Math.sin(a) * rho, w = c01((rho - 0.4) / 0.5), wave = Math.cos(a * PLEAT + 0.7 * Math.sin(a * 3)), amp = rho < 1 ? 0.2 * w * w : 0.2;
    ang[n] = a; far[n] = rho; uv[n * 2] = (u + 1) / 2; uv[n * 2 + 1] = (v + 1) / 2; tied[n * 2] = curve(1, rho) * (1 + amp * wave + 0.03 * w * Math.cos(a * 5 + 1)); tied[n * 2 + 1] = curve(2, rho) + (rho > 1 ? 0.05 * wave * c01((rho - 1) / 0.2) : 0);
    flat[n * 2] = rho * HALF; flat[n * 2 + 1] = LOW + 0.035 * rho * (Math.sin(u * 5 + 1) + Math.cos(v * 4.3)) + 0.05 * Math.max(0, rho - 0.8) * (1 + Math.sin(a * 6));
  };
  put(0, 0, 0); for (let i = 0; i < NA; i++) { const a = i / NA * Math.PI * 2, edge = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))); for (let j = 1; j <= NR; j++) put(1 + i * NR + j - 1, a, edge * j / NR); }
  const at = (i, j) => (j ? 1 + (i % NA) * NR + j - 1 : 0); for (let i = 0; i < NA; i++) for (let j = 0; j < NR; j++) { if (j) idx.push(at(i, j), at(i, j + 1), at(i + 1, j)); idx.push(at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)); }
  const geo = new BufferGeometry(); geo.setAttribute("position", new BufferAttribute(pos, 3)); geo.setAttribute("uv", new BufferAttribute(uv, 2)); geo.setIndex(idx);
  const m = mat("linen", { map: clothTex(), repeat: [9, 9], side: DoubleSide }); m.bumpScale = 0.5; let was = -1;
  return { mesh: new Mesh(geo, m), fold(t) { // 0 綁著、1 攤平：外面先走，四個角前後差壹點
    if (t === was) return; was = t;
    for (let n = 0; n < N; n++) { const late = 0.3 * (1 - Math.min(1, far[n])) + 0.07 * (1 + Math.sin(ang[n] + 0.8)), k = smooth(c01((t * 1.45 - late) / 0.98)), r = tied[n * 2] + (flat[n * 2] - tied[n * 2]) * k, y = tied[n * 2 + 1] + (flat[n * 2 + 1] - tied[n * 2 + 1]) * k * k + 0.16 * hop(k) * far[n]; pos[n * 3] = Math.cos(ang[n]) * r; pos[n * 3 + 1] = y; pos[n * 3 + 2] = -Math.sin(ang[n]) * r; }
    geo.attributes.position.needsUpdate = true; geo.computeVertexNormals();
  } };
}

// ---------- 繩子：繞兩圈，打壹個蝴蝶結 ----------
const twist = () => { const t = texOf(canvasOf(32, 32, c => { c.fillStyle = "#fff"; c.fillRect(0, 0, 32, 32); c.strokeStyle = "#8a7a5c"; c.lineWidth = 8; [-32, 0, 32].forEach(x => { c.beginPath(); c.moveTo(x - 8, 40); c.lineTo(x + 40, -8); c.stroke(); }); }), true); return t; };
const coil = (geo, r, y) => { const p = geo.attributes.position, T = 0.044; for (let j = 0, n = 0; j <= 10; j++) for (let i = 0; i <= 48; i++, n++) { const u = i / 48 * Math.PI * 2, v = j / 10 * Math.PI * 2, w = r * (1 + 0.1 * y * Math.sin(u * 2 + 1)) + T * Math.cos(v); p.setXYZ(n, w * Math.cos(u), w * Math.sin(u), T * Math.sin(v)); } p.needsUpdate = true; }; // 圈變大，繩子還是壹樣粗；y：歪多少
function rope() {
  const g = new Group(), m = n => { const t = twist(); t.repeat.set(n, 2); return mat("linen", { color: "#b8935c", map: t, repeat: [n, 2] }); }, put = (to, geo) => { const o = new Mesh(geo, m(geo.type === "TorusGeometry" ? 34 : 14)); to.add(o); return o; }, ring = new Group(), bow = new Group(), tube = (pts, r = 0.042) => new TubeGeometry(new CatmullRomCurve3(pts.map(p => new Vector3(...p))), 28, r, 8);
  [-0.035, 0.045].forEach((y, i) => { const o = put(ring, new TorusGeometry(0.185, 0.044, 10, 48)); o.rotation.x = Math.PI / 2 + (i ? 0.1 : -0.06); o.position.y = y; });
  const loops = [-1, 1].map(d => { const o = new Group(); put(o, tube([[0, 0, 0], [d * 0.2, 0.15, 0.06], [d * 0.44, 0.13, 0.1], [d * 0.46, -0.03, 0.12], [d * 0.24, -0.06, 0.08], [0, 0, 0.02]])); bow.add(o); return o; });
  // 兩條尾巴：綁著 → 鬆開，軟軟垂在布上 → 彎彎躺在攤開的布上。每次照三種樣子中間的彎法重擺，不能整條硬硬地轉（12-24：會像壹根棍子）
  const TAIL = [[[0, 0, 0], [0.12, -0.12, 0.12], [0.2, -0.34, 0.28], [0.32, -0.52, 0.4]], [[0, 0, 0], [0.16, -0.05, 0.12], [0.27, -0.27, 0.3], [0.24, -0.56, 0.42]], [[0, 0, 0], [0.13, 0, 0.13], [0.34, 0.01, 0.1], [0.4, 0.01, 0.3]]];
  const tails = [-1, 1].map(d => { const o = new Group(), line = put(o, tube(TAIL[0])), end = put(o, new SphereGeometry(0.066, 12, 10)); g.add(o); return { o, lay(droop, flat, z, y) { const pts = TAIL[0].map((p, i) => p.map((v, k) => { const q = v + (TAIL[1][i][k] - v) * droop; return (q + (TAIL[2][i][k] * (d > 0 && k === 2 ? 0.7 : 1) - q) * flat) * (k ? 1 : d); })), now = tube(pts), to = line.geometry.attributes; to.position.copy(now.attributes.position); to.normal.copy(now.attributes.normal); to.position.needsUpdate = to.normal.needsUpdate = true; end.position.set(...pts[3]); o.position.set(0, y, z); } }; });
  const knot = put(bow, new SphereGeometry(0.1, 16, 12)); knot.scale.set(1.15, 0.9, 0.9); bow.position.z = 0.2; g.add(ring, bow); g.position.y = 0.72;
  return { g, loosen(t) { // 0 綁著、1 整條掉在布上
    const a = smooth(span(t, 0, 0.32)), b = span(t, 0.5, 0.84), /* 等布口張得夠開才掉，不然會穿過布 */ s = Math.max(0.001, 1 - a); loops.forEach((o, i) => { o.scale.setScalar(s); o.rotation.z = (i ? -1 : 1) * a * 0.5; }); knot.scale.setScalar(Math.max(0.001, 1 - 0.55 * a));
    const w = 0.185 + 0.4 * easeOut(b); ring.children.forEach((o, i) => { coil(o.geometry, w + 0.05 * b * i, b); o.position.y = (i ? 0.045 : -0.035) * (1 - 0.4 * b); }); bow.position.z = w + 0.015; bow.rotation.x = -0.86 * smooth(span(t, 0.3, 0.6)); bow.position.y = -0.03 * b; tails.forEach(o => o.lay(a, smooth(span(t, 0.56, 0.86)), w + 0.015, -0.03 * b)); g.position.y = 0.72 - 1.38 * b ** 1.5; g.rotation.y = -YAW + 0.12 * b;
  } };
}

// ---------- 舞台 ----------
export function bundleStage(host, id, { x, y, R }) {
  const thing = makeThing(id) || makePrize(id); if (!thing) return null;
  const S = overlayScene(host, x, y, { ambient: 1.05, sun: 2.4 }); if (!S) { freeAll(thing.g); if (thing.side) freeAll(thing.side); return null; }
  const { scene, st } = S; scene.environment = roomLight(); scene.environmentIntensity = 0.7;
  const lamp = scene.children.find(o => o.isDirectionalLight); lamp.position.set(-260, 430, 560); lamp.castShadow = true; lamp.shadow.mapSize.set(1024, 1024); Object.assign(lamp.shadow.camera, { left: -R * 3, right: R * 3, top: R * 3, bottom: -R * 3, near: 60, far: 1700 }); lamp.shadow.normalBias = R * 0.015; lamp.shadow.radius = 3;
  // 布包放在稍微往前斜的地上，看得到布的上面；東西在它上面，不跟著斜
  const tilt = new Group(), pack = new Group(), C = cloth(), L = rope(), K = R * 0.98, down = R * 0.42; C.mesh.castShadow = C.mesh.receiveShadow = true; L.g.traverse(o => { o.castShadow = o.receiveShadow = true; }); pack.add(C.mesh, L.g); pack.rotation.y = YAW; pack.scale.setScalar(K); tilt.rotation.x = 0.44; tilt.add(pack); scene.add(tilt);
  const floor = new Mesh(new PlaneGeometry(R * 7, R * 7), new ShadowMaterial({ opacity: 0.26 })); floor.rotation.x = -Math.PI / 2; floor.position.y = LOW * K - 1; floor.receiveShadow = true; tilt.add(floor);
  const item = new Group(), spin = new Group(), size = R * 1.22 / thing.r; spin.add(thing.g); item.add(spin); item.rotation.x = thing.tilt || 0; if (thing.side) item.add(thing.side); scene.add(item);
  const halo = glow(new PlaneGeometry(1, 1), puffTex(), "#ffb84a"), inner = glow(new PlaneGeometry(1, 1), puffTex(), "#ffd88a"), dots = sparks(26); halo.position.z = -R * 1.6; halo.material.depthTest = true; scene.add(halo, inner, dots.mesh);
  let at = "wait", rot = 0, want = 0, skipped = false; const full = OPEN + thing.sec;

  function packAt(t) { // 掉下來，壓壹下
    const f = c01(t / 0.46), hit = span(t, 0.46, 1), s = Math.exp(-4 * hit) * Math.cos(hit * 11) * (t > 0.46 ? 1 : 0), top = y + R * 1.6; tilt.position.y = -down + (1 - f * f) * top; pack.scale.set(K * (1 + 0.13 * s), K * (1 - 0.17 * s), K * (1 + 0.13 * s)); pack.rotation.z = 0.25 * (1 - f);
  }
  const aside = s => (thing.shift || 0) * (smooth(span(s, OPEN - 0.35, OPEN + 0.1)) - smooth(span(s, full - 0.35, full)));
  function openAt(s) { // s 秒
    const un = span(s, 0, 0.98), fold = span(s, 0.3, 1.02), up = span(s, 0.66, 1.12), whirl = span(s, 0.66, OPEN), shake = s < 0.3 ? Math.sin(s * 60) * 0.03 * (1 - s / 0.3) : 0, back = 1 + 1.9 * (up - 1) ** 3 + 0.9 * (up - 1) ** 2; // 衝過頭壹點再回來
    L.loosen(un); C.fold(fold); const low = smooth(span(s, 0.5, 1.1)); pack.rotation.z = shake; tilt.position.y = -down - R * 0.38 * low; pack.scale.setScalar(K * (1 - 0.12 * low)); floor.position.y = LOW * K * (1 - 0.12 * low) - 1;
    item.scale.setScalar(Math.max(0.001, size * (up > 0 ? 0.18 + 0.82 * back : 0))); item.position.set(aside(s) * R, -R * 0.62 + R * 1.1 * back, R * 0.55 * smooth(up)); spin.rotation.set(0, (1 - easeOut(whirl)) * -Math.PI * 2, 0);
    const b = span(s, 0.45, 1.25); inner.position.set(0, -R * 0.6, R * 0.1); inner.scale.setScalar(R * (1 + 2.6 * easeOut(b))); inner.material.opacity = 0.6 * hop(b); halo.position.y = item.position.y; halo.scale.setScalar(R * 6); halo.material.opacity = 0.5 * span(s, 0.7, 1.2);
    for (let i = 0; i < dots.n; i++) { const q = span(s, 0.62 + (i % 5) * 0.03, 1.5 + (i % 3) * 0.12), a = i / dots.n * Math.PI * 2 + (i % 2) * 0.13, d = R * (0.4 + (1.25 + 0.5 * ((i * 7) % 5) / 5) * easeOut(q)); dots.put(i, Math.cos(a) * d, -R * 0.2 + Math.sin(a) * d * 0.95, R * 0.4, R * 0.13 * hop(q), i % 3 ? "#ffd06a" : "#fff3c8"); } dots.done();
    if (s >= OPEN) thing.act(c01((s - OPEN) / thing.sec)); else thing.act(0);
  }
  const alive = () => !S.gone(), run = (sec, fn) => st.run(sec, (e, t) => { if (alive()) fn(t); }, linear);
  const rest = () => { at = "shown"; openAt(full); thing.still(); st.live((c, k) => { if (at !== "shown" || !alive()) return; rot += (want - rot) * 0.22; spin.rotation.y = rot + 0.34 * Math.sin(c * 0.9) * k; item.position.y = R * 0.48 + R * 0.03 * Math.sin(c * 1.7) * k; }); st.wake(); };
  openAt(0); C.fold(0); packAt(0); S.show(host);
  return {
    st, alive, sound: thing.sound, file: thing.file, actAt: OPEN, // 東西停住、開始自己動的時候（秒）
    drop: () => run(DROP, t => { if (at === "wait") packAt(t); }).then(() => { // 等人按：偶爾動壹下，好像裡面有東西
      if (at !== "wait" || !alive()) return; packAt(1); st.live((c, k) => { if (at !== "wait") return; const q = (c % 1.9) / 0.5, j = q < 1 ? hop(q) * k : 0; pack.rotation.z = 0.05 * Math.sin(q * 12) * j; pack.scale.set(K * (1 - 0.02 * j), K * (1 + 0.05 * j), K * (1 - 0.02 * j)); }); st.wake(); }),
    async open() { if (at !== "wait") return; at = "open"; st.live(null); packAt(1); await Promise.race([run(full, t => { if (at === "open" && !skipped) openAt(t * full); }), new Promise(ok => { this.skip = () => { skipped = true; ok(); }; })]); if (alive()) rest(); },
    skip() {},
    hold(s) { at = "hold"; st.live(null); packAt(1); openAt(s); st.kick(); }, // 檢查用：停在拆開後第幾秒
    solo() { at = "hold"; st.live(null); openAt(full); thing.still(); tilt.visible = halo.visible = inner.visible = dots.mesh.visible = false; if (thing.side) thing.side.visible = false; thing.g.traverse(o => { if (o.material && o.material.blending === AdditiveBlending) o.visible = false; }); st.kick(); }, // 拍小圖用（tools/dev/shot/things_shot.cjs）：只剩東西
    turn(dx) { if (at !== "shown") return; want += dx / (R * 0.9); st.wake(); },
    async leave(to) { // to：飛去哪（像素，跟框同壹個座標）；沒有就往下收
      if (at === "gone") return; at = "gone"; st.live(null); const x0 = item.position.x, y0 = item.position.y, tx = to ? to.x - x : 0, ty = to ? y - to.y : -R * 2.4, low = tilt.position.y;
      await run(OUT, t => { const k = t * t; item.position.x = x0 + (tx - x0) * k; item.position.y = y0 + (ty - y0) * k + R * 0.5 * hop(t); item.scale.setScalar(size * (1 - 0.9 * k)); spin.rotation.y = rot + t * 5; halo.material.opacity = 0.5 * (1 - t); tilt.position.y = low - R * k; tilt.scale.setScalar(Math.max(0.001, 1 - k)); });
    },
    end() { st.live(null); at = "gone"; lamp.castShadow = false; S.end(); },
  };
}
