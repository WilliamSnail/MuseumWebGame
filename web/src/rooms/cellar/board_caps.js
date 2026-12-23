// ================================================================
//  地下場上的立體鴨舌帽（翊文 12-24）：身體的圖不畫帽子，帽子是頭上另外壹個模型，自己會動。
//  九頂共用壹個形狀（帽身、帽簷、扣子），正面的圖樣從 core/art_caps.js 拿，不另外存圖。
//    capName(it)          這隻戴的是不是鴨舌帽：回傳名字，不是就回空字串（照舊畫在紙板上）
//    capTex(name)         那頂的貼圖（戴到的才畫）
//    makeCap(o)           o：{ tex, line 外框的顏色, spot 帽子在紙板的哪裡, k 紙板多大, pic 紙板 }；回傳壹個 Group
//        .userData.cap    { hat 會動的那層, rest() 擺回去, walk(t, 往哪邊) 走路慢半拍, jolt(t) 被撞 }
//    CAP_ACT[招](…)       發動時演的，每頂不壹樣；最多 1.2 秒，演完就收
//  大小用 art_caps.js 的單位：帽子底邊中間是 0，寬 82、高 52。顏色、透明度每次畫之前跟紙板拿，所以變暗、濕掉、閃白都壹起。
// ================================================================
import { BackSide, BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial } from "three";
import { CAP_ART } from "../../core/art_caps.js";
import { ART } from "../../core/art.js";
import { FIT, IMG } from "../../core/ui_core.js";
import { canvasOf, easeOut, freeAll, hop, linear, loadImg, plane, texOf } from "./gl_kit.js";

const R = 41, H = 52, D = 32, PX = 256 / (R * 2), ROW = 176; // 貼圖：上面是帽身正面，176 以下是素色和帽簷
const PEN = 256 * 1.28 * 0.972 / 256 / 256; // art_caps.js 的 1 單位 ＝ 紙板的幾分之幾（paperCanvas 的縮放）
const LEAN = -0.16, TURN = 0.3, UP = 7; // 平常就看得到壹點帽頂和帽簷、臉朝旁邊壹點，才看得出是立體的；抬高壹點，帽簷不蓋到眼睛
const clamp = v => Math.max(0, Math.min(1, v));

export const capName = it => { const p = it && it.pick; if (!p || !CAP_ART[p.帽子] || it.kind === "failed") return ""; const pose = ART.parts.POSE[p.姿勢]; return pose && pose.flat && Object.keys(IMG || {}).length ? "" : p.帽子; };
export const capSpot = it => ART.hatSpot(it.pick, { custom: IMG, fit: FIT });
export async function capTex(name) {
  const a = CAP_ART[name], img = await loadImg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="59 2 82 82"><path fill="${a.crown}" d="M59 2H141V84H59Z"/><path d="M72 50Q70 20 86 4M128 50Q130 20 114 4" fill="none" stroke="${a.line}" stroke-width="1.4" opacity=".5"/><g transform="translate(100 27) scale(1.2)">${a.logo("cap3d")}</g></svg>`);
  return texOf(canvasOf(256, 256, g => {
    g.fillStyle = a.crown; g.fillRect(0, 0, 256, 256); if (img) g.drawImage(img, 0, 0, 256, 256); g.fillStyle = a.crown; g.fillRect(0, H * PX + 4, 256, 256);
    g.fillStyle = a.brim; g.fillRect(128, ROW, 128, 24); g.fillRect(0, ROW + 28, 256, 60); g.strokeStyle = "#ffffff"; g.lineWidth = 3; g.setLineDash([7, 6]); [ROW + 46, ROW + 60].forEach((y, i) => { g.globalAlpha = i ? 0.55 : 0.3; g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); });
  }));
}

// ---------- 形狀：大家共用壹份 ----------
let GEO = null;
function shape() {
  if (GEO) return GEO; const pos = [], nor = [], uv = [], col = [], idx = [], fat = [];
  // 壹片格子：f(橫, 直) 回傳 { p 位置, n 朝哪, t 貼圖, c 明暗 }
  const sheet = (nx, ny, f, turn) => { const b = pos.length / 3; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const v = f(i / nx, j / ny), l = Math.hypot(...v.n) || 1; pos.push(...v.p); nor.push(...v.n.map(x => x / l)); fat.push(...v.p.map((x, q) => x + v.n[q] / l * 2)); uv.push(v.t[0] / 256, 1 - v.t[1] / 256); col.push(v.c, v.c, v.c); } for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = b + j * (nx + 1) + i, c = a + nx + 1; idx.push(...(turn ? [a, c, a + 1, a + 1, c, c + 1] : [a, a + 1, c, a + 1, c + 1, c])); } };
  const dome = (a, t) => { const e = t * Math.PI / 2, r = Math.pow(Math.cos(e), 0.78), y = H * Math.pow(Math.sin(e), 0.86); return [Math.sin(a) * R * r, y, Math.cos(a) * D * r]; }, out = p => [p[0] / R / R, p[1] / H / H + 1e-5, p[2] / D / D];
  sheet(20, 10, (x, y) => { const p = dome((x - 0.5) * Math.PI, y); return { p, n: out(p), t: [(p[0] + R) * PX, (H - p[1]) * PX], c: 1 }; });
  sheet(16, 8, (x, y) => { const p = dome(Math.PI / 2 + x * Math.PI, y); return { p, n: out(p), t: [40, ROW + 12], c: 0.85 }; });
  const brim = (a, q) => { const c = Math.max(0, Math.cos(a)); return [Math.sin(a) * (R + 1 + 7 * q), 1 + 6 * c - q * (6 - 1.5 * c), c * D + q * (4 + 26 * Math.pow(c, 0.7))]; }, arc = x => (x - 0.5) * 2.9;
  sheet(20, 4, (x, y) => ({ p: brim(arc(x), y), n: [0, 1, 0.35], t: [x * 256, ROW + 32 + y * 44], c: 1 }), true); // 帽簷上面
  sheet(20, 1, (x, y) => { const p = brim(arc(x), 1); return { p: [p[0], p[1] - y * 3.4, p[2]], n: [Math.sin(arc(x)), 0, 1], t: [190, ROW + 12], c: 0.72 }; }, true); // 帽簷的厚度
  sheet(20, 1, (x, y) => { const p = brim(arc(x), y); return { p: [p[0], p[1] - 3.4, p[2]], n: [0, -1, 0], t: [190, ROW + 12], c: 0.5 }; });
  sheet(10, 3, (x, y) => { const a = x * Math.PI * 2, e = y * Math.PI / 2, n = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)]; return { p: [n[0] * 5, H - 1 + n[1] * 4, n[2] * 5], n, t: [190, ROW + 12], c: 1 }; }); // 頂上的扣子
  const make = p => { const g = new BufferGeometry(); g.setAttribute("position", new BufferAttribute(new Float32Array(p), 3)); g.setAttribute("normal", new BufferAttribute(new Float32Array(nor), 3)); g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2)); g.setAttribute("color", new BufferAttribute(new Float32Array(col), 3)); g.setIndex(idx); g.userData.keep = true; return g; };
  return (GEO = { body: make(pos), edge: make(fat) });
}

// ---------- 戴上去 ----------
export function makeCap({ tex, spot, k, pic }) {
  const G = shape(), pivot = new Group(), seat = new Group(), hat = new Group(), s = k * PEN * spot.s;
  const mat = new MeshLambertMaterial({ map: tex, emissiveMap: tex, emissive: "#ffffff", vertexColors: true, transparent: true, side: DoubleSide }), m = new Mesh(G.body, mat), e = new Mesh(G.edge, new MeshBasicMaterial({ color: "#d8c8a4", side: BackSide, transparent: true }));
  // 顏色、發亮、透明度都跟紙板壹樣：變暗、濕掉、閃壹下、讓出後面的人，不用另外寫
  m.onBeforeRender = () => { const p = pic.material; mat.color.copy(p.color); mat.emissive.copy(p.emissive); mat.emissiveIntensity = p.emissiveIntensity; mat.opacity = p.opacity; };
  e.onBeforeRender = () => { const p = pic.material; e.material.color.set("#d8c8a4").multiply(p.color); e.material.opacity = p.opacity; };
  m.castShadow = true; m.userData.cap3d = true; hat.add(e, m); seat.add(hat); pivot.add(seat);
  pivot.rotation.x = pic.rotation.x; pivot.position.copy(pic.position); seat.scale.setScalar(s); seat.rotation.x = LEAN; hat.rotation.order = "ZXY"; hat.rotation.y = TURN;
  seat.position.set((3.6 / 256 - 0.5 + spot.x * PEN) * k, (0.5 - 5.2 / 256 - spot.y * PEN) * k + UP * s, 0.01);
  const rest = () => { hat.position.set(0, 0, 0); hat.rotation.set(0, TURN, 0); hat.scale.setScalar(1); };
  pivot.userData.cap = { hat, rest,
    walk(t, way) { const u = clamp((t - 0.14) / 0.86); hat.position.y = 13 * hop(u); hat.rotation.z = way * 0.2 * Math.sin(Math.min(1, t * 1.15) * Math.PI); hat.rotation.x = -0.12 * hop(u); hat.rotation.y = TURN + ((way < 0 ? -0.42 : 0.42) - TURN) * Math.sin(t * Math.PI); if (t >= 1) rest(); }, // 人先跳，帽子慢半拍
    jolt(t) { hat.position.y = 20 * hop(Math.min(1, t * 1.4)); hat.rotation.z = 0.34 * Math.sin(t * 9) * (1 - t); if (t >= 1) rest(); } };
  return pivot;
}

// ---------- 發動 ----------
const svgTex = async (body, box = 64) => { const img = await loadImg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-box / 2} ${-box / 2} ${box} ${box}">${body}</svg>`); return texOf(canvasOf(192, 192, g => { if (img) g.drawImage(img, 0, 0, 192, 192); })); };
const cream = (d, c, w) => `<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${d}" stroke="#2a1512" stroke-width="${w + 7}"/><path d="${d}" stroke="#fff3d6" stroke-width="${w + 4}"/><path d="${d}" stroke="${c}" stroke-width="${w}"/></g>`;
const flat3 = (tex, size) => { const m = new Mesh(plane, new MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, side: DoubleSide })); m.scale.set(size, size, 1); m.rotation.x = -0.72; m.renderOrder = 10; return m; };
export const CAP_ACT = {
  // 這是真的嗎帽：帽子歪壹邊；臉旁邊的問號飛到牠頭上，兩個箭頭繞壹圈，牠重想壹次
  async ask({ st, props, from, to }) {
    const c = from.userData.cap && from.userData.cap.userData.cap, [q, a] = await Promise.all([svgTex(cream("M-9 -8Q-9 -20 2 -20Q13 -19 12 -9Q11 -2 2 2V8M2 20V20.1", "#e2392d", 7)), svgTex(cream("M15 -14A20 20 0 0 0 -19 6M-19 6L-26 -2M-19 6L-11 0M-15 14A20 20 0 0 0 19 -6M19 -6L26 2M19 -6L11 0", "#f3b73d", 4.5))]);
    const p = from.position, e = to.position, way = e.x >= p.x ? 1 : -1, kq = to.userData.k, ask = flat3(q, 0.62), ring = flat3(a, 1.3); props.add(ask, ring);
    const A = [p.x + way * 0.42, p.y + 0.72, p.z + 0.1], B = [e.x, e.y + kq * 0.42, e.z + 0.05]; ring.position.set(...B); ring.visible = false;
    await st.run(1.15, (x, t) => {
      const lean = easeOut(clamp(t / 0.2)) * (1 - easeOut(clamp((t - 0.8) / 0.2))); if (c) { c.hat.rotation.z = -way * 0.42 * lean; c.hat.position.y = 13 * lean + 5 * Math.sin(t * 16) * lean * (1 - t); c.hat.position.x = way * 2 * lean; }
      const pop = easeOut(clamp(t / 0.16)), f = clamp((t - 0.2) / 0.28); ask.position.set(A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f + hop(f) * 0.6, A[2] + (B[2] - A[2]) * f); const g = clamp((t - 0.88) / 0.12);
      ask.scale.setScalar(0.62 * pop * (1 - 0.2 * f)); ask.material.opacity = ring.material.opacity = 1 - g; const r = clamp((t - 0.46) / 0.42); ring.visible = r > 0; ring.rotation.z = easeOut(r) * Math.PI * 2; ring.scale.setScalar(1.3 * (0.6 + 0.4 * easeOut(clamp(r * 3))));
    }, linear);
    if (c) c.rest(); freeAll(ask); freeAll(ring);
  },
};
