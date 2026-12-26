// ================================================================
//  拍賣收標的立體演出（three.js，12-24）：木槌敲下去，拍到的畫翻壹圈到你手上；賣掉的畫變成金幣飛進錢包。
//    hammerPlay(框, { kind: "won"／"sold", svg }, 飛去哪個元件, 敲到的那壹下叫誰, 到了叫誰, 還在這壹頁嗎)
//  什麼時候演在 rooms/gallery/auction_hit.js。材質從 gl_mats.js。只能用 import() 載入。
// ================================================================
import { BoxGeometry, CylinderGeometry, Group, InstancedMesh, LatheGeometry, Mesh, MeshStandardMaterial, Object3D, PlaneGeometry, RingGeometry, TorusGeometry, Vector2 } from "three";
import { canvasOf, dotTex, easeOut, freeAll, linear, loadImg, texOf } from "./gl_stage.js";
import { mat, matsReady, roomLight } from "./gl_mats.js";
import { glow, overlayScene, sparks } from "./gl_props.js";

const SEC = 2.6, HIT = 0.2, GO = 0.66; // 20% 敲下去，66% 以後飛走
const DOTS = 26, COINS = 16;
const put = (to, geo, m, x = 0, y = 0, z = 0) => { const o = new Mesh(geo, m); o.position.set(x, y, z); to.add(o); return o; }, c01 = v => Math.max(0, Math.min(1, v));

// 木槌：轉的中心在握把尾端，敲下去的時候槌頭落在木座上。大小以畫的半高當 1
export function gavel() {
  const g = new Group(), wood = mat("wood"), gold = mat("brass"), head = new Group();
  const side = [[0, -0.42], [0.2, -0.42], [0.24, -0.36], [0.24, -0.24], [0.19, -0.2], [0.19, 0.2], [0.24, 0.24], [0.24, 0.36], [0.2, 0.42], [0, 0.42]].map(([x, y]) => new Vector2(x, y));
  put(head, new LatheGeometry(side, 36), wood); [-0.22, 0.22].forEach(y => put(head, new CylinderGeometry(0.215, 0.215, 0.06, 36), gold, 0, y)); head.position.x = -1.25; g.add(head);
  const stick = [[0, 0], [0.05, 0], [0.075, 0.12], [0.05, 0.4], [0.045, 1], [0.06, 1.2], [0, 1.2]].map(([x, y]) => new Vector2(x, y)); put(g, new LatheGeometry(stick, 20), wood).rotation.z = Math.PI / 2; return g;
}
async function picture(svg) {
  const im = svg ? await loadImg(svg) : null, g = new Group(), gold = mat("brass"), wood = mat("wood"), tex = texOf(canvasOf(320, 320, c => { c.fillStyle = "#efe5cf"; c.fillRect(0, 0, 320, 320); if (im) { const k = Math.min(320 / im.width, 320 / im.height); c.drawImage(im, 160 - im.width * k / 2, 160 - im.height * k / 2, im.width * k, im.height * k); } }));
  put(g, new BoxGeometry(1.78, 1.78, 0.1), wood); put(g, new PlaneGeometry(1.64, 1.64), new MeshStandardMaterial({ map: tex, roughness: 0.8 }), 0, 0, 0.056);
  const edge = (r, t, z) => { const o = new TorusGeometry(r * Math.SQRT2, t, 10, 4).toNonIndexed(); o.rotateZ(Math.PI / 4); o.computeVertexNormals(); put(g, o, gold, 0, 0, z); }; // 只有四段的圈轉 45 度＝四角斜接的畫框，圓邊會反光
  edge(0.95, 0.15, 0.02); edge(0.83, 0.045, 0.08); return g;
}

export async function hammerPlay(host, it, homeEl, onHit, landed, alive = () => true) {
  const [art] = await Promise.all([picture(it.svg), matsReady()]); if (!host.isConnected || document.querySelector(".gl-over")) { freeAll(art); return false; }
  const W = host.clientWidth, H = host.clientHeight, R = Math.min(130, W * 0.23, H * 0.17), ox = W / 2, oy = H * 0.36, S = overlayScene(host, ox, oy, { ambient: 0.9, sun: 2.6 }); if (!S) { freeAll(art); return false; }
  const { scene, st } = S, won = it.kind === "won", floor = -R * 2.15; scene.environment = roomLight(); scene.environmentIntensity = 1.1;
  const pic = new Group(); pic.add(art); scene.add(pic);
  // 木座在畫的下面，木槌從右邊敲
  const table = new Group(), base = put(table, new CylinderGeometry(0.5, 0.58, 0.2, 48), mat("wood")), rim = put(table, new CylinderGeometry(0.52, 0.52, 0.05, 48), mat("brass"), 0, 0.09), ham = gavel(); ham.position.set(1.25, 0.56, 0); table.add(ham); table.position.set(0, floor, R * 0.4); table.rotation.x = 0.32; table.scale.setScalar(R * 0.92); scene.add(table);
  const light = glow(new PlaneGeometry(1, 1), dotTex(), "#ffcf6a"), ring = glow(new RingGeometry(0.86, 1, 56), null, "#ffe09a"), dots = sparks(DOTS); light.material.depthTest = true; ring.position.set(0, floor + R * 0.25, R * 0.4); ring.rotation.x = -1.15; scene.add(light, ring, dots.mesh);
  const cg = new CylinderGeometry(1, 1, 0.22, 26); cg.rotateX(Math.PI / 2); const coins = won ? null : new InstancedMesh(cg, mat("brass", { rough: 0.3, color: "#ffd65c" }), COINS), spot = new Object3D(); if (coins) { coins.frustumCulled = false; scene.add(coins); }
  const r = homeEl && homeEl.getBoundingClientRect(), to = r ? [r.left + r.width / 2 - ox, oy - r.top - r.height / 2] : [0, floor - R]; let hit = false;
  const pose = u => {
    const rise = easeOut(c01(u / 0.1)), up = c01((u - 0.04) / 0.09), down = c01((u - 0.13) / (HIT - 0.13)), after = c01((u - HIT) / 0.12), bye = c01((u - 0.5) / 0.12), f = c01((u - GO) / (1 - GO)), go = f * f;
    // 木槌：舉起來 → 敲下去 → 彈壹下 → 退場
    ham.rotation.z = -(0.75 * easeOut(up) * (1 - down * down * down) + 0.16 * Math.sin(after * Math.PI)); table.visible = bye < 1; table.scale.setScalar(R * 0.92 * Math.max(0.001, rise * (1 - bye * bye))); base.position.y = rim.position.y - 0.09 - 0.03 * Math.sin(after * Math.PI);
    if (u >= HIT && !hit) { hit = true; onHit(); }
    const q = c01((u - HIT) / 0.28), shake = Math.sin(after * Math.PI * 5) * (1 - after) * 0.07, show = c01((u - HIT) / 0.26);
    ring.scale.setScalar(R * (0.4 + 2 * easeOut(q))); ring.material.opacity = q > 0 ? 0.8 * (1 - q) : 0;
    for (let j = 0; j < DOTS; j++) { const w = Math.PI * (0.06 + 0.88 * j / (DOTS - 1)), d = R * (0.5 + 1.7 * easeOut(q) * (0.6 + 0.4 * ((j * 7) % 5) / 4)); dots.put(j, Math.cos(w) * d, floor + R * 0.3 + Math.sin(w) * d - R * 0.7 * q * q, R * 0.5, q > 0 ? R * 0.15 * Math.sin(q * Math.PI) : 0, j % 2 ? "#fff1b8" : "#ffc247"); } dots.done();
    // 畫：先掛著，敲下去晃壹下、轉壹圈到眼前
    const turn = easeOut(show), swell = 1 + 0.14 * Math.sin(show * Math.PI) + 0.06 * show, melt = won ? 0 : c01((u - 0.52) / 0.13);
    pic.position.set(won ? to[0] * go : 0, won ? to[1] * go + R * 0.8 * Math.sin(f * Math.PI) : 0, 0); pic.scale.setScalar(Math.max(0.001, R * (0.6 + 0.4 * rise) * rise * swell * (won ? 1 - 0.88 * go : 1 - melt * melt)));
    pic.rotation.set(0.06, turn * Math.PI * 2 + 0.3 * Math.sin(c01((u - 0.46) / 0.2) * Math.PI * 2) * (1 - f) + (won ? go * Math.PI * 2 : melt * 3), shake); pic.visible = melt < 1 && !(won && f >= 1);
    light.position.set(pic.position.x, pic.position.y, -R); light.scale.setScalar(R * 4.6); light.material.opacity = 0.45 * show * (1 - f) * (1 - melt * 0.4);
    if (coins) { for (let i = 0; i < COINS; i++) { const a = i / COINS * Math.PI * 2 + 0.4, b = easeOut(c01((u - 0.55) / 0.14)), k = c01((u - 0.68 - i * 0.008) / 0.19), kk = k * k, d = R * (0.45 + 0.55 * ((i * 5) % 4) / 3) * b * 1.25; spot.position.set((Math.cos(a) * d) * (1 - kk) + to[0] * kk, (Math.sin(a) * d) * (1 - kk) + to[1] * kk + R * 0.5 * Math.sin(k * Math.PI), R * 0.2); spot.rotation.set(u * 19 + i, u * 13 + i * 2, 0); spot.scale.setScalar(b > 0 && k < 1 ? R * 0.17 * b * (1 - 0.45 * kk) : 0.0001); spot.updateMatrix(); coins.setMatrixAt(i, spot.matrix); } coins.instanceMatrix.needsUpdate = true; }
  };
  pose(0); S.show(host); const view = st.view; let whole = true;
  await st.run(SEC, (e, t) => { if (S.gone() || st.view !== view || !alive()) { whole = false; S.end(); return; } pose(t); }, linear); S.end(); if (whole) landed(homeEl); return hit;
}
