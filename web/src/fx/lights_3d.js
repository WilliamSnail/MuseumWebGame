// ================================================================
//  展廳主題成立的燈（three.js，12-24）：整面牆暗下來，銅燈從左到右壹盞壹盞亮、照在作品上，最後大旗亮起來，牆恢復原樣。
//    lightsPlay(找東西的函式, { lamp 亮壹盞叫壹次, flag 大旗亮的時候叫 })
//    找東西的函式 → { wall 牆, peds [展台], flag 大旗, fade [演的時候先淡掉的（展期那條）], keep [有字的，燈和銅軌不能壓到] } 或 null
//  暗、光柱、灰塵是同壹張面壹次算完（幾盞都只畫壹次）；燈是立體的，材質從 gl_mats.js。
//  什麼時候演在 rooms/hall/hall_lights.js。只能用 import() 載入。
// ================================================================
import { CircleGeometry, CustomBlending, CylinderGeometry, DoubleSide, Group, LatheGeometry, Mesh, MeshBasicMaterial, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial, Vector2, Vector4 } from "three";
import { dotTex, easeOut, freeAll, linear } from "./gl_stage.js";
import { mat, matsReady, roomLight } from "./gl_mats.js";
import { glow, overlayScene, sparks } from "./gl_props.js";

const DIM = 0.4, HOLD = 0.75, BACK = 0.5, DOTS = 30; // 秒：暗下來、大旗亮著、恢復
export const lampStep = n => Math.min(0.18, 1.2 / Math.max(1, n)); // 兩盞隔多久：展台多也不會拖太久
export const lightsSec = n => DIM + n * lampStep(n) + HOLD + BACK;
const c01 = v => Math.max(0, Math.min(1, v)), smooth = v => { const t = c01(v); return t * t * (3 - 2 * t); };

const VERT = "varying vec2 p; uniform vec2 size; void main() { p = vec2(uv.x, 1.0 - uv.y) * size; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
// L：x 燈的位置、y 燈口、z 地板、w 地上光圈的半寬；on：亮多少；F：大旗的中心和半寬半高
const frag = n => `varying vec2 p; uniform vec4 L[${n}]; uniform float on[${n}]; uniform vec4 F; uniform float flag, dark, time;
float rnd(vec2 q) { return fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  float lit = 0.0, air = 0.0;
  for (int i = 0; i < ${n}; i++) {
    float h = L[i].z - L[i].y, t = (p.y - L[i].y) / h, x = abs(p.x - L[i].x), w = L[i].w * mix(0.2, 1.0, clamp(t, 0.0, 1.0));
    float cone = (1.0 - smoothstep(w * 0.45, w, x)) * smoothstep(-0.02, 0.05, t) * (1.0 - smoothstep(0.9, 1.06, t));
    vec2 e = vec2(x / L[i].w, (p.y - L[i].z) / (L[i].w * 0.3)); float pool = 1.0 - smoothstep(0.3, 1.0, length(e));
    lit = max(lit, max(cone * 0.95, pool) * min(on[i], 1.0)); air += (cone * mix(0.34, 0.06, clamp(t, 0.0, 1.0)) + pool * 0.1) * on[i];
  }
  vec2 f = max(abs(p - F.xy) - F.zw, 0.0); float near = 1.0 - smoothstep(0.0, 46.0, length(f)); lit = max(lit, near * flag); air += near * 0.1 * flag;
  vec2 g = p / 9.0 + vec2(sin(time * 0.7) * 0.5, -time * 1.3), c = floor(g); float dust = step(0.955, rnd(c)) * (1.0 - smoothstep(0.05, 0.17, length(fract(g) - 0.5)));
  air += dust * air * 1.6; float a = dark * (1.0 - lit) * mix(1.0, 1.12, near * (1.0 - flag));
  gl_FragColor = vec4(vec3(1.0, 0.84, 0.55) * air + vec3(0.05, 0.025, 0.015) * a, min(a, 0.94));
}`;

const RODS = [2.5, 2.2, 1.9, 1.65, 1.5], TOP = 1.45, TILT = -0.42; // 吊桿多長：短短的掛在壹排壹根的銅軌上，會壓到字就換短的。TOP：罩子的頂離罩口多高
// 銅燈：罩子朝下，微微往外翻，看得到裡面的燈泡。大小以罩口的半徑當 1
function lamp(long) { // long：吊桿多長，0 是沒有
  const g = new Group(), hood = [[0.2, 1.5], [0.34, 1.42], [0.4, 1.1], [0.62, 0.7], [0.94, 0.1], [1, 0], [0.93, 0.02], [0.56, 0.66], [0.3, 1.1]].map(([x, y]) => new Vector2(x, y)), brass = mat("brass"); brass.side = DoubleSide;
  g.add(new Mesh(new LatheGeometry(hood, 36), brass)); if (long > 1.5) { const rod = new Mesh(new CylinderGeometry(0.07, 0.07, long - 1.4, 10), brass); rod.position.y = (long + 1.4) / 2; g.add(rod); }
  const bulb = new Mesh(new CircleGeometry(0.72, 28), new MeshBasicMaterial({ color: "#5a3a1c", toneMapped: false })); bulb.rotation.x = Math.PI / 2; bulb.position.y = 0.22; bulb.material.side = DoubleSide; g.add(bulb);
  g.rotation.x = TILT; return { g, bulb };
}

export async function lightsPlay(find, { lamp: click = () => {}, flag: ring = () => {} } = {}) {
  await matsReady(); const o = find(); if (!o) return false; const { wall, peds, flag: flagEl, fade = [], keep = [] } = o; if (!peds.length || document.querySelector(".gl-over")) return false;
  const S = overlayScene(wall, wall.clientLeft, wall.clientTop, { ambient: 0.5, sun: 2.2 }); if (!S) return false;
  const { scene, st } = S, W = wall.clientWidth, H = wall.clientHeight, b = wall.getBoundingClientRect(), n = peds.length; scene.environment = roomLight(); scene.environmentIntensity = 0.9;
  const at = el => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2 - b.left, y: r.top + r.height / 2 - b.top, w: r.width, h: r.height, top: r.top - b.top, bottom: r.bottom - b.top }; };
  const spots = peds.map(p => { const box = at(p), foot = p.querySelector(".xh-b"), f = foot ? at(foot) : box, r = Math.min(26, Math.max(9, box.w * 0.13)); return { x: box.x, r, y: Math.max(r * 1.2, box.top + r * 0.4), floor: f.top + f.h * 0.42, half: Math.min(box.w * 0.62, f.w * 0.78) }; });
  // 每排：燈頂到字就往下移壹點；銅軌挑壹個不壓到字的高度
  const words = keep.map(at).filter(k => k.w), rows = new Map(); spots.forEach(s => { const k = Math.round(s.y); rows.set(k, [...(rows.get(k) || []), s]); });
  const lines = [...rows.values()].map(l => {
    const r = l[0].r, y0 = l[0].y, low = Math.max(0, ...l.flatMap(s => words.filter(k => Math.abs(k.x - s.x) < k.w / 2 + r && k.top < y0 && k.bottom + 3 > y0 - r * TOP).map(k => k.bottom + 3 + r * TOP - y0))), bare = low > r * 0.8; l.forEach(s => { s.y += bare ? Math.max(0, low - r * TOP) : low; s.bare = bare; }); // bare：上面的字和作品中間放不下燈（手機），只留光，不然會蓋住帽子
    const a = l[0].x - r * 2.2, b = l[l.length - 1].x + r * 2.2, up = long => l[0].y - Math.cos(TILT) * long * r, long = RODS.find(v => words.every(k => k.x + k.w / 2 < a || k.x - k.w / 2 > b || up(v) < k.top - 3 || up(v) > k.bottom + 3)) || 0; l.forEach(s => { s.long = long; }); return { l, r, a, b, long: bare ? 0 : long, y: up(long) };
  }).filter(o => o.long);
  const fl = flagEl ? at(flagEl) : { x: W / 2, y: 40, w: W * 0.5, h: 50 };
  const sheet = new ShaderMaterial({ vertexShader: VERT, fragmentShader: frag(n), transparent: true, depthTest: false, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
    uniforms: { size: { value: new Vector2(W, H) }, L: { value: spots.map(s => new Vector4(s.x, s.y, s.floor, s.half)) }, on: { value: spots.map(() => 0) }, F: { value: new Vector4(fl.x, fl.y, fl.w / 2, fl.h / 2) }, flag: { value: 0 }, dark: { value: 0 }, time: { value: 0 } } });
  const veil = new Mesh(new PlaneGeometry(W, H), sheet); veil.position.set(W / 2, -H / 2, 0); veil.renderOrder = -1; scene.add(veil); const u = sheet.uniforms;
  const dot = dotTex(), lamps = spots.map(s => { const l = lamp(s.long), halo = glow(new PlaneGeometry(1, 1), dot, "#ffdf9a"); l.g.scale.setScalar(s.r); halo.position.set(s.x, -s.y - s.r * 0.1, 0); /* 貼著牆：往前放會被透視推歪，越靠邊越歪 */ scene.add(l.g, halo); l.g.visible = halo.visible = !s.bare; return { ...l, halo }; });
  const rails = lines.map(({ l, r, a, b, y, long }) => { const m = new Mesh(new CylinderGeometry(r * 0.13, r * 0.13, b - a, 12), mat("brass")); m.rotation.z = Math.PI / 2; m.position.x = (a + b) / 2; scene.add(m); return { m, y: -y, z: Math.sin(TILT) * long * r, s: l[0] }; });
  const dots = sparks(DOTS); scene.add(dots.mesh);
  const sec = lightsSec(n), step = lampStep(n), big = DIM + n * step; let lit = 0, rang = false;
  const pose = t => { // t 是第幾秒
    const out = smooth((t - big - HOLD) / BACK), come = easeOut(c01(t / DIM)); u.dark.value = 0.8 * smooth(t / DIM) * (1 - out); fade.forEach(x => { x.style.opacity = String(1 - smooth(t / DIM * 1.6) * (1 - out)); }); u.time.value = t;
    const above = s => (1 - come + out * out) * (s.y + s.r * 5); rails.forEach(o => o.m.position.set(o.m.position.x, o.y + above(o.s), o.z));
    lamps.forEach((l, i) => {
      const s = spots[i], a = t - DIM - i * step, on = a <= 0 ? 0 : (c01(a / 0.06) + 0.55 * Math.exp(-a * 7) * c01(a / 0.03)) * (1 - out); if (a > 0 && lit <= i) { lit = i + 1; click(); }
      u.on.value[i] = on; l.g.position.set(s.x, -s.y + above(s), 0); l.g.rotation.z = a > 0 ? 0.1 * Math.sin(a * 13) * Math.exp(-a * 4) : 0;
      l.bulb.material.color.set("#5a3a1c").lerp(HOT, Math.min(1, on)); l.halo.scale.setScalar(s.r * (2.2 + 1.3 * on)); l.halo.material.opacity = Math.min(0.6, on * 0.32);
    });
    const f = t - big; if (f > 0 && !rang) { rang = true; ring(); }
    u.flag.value = c01(f / 0.12); const q = c01(f / 0.95);
    for (let i = 0; i < DOTS; i++) { const side = i % 2 ? 1 : -1, k = ((i * 7) % 15) / 14, x = fl.x + side * fl.w * (0.5 * k + 0.06) + side * 46 * easeOut(q) * k, y = fl.y - fl.h * 0.5 - 34 * easeOut(q) * (0.4 + ((i * 5) % 7) / 7) + 90 * q * q; dots.put(i, x, -y, 20, f > 0 ? 5 + (i % 4) * 2 : 0, i % 3 ? "#ffd36b" : "#fff3d0", (1 - q) * c01(f / 0.05)); }
    dots.done();
  };
  pose(0); S.show(wall); const view = st.view;
  await st.run(sec, (e, t) => { if (S.gone() || st.view !== view || !wall.isConnected) { S.end(); return; } pose(t * sec); }, linear); S.end(); fade.forEach(x => { x.style.opacity = ""; }); return rang;
}
const HOT = new MeshBasicMaterial({ color: "#fff4d2" }).color;
