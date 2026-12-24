// ================================================================
//  地下場上的立體鴨舌帽（翊文 12-24）：身體的圖不畫帽子，帽子是頭上另外壹個模型，自己會動。
//  九頂共用壹個形狀（帽身、帽簷、扣子），正面的圖樣從 core/art_caps.js 拿，不另外存圖。
//    capName(it)          這隻戴的是不是鴨舌帽：回傳名字，不是就回空字串（照舊畫在紙板上）
//    capTex(name)         那頂的貼圖（戴到的才畫）
//    makeCap(o)           o：{ tex, line 外框的顏色, spot 帽子在紙板的哪裡, k 紙板多大, pic 紙板 }；回傳壹個 Group
//        .userData.cap    { hat 會動的那層, shine 多亮 0～1, dull 多沒精神 0～1, rest() 擺回去, walk(t, 往哪邊, 很重) 走路慢半拍；很重的左右搖, jolt(t) 被撞 }
//    CAP_ACT[招](…)       發動時演的，每頂不壹樣；最多 1.2 秒，演完就收
//  大小用 art_caps.js 的單位：帽子底邊中間是 0，寬 82、高 52。顏色、透明度每次畫之前跟紙板拿，所以變暗、濕掉、閃白都壹起。
// ================================================================
import { BackSide, BufferAttribute, BufferGeometry, DoubleSide, FrontSide, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial } from "three";
import { CAP_ART } from "../../core/art_caps.js";
import { ART } from "../../core/art.js";
import { FIT, IMG } from "../../core/ui_core.js";
import { canvasOf, easeOut, freeAll, hop, linear, loadImg, plane, texOf } from "./gl_kit.js";

const R = 41, H = 52, D = 32, PX = 256 / (R * 2), ROW = 176; // 貼圖：上面是帽身正面，176 以下是素色和帽簷
const PEN = 256 * 1.28 * 0.972 / 256 / 256; // art_caps.js 的 1 單位 ＝ 紙板的幾分之幾（paperCanvas 的縮放）
const LEAN = -0.16, TURN = 0.3, UP = 18; // 平常就看得到壹點帽頂和帽簷、臉朝旁邊壹點，才看得出是立體的；抬高壹點，帽簷不蓋到眼睛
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
// geo、up：舊帽子自己的形狀和抬高多少（board_hats.js）；沒給就是鴨舌帽
export function makeCap({ tex, spot, k, pic, geo, up = UP, turn = TURN, alive }) {
  const G = geo || shape(), pivot = new Group(), seat = new Group(), hat = new Group(), s = k * PEN * spot.s, cap = { shine: 0, dull: 0 };
  const mat = new MeshLambertMaterial({ map: tex, emissiveMap: tex, emissive: "#ffffff", vertexColors: true, transparent: true, side: geo ? FrontSide : DoubleSide, forceSinglePass: true }), m = new Mesh(G.body, mat), e = new Mesh(G.edge, new MeshBasicMaterial({ color: "#d8c8a4", side: BackSide, transparent: true, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 6 }));
  if (alive) [mat, e.material].forEach(alive);
  // forceSinglePass：半透明又雙面的，three.js 預設每格畫兩次、還會重對壹次設定，很慢
  // 顏色、發亮、透明度都跟紙板壹樣：變暗、濕掉、閃壹下、讓出後面的人，不用另外寫
  m.onBeforeRender = () => { const p = pic.material; mat.color.copy(p.color); mat.emissive.copy(p.emissive); mat.emissiveIntensity = p.emissiveIntensity * (1 - cap.dull * 0.7) + cap.shine; mat.color.multiplyScalar(1 - cap.dull * 0.45); mat.opacity = p.opacity; };
  e.onBeforeRender = () => { const p = pic.material; e.material.color.set("#d8c8a4").multiply(p.color); e.material.opacity = p.opacity; };
  m.castShadow = true; m.userData.cap3d = true; hat.add(e, m); seat.add(hat); pivot.add(seat);
  pivot.rotation.x = pic.rotation.x; pivot.position.copy(pic.position); seat.scale.setScalar(s); seat.rotation.x = LEAN; hat.rotation.order = "ZXY"; hat.rotation.y = turn;
  seat.position.set((3.6 / 256 - 0.5 + spot.x * PEN) * k, (0.5 - 5.2 / 256 - spot.y * PEN) * k + (spot.x === 100 ? up : 0) * s, 0.01); // 倒立的帽子放在地上，不抬
  const rest = () => { cap.shine = cap.dull = 0; hat.position.set(0, 0, 0); hat.rotation.set(0, turn, 0); hat.scale.setScalar(1); };
  Object.assign(cap, { hat, rest,
    walk(t, way, heavy) { if (heavy) { hat.rotation.z = 0.3 * Math.sin(t * Math.PI * 4) * (1 - t * 0.4); hat.position.y = 5 * hop(t); if (t >= 1) rest(); return; } const u = clamp((t - 0.14) / 0.86); hat.position.y = 13 * hop(u); hat.rotation.z = way * 0.2 * Math.sin(Math.min(1, t * 1.15) * Math.PI); hat.rotation.x = -0.12 * hop(u); hat.rotation.y = turn + ((way < 0 ? -0.42 : 0.42) - turn) * Math.sin(t * Math.PI); if (t >= 1) rest(); }, // 人先跳，帽子慢半拍
    jolt(t) { hat.position.y = 20 * hop(Math.min(1, t * 1.4)); hat.rotation.z = 0.34 * Math.sin(t * 9) * (1 - t); if (t >= 1) rest(); } });
  pivot.userData.cap = cap; return pivot;
}

// ---------- 發動 ----------
const svgTex = async (body, box = 64) => { const img = await loadImg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-box / 2} ${-box / 2} ${box} ${box}">${body}</svg>`); return texOf(canvasOf(192, 192, g => { if (img) g.drawImage(img, 0, 0, 192, 192); })); };
const cream = (d, c, w) => `<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${d}" stroke="#2a1512" stroke-width="${w + 7}"/><path d="${d}" stroke="#fff3d6" stroke-width="${w + 4}"/><path d="${d}" stroke="${c}" stroke-width="${w}"/></g>`;
const flat3 = (tex, size) => { const m = new Mesh(plane, new MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, side: DoubleSide })); m.scale.set(size, size, 1); m.rotation.x = -0.72; m.renderOrder = 10; return m; };
// 共用的零件：躺在地上的壹圈光、章、泡泡。只換顏色和字，不另外做圖
const word = (t, draw) => texOf(canvasOf(192, 192, g => { g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round"; draw(g); if (t) g.fillText(t, 96, 100); }));
export const halo = color => { const m = new Mesh(plane, new MeshBasicMaterial({ map: word("", g => { const r = g.createRadialGradient(96, 96, 40, 96, 96, 94); r.addColorStop(0, "#ffffff22"); r.addColorStop(0.72, "#ffffff55"); r.addColorStop(0.86, "#ffffff"); r.addColorStop(1, "#ffffff00"); g.fillStyle = r; g.fillRect(0, 0, 192, 192); }), color, transparent: true, depthWrite: false, side: DoubleSide })); m.rotation.x = -Math.PI / 2; m.renderOrder = 7; return m; };
const stampOf = t => word(t, g => { g.strokeStyle = "#fff3d6"; g.lineWidth = 20; g.beginPath(); g.arc(96, 96, 72, 0, 7); g.stroke(); g.fillStyle = "#fff3d6"; g.fill(); g.strokeStyle = "#c4261d"; g.lineWidth = 10; g.stroke(); g.fillStyle = "#c4261d"; g.font = "900 92px 'Noto Serif TC', serif"; });
const bubble = t => word(t, g => { g.fillStyle = "#fffaf0"; g.strokeStyle = "#2a1512"; g.lineWidth = 9; g.beginPath(); g.ellipse(100, 88, 78, 62, 0, 0.62 * Math.PI, 2.5 * Math.PI); g.lineTo(26, 172); g.closePath(); g.stroke(); g.fill(); g.fillStyle = "#c4261d"; g.font = "900 104px Georgia, serif"; });
const wave = (t, a, b, c, d) => easeOut(clamp((t - a) / (b - a))) * (1 - easeOut(clamp((t - c) / (d - c)))); // a～b 起來，c～d 回去
const capOn = g => (g && g.userData.cap ? g.userData.cap.userData.cap : null);
const way = (a, b) => (b && b.position.x < a.position.x ? -1 : 1);

// 每頂的動作：{ st 畫布, props 場上, from 戴的那隻, to 對誰 }。沒帽子就不演
export const CAP_ACT = {
  // 不只是帽：帽簷搶先往上壹掀，臉旁邊跟著跳出泡泡（還沒看懂就先講了）
  async blurt({ st, props, from }) {
    const c = capOn(from); if (!c) return; const b = flat3(bubble("！"), 0.6), p = from.position; props.add(b);
    await st.run(0.85, (x, t) => { const k = wave(t, 0, 0.14, 0.72, 1); c.hat.rotation.x = -0.62 * k; c.hat.position.y = 12 * k; const q = clamp((t - 0.1) / 0.16), s = 0.6 * (q < 1 ? easeOut(q) * 1.15 : 1); b.scale.set(s, s, 1); b.position.set(p.x + 0.46, p.y + 0.86, p.z + 0.12); b.material.opacity = 1 - clamp((t - 0.8) / 0.2); }, linear);
    c.rest(); freeAll(b);
  },
  // 深刻反省帽：整隻慢慢鞠躬，帽子跟著往前壓低，停壹下才起來
  async sorry({ st, from }) {
    const c = capOn(from), b = from.userData.body; if (!c) return; const y = b.position.y;
    await st.run(1.1, (x, t) => { const k = wave(t, 0.02, 0.36, 0.68, 1); b.rotation.x = 0.34 * k; b.position.y = y - 0.03 * k; c.hat.rotation.x = 0.26 * k; }, linear);
    b.rotation.x = 0; b.position.y = y; c.rest();
  },
  // 關不掉帽：帽子自己亮起來，先衝過去，佩佩被拖在後面
  async auto({ st, from, to }) {
    const c = capOn(from), b = from.userData.body; if (!c || !to) return; const dx = to.position.x - from.position.x, dz = to.position.z - from.position.z, l = Math.hypot(dx, dz) || 1, x0 = b.position.x, w = dx / l;
    await st.run(0.75, (x, t) => { const h = wave(t, 0.12, 0.34, 0.62, 0.95), k = wave(t, 0.28, 0.5, 0.66, 1); c.shine = 0.75 * wave(t, 0, 0.12, 0.7, 1); c.hat.position.x = w * 20 * (h - k * 0.7); c.hat.position.y = 9 * h - (dz / l) * 14 * (h - k * 0.7); c.hat.rotation.z = -w * 0.3 * h; b.position.x = x0 + w * 0.42 * k; b.position.z = dz / l * 0.42 * k; b.rotation.z = w * 0.16 * (h - k); }, linear);
    b.position.x = x0; b.position.z = 0; b.rotation.z = 0; c.rest();
  },
  // 神山帽站著：帽子穩穩長高壹點，金色的光從腳下推出去，圈住旁邊的隊友
  async peak({ st, props, from }) {
    const c = capOn(from); if (!c) return; const r = halo("#ffd98a"), p = from.position; r.position.set(p.x, p.y + 0.06, p.z); props.add(r);
    await st.run(1.05, (x, t) => { const k = wave(t, 0, 0.25, 0.75, 1), s = 0.8 + 4.6 * easeOut(clamp(t / 0.7)); r.scale.set(s, s, 1); r.material.opacity = 0.9 * wave(t, 0, 0.12, 0.55, 1); c.hat.scale.set(1 + 0.06 * k, 1 + 0.26 * k, 1 + 0.06 * k); c.shine = 0.45 * k; }, linear);
    c.rest(); freeAll(r);
  },
  // 神山帽蹲下：帽子重重壓扁壹下，地上壹圈暗的震出去（畫面會震，board_fx.js）
  async quake({ st, props, from }) {
    const c = capOn(from); if (!c) return; const r = halo("#c98a62"), p = from.position; r.position.set(p.x, p.y + 0.06, p.z); props.add(r);
    await st.run(0.8, (x, t) => { const k = Math.abs(Math.cos(t * 11)) * (1 - t); c.hat.scale.set(1 + 0.22 * k, 1 - 0.34 * k, 1 + 0.22 * k); const s = 0.6 + 5.2 * easeOut(t); r.scale.set(s, s, 1); r.material.opacity = 0.8 * (1 - t); }, linear);
    c.rest(); freeAll(r);
  },
  // 明年壹定帽，還沒到第 5 回合：帽子沒精神，暗下來、垂壹邊
  async notyet({ st, from }) {
    const c = capOn(from); if (!c) return;
    await st.run(0.9, (x, t) => { const k = wave(t, 0, 0.35, 0.72, 1); c.dull = k; c.hat.scale.set(1 + 0.05 * k, 1 - 0.2 * k, 1); c.hat.rotation.z = 0.2 * k; c.hat.rotation.x = 0.1 * k; }, linear);
    c.rest();
  },
  // 明年壹定帽，第 5 回合起：亮起來、跳高、轉壹整圈
  async ready({ st, from }) {
    const c = capOn(from); if (!c) return;
    await st.run(0.85, (x, t) => { c.shine = 0.7 * wave(t, 0, 0.2, 0.7, 1); c.hat.position.y = 24 * hop(t); c.hat.rotation.y = TURN + Math.PI * 2 * easeOut(clamp(t / 0.85)); }, linear);
    c.rest();
  },
  // 買越多省越多帽：帽子開心跳兩下，旁邊蓋壹個「免」
  async bulk({ st, props, from }) {
    const c = capOn(from); if (!c) return; const m = flat3(stampOf("免"), 0.6), p = from.position; m.position.set(p.x + 0.44, p.y + 0.62, p.z + 0.14); m.rotation.z = -0.2; props.add(m);
    await st.run(0.95, (x, t) => { const k = clamp((t - 0.12) / 0.14), s = 0.6 * (2 - k); m.scale.set(s, s, 1); m.material.opacity = Math.min(k * 1.4, 1) * (1 - clamp((t - 0.78) / 0.22)); c.hat.position.y = 14 * Math.abs(Math.sin(clamp(t / 0.7) * Math.PI * 2)); c.hat.rotation.z = 0.14 * Math.sin(clamp(t / 0.7) * Math.PI * 4); }, linear);
    c.rest(); freeAll(m);
  },
  // 大肥魚帽進場：整隻重重落地，左右晃兩下，帽子慢半拍跟著晃
  async heavy({ st, from }) {
    const c = capOn(from), b = from.userData.body; if (!c) return;
    await st.run(0.9, (x, t) => { const k = 1 - t; b.rotation.z = 0.13 * Math.sin(t * 13) * k; b.scale.set(1 + 0.1 * Math.abs(Math.sin(t * 13)) * k, 1 - 0.08 * Math.abs(Math.sin(t * 13)) * k, 1); c.hat.rotation.z = -0.26 * Math.sin(t * 13 - 0.9) * k; }, linear);
    b.rotation.z = 0; b.scale.set(1, 1, 1); c.rest();
  },
  // 這是真的嗎帽：帽子歪壹邊；臉旁邊的問號飛到牠頭上，兩個箭頭繞壹圈，牠重想壹次
  async ask({ st, props, from, to }) {
    const c = capOn(from), [q, a] = await Promise.all([svgTex(cream("M-9 -8Q-9 -20 2 -20Q13 -19 12 -9Q11 -2 2 2V8M2 20V20.1", "#e2392d", 7)), svgTex(cream("M15 -14A20 20 0 0 0 -19 6M-19 6L-26 -2M-19 6L-11 0M-15 14A20 20 0 0 0 19 -6M19 -6L26 2M19 -6L11 0", "#f3b73d", 4.5))]);
    const p = from.position, e = to.position, kq = to.userData.k, side = way(from, to), ask = flat3(q, 0.62), ring = flat3(a, 1.3); props.add(ask, ring);
    const A = [p.x + side * 0.42, p.y + 0.72, p.z + 0.1], B = [e.x, e.y + kq * 0.42, e.z + 0.05]; ring.position.set(...B); ring.visible = false;
    await st.run(1.15, (x, t) => {
      const lean = easeOut(clamp(t / 0.2)) * (1 - easeOut(clamp((t - 0.8) / 0.2))); if (c) { c.hat.rotation.z = -side * 0.42 * lean; c.hat.position.y = 13 * lean + 5 * Math.sin(t * 16) * lean * (1 - t); c.hat.position.x = side * 2 * lean; }
      const pop = easeOut(clamp(t / 0.16)), f = clamp((t - 0.2) / 0.28); ask.position.set(A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f + hop(f) * 0.6, A[2] + (B[2] - A[2]) * f); const g = clamp((t - 0.88) / 0.12);
      ask.scale.setScalar(0.62 * pop * (1 - 0.2 * f)); ask.material.opacity = ring.material.opacity = 1 - g; const r = clamp((t - 0.46) / 0.42); ring.visible = r > 0; ring.rotation.z = easeOut(r) * Math.PI * 2; ring.scale.setScalar(1.3 * (0.6 + 0.4 * easeOut(clamp(r * 3))));
    }, linear);
    if (c) c.rest(); freeAll(ask); freeAll(ring);
  },
};

// 快去睡覺帽：走完坐下來休息，卡片上那隻的帽子慢慢滑下來蓋住眼睛，停在那裡（睡著了）
export function napCap(el) {
  const g = el && el.querySelector(".f-hat"); if (!g || !g.animate) return;
  g.animate([{ transform: "none" }, { transform: "translateY(-5px)", offset: 0.2 }, { transform: "translateY(24px)", offset: 0.75 }, { transform: "translateY(21px)" }], { duration: 1100, easing: "ease-in-out", fill: "forwards" });
}
