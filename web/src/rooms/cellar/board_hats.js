// ================================================================
//  地下場上的舊帽子（翊文 12-24：「做成現在的 3D 特效」）：從每頂原來的圖量出輪廓，每壹段都鼓成圓的，圖樣貼上去。
//  帽身變圓柱、皇冠的尖角變圓錐、觸手變圓管、禮帽的邊變圓盤。不用每頂做模型，圖改了形狀自己跟著改。
//    hatName(it)       這隻戴的是不是頭上的舊帽子（領結、項鍊、耳環、圍巾畫在身上，不算）
//    puffHat(name, { step 形狀幾單位壹格（近看給小的，邊才不會鋸齒） })  { tex 貼圖, body 形狀, edge 外框, up 抬高多少 }；戴到的才做，離開地下由 board_art.js 釋放
//    alive(name)、sway(秒, 力道)  觸手帽的觸手自己慢慢彎（在顯示卡上算）。接在場上的氣氛動畫，停手 8 秒就慢慢停
//    HAT_ACT[招](…)    發動時演的，每頂不壹樣；最多 1.2 秒，演完就收
//  戴上去、跟著走、被撞：跟鴨舌帽同壹套（board_caps.js 的 makeCap）
// ================================================================
import { BufferAttribute, BufferGeometry, ConeGeometry, DoubleSide, Mesh, MeshBasicMaterial, MeshLambertMaterial, OctahedronGeometry, SphereGeometry, TorusGeometry } from "three";
import { ART } from "../../core/art.js";
import { CAP_ART } from "../../core/art_caps.js";
import { IMG } from "../../core/ui_core.js";
import { halo } from "./board_caps.js";
import { canvasOf, easeOut, freeAll, hop, linear, loadImg, texOf } from "./gl_kit.js";

const BOX = 152, X0 = 24, BASE = 82, PX = 304, GRID = 3.5; // 從原圖切壹塊 152×152（帽子底邊在 82），貼圖每單位 2 點，形狀每 3.5 單位壹格
const UPS = { 毛耳罩: 0, 小枕頭髮夾: 0, 躺平眼罩: 3, 火氣頭帶: 6, 白布頭罩: 17 }; // 抬高多少才不遮眼睛；沒寫的 11
const clamp = v => Math.max(0, Math.min(1, v)), wave = (t, a, b, c, d) => easeOut(clamp((t - a) / (b - a))) * (1 - easeOut(clamp((t - c) / (d - c))));

export const hatName = it => { const p = it && it.pick, h = p && !CAP_ART[p.帽子] && ART.parts.HATS[p.帽子]; if (!h || !h.h || !h.svg || it.kind === "failed") return ""; const pose = ART.parts.POSE[p.姿勢]; return pose && pose.flat && Object.keys(IMG || {}).length ? "" : p.帽子; };
export const dropHat = h => { h.tex.dispose(); if (h.body) { h.body.dispose(); h.edge.dispose(); } }; // 不用了：收掉（鴨舌帽的也用這個）
export async function puffHat(name, { step: STEP = GRID } = {}) {
  const img = await loadImg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${X0} 0 ${BOX} ${BOX}">${ART.hatOnly(name, BASE)}</svg>`), k = PX / BOX, clean = canvasOf(PX, PX, g => img && g.drawImage(img, 0, 0, PX, PX));
  const cv = canvasOf(PX, PX, g => { for (let r = 8; r > 0; r -= 2) for (let a = 0; a < 8; a++) g.drawImage(clean, Math.cos(a * Math.PI / 4) * r, Math.sin(a * Math.PI / 4) * r); g.drawImage(clean, 0, 0); }); // 邊的顏色往外抹壹圈，側面才不會是空的
  const N = Math.floor(BOX / STEP) + 1, px = clean.getContext("2d").getImageData(0, 0, PX, PX).data, on = (x, y) => x >= 0 && y >= 0 && x < PX && y < PX && px[(y * PX + x) * 4 + 3] > 110;
  const z = new Float32Array(N * N), fill = new Uint8Array(N * N), at = (g, i, j) => (i < 0 || j < 0 || i >= N || j >= N ? 0 : g[j * N + i]);
  // 每壹橫排找出連著的幾段，每段鼓成半個橢圓
  for (let j = 0; j < N; j++) { const y = Math.min(PX - 1, Math.round(j * STEP * k)); for (let x = 0; x < PX;) { if (!on(x, y)) { x++; continue; } let e = x; while (e < PX && on(e, y)) e++; const c = (x + e) / 2, hw = (e - x) / 2, deep = Math.min(30, hw / k * 0.8); for (let i = Math.ceil(x / k / STEP); i * STEP * k <= e && i < N; i++) { const t = (i * STEP * k - c) / hw; z[j * N + i] = Math.max(1.2, deep * Math.sqrt(Math.max(0, 1 - t * t))); fill[j * N + i] = 1; } x = e; } }
  const soft = z.map((v, q) => { if (!fill[q]) return 0; const i = q % N, j = (q - i) / N; let sum = v * 4, n = 4; for (const [a, b] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) if (at(fill, i + a, j + b)) { sum += at(z, i + a, j + b); n++; } return sum / n; });
  // 前面、後面各壹個點；外面壹圈的點拉到圖的邊上，前後共用，所以是封起來的
  const pos = [], uv = [], col = [], idx = [], F = new Int32Array(N * N).fill(-1), B = new Int32Array(N * N).fill(-1);
  const put = (x, y, h, c) => { pos.push(x + X0 - 100, BASE - y, h); uv.push(x / BOX, 1 - y / BOX); col.push(c, c, c); return pos.length / 3 - 1; };
  const edgeAt = (x, y) => { let best = 1e9, bx = x, by = y; const r = Math.ceil(STEP * k * 1.6); for (let q = -r; q <= r; q++) for (let p = -r; p <= r; p++) { const d = p * p + q * q; if (d < best && on(Math.round(x * k) + p, Math.round(y * k) + q)) { best = d; bx = x + p / k; by = y + q / k; } } return [bx, by]; };
  const need = (i, j) => { const q = j * N + i; if (F[q] >= 0) return; if (fill[q]) { F[q] = put(i * STEP, j * STEP, soft[q], 1); B[q] = put(i * STEP, j * STEP, -soft[q], 0.78); } else { const [x, y] = edgeAt(i * STEP, j * STEP); F[q] = B[q] = put(x, y, 0, 0.88); } };
  for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { const c = [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]]; if (!c.some(([a, b]) => fill[b * N + a])) continue; c.forEach(([a, b]) => need(a, b)); const [p, q, r, t] = c.map(([a, b]) => F[b * N + a]), [P, Q, R, S] = c.map(([a, b]) => B[b * N + a]); idx.push(p, r, q, q, r, t, P, Q, R, Q, S, R); }
  const geo = new BufferGeometry(); geo.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3)); geo.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2)); geo.setAttribute("color", new BufferAttribute(new Float32Array(col), 3)); geo.setIndex(idx); geo.computeVertexNormals(); geo.userData.keep = true;
  const nor = geo.getAttribute("normal"), edge = geo.clone(), e = edge.getAttribute("position"); for (let i = 0; i < e.count; i++) e.setXYZ(i, e.getX(i) + nor.getX(i) * 2, e.getY(i) + nor.getY(i) * 2, e.getZ(i) + nor.getZ(i) * 2); edge.userData.keep = true; // 外框：整頂往外胖壹點
  const tex = texOf(cv); tex.userData.keep = true; return { tex, body: geo, edge, up: UPS[name] === undefined ? 11 : UPS[name], turn: name === "毛耳罩" ? 0.06 : undefined };
}

// ---------- 觸手壹直在動 ----------
const SWAY = { t: { value: 0 }, k: { value: 0 } };
export const sway = (t, k) => { SWAY.t.value = t; SWAY.k.value = k; };
// 帽身（18 以下）不動，越往上彎越多；每根觸手的位置不同，彎的時間就錯開
const wriggle = m => { m.onBeforeCompile = s => { s.uniforms.uT = SWAY.t; s.uniforms.uK = SWAY.k; s.vertexShader = "uniform float uT;uniform float uK;\n" + s.vertexShader.replace("#include <begin_vertex>", () => `#include <begin_vertex>
float w = clamp((position.y - 18.) / 46., 0., 1.); w *= w * uK; transformed.x += sin(uT * 2.3 + position.x * .08) * 10. * w; transformed.z += cos(uT * 1.8 + position.x * .1) * 9. * w; transformed.y += sin(uT * 2.9 + position.x * .06) * 3. * w;`); }; m.customProgramCacheKey = () => "wriggle"; };
export const alive = name => (name === "觸手帽" ? wriggle : null);

// ---------- 發動：真的立體的零件，換顏色、換數量 ----------
const capOn = g => (g && g.userData.cap ? g.userData.cap.userData.cap : null);
const solid = (geo, color, k = {}) => new Mesh(geo, new MeshLambertMaterial(Object.assign({ color, emissive: color, emissiveIntensity: 0.55, transparent: true, side: DoubleSide, forceSinglePass: true }, k)));
// 罩子：半顆透明的球，從地上長出來蓋住隊友，邊上壹圈亮的
function dome(props, at, color) { const p = at.position, b = solid(new SphereGeometry(0.62, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), color, { opacity: 0.3, depthWrite: false }), r = solid(new TorusGeometry(0.62, 0.028, 8, 40), color, { emissiveIntensity: 1 }); r.rotation.x = Math.PI / 2; b.renderOrder = 8; b.position.copy(p); r.position.set(p.x, p.y + 0.04, p.z); props.add(b, r); return { set(k, o) { const s = Math.max(0.001, k); b.scale.set(s, s * 1.75, s); r.scale.set(s, s, 1); b.material.opacity = 0.3 * o; r.material.opacity = o; }, free() { freeAll(b); freeAll(r); } }; }
// 壹把立體的小東西：星星、花瓣、火苗
function bits(props, n, geo, colors) { const l = Array.from({ length: n }, (_, i) => solid(geo, colors[i % colors.length], { emissiveIntensity: 0.9 })); l.forEach(m => { m.renderOrder = 9; props.add(m); }); return { l, free() { l.forEach(m => freeAll(m)); } }; }
const mates = (view, from) => [...view.pieces.values()].filter(g => g.userData.us && g !== from);

// { st, props, from 戴的那隻, to 對誰, view, hat 帽子的名字 }
export const HAT_ACT = {
  // 擋壹下。棒球帽：帽簷轉到後面再轉回來；鐵鍋帽：敲壹下，鐵圈震出去；三層帽：連跳三下，罩子疊三層
  async cap({ st, props, from, to, hat }) {
    const c = capOn(from), at = to || from, iron = hat === "鐵鍋帽", three = hat === "三層帽", d = (three ? ["#8fd0ff", "#ffb0bd", "#cdb4ff"] : [iron ? "#c9d6e2" : "#8fd0ff"]).map(x => dome(props, at, x));
    await st.run(three ? 1.1 : 0.9, (x, t) => {
      if (c) { if (iron) { const b = Math.abs(Math.sin(clamp(t / 0.6) * Math.PI * 2)) * (1 - t); c.hat.scale.set(1 + 0.16 * b, 1 - 0.24 * b, 1 + 0.16 * b); c.hat.rotation.z = 0.22 * Math.sin(t * 40) * (1 - t); } else if (three) c.hat.position.y = 15 * Math.abs(Math.sin(clamp(t / 0.75) * Math.PI * 3)); else { c.hat.position.y = 12 * hop(t); c.hat.rotation.y = 0.3 + Math.PI * 2 * easeOut(clamp(t / 0.8)); } }
      d.forEach((o, i) => { const s = clamp((t - i * 0.16) / 0.26); o.set(easeOut(s) * (1 + i * 0.16) * (iron ? 1 + 0.12 * Math.sin(t * 34) * (1 - t) : 1), s > 0 ? 1 - clamp((t - 0.72) / 0.28) : 0); });
    }, linear);
    if (c) c.rest(); d.forEach(o => o.free());
  },
  // 全隊鼓勁：每隻隊友頭上都有。巫師帽：帽尖畫圈，星星繞著升上去；金冠：皇冠浮起來發光；花環：花瓣撒開；彩虹圍巾、金瓜子項鍊：身上亮壹下
  async rally({ st, props, from, view, hat }) {
    const c = capOn(from), all = [from].concat(mates(view, from)).slice(0, 5), petal = hat === "歡笑花環", look = petal ? [new SphereGeometry(0.075, 8, 6), ["#f7b6c8", "#ffffff", "#f2cf4e"]] : hat === "巫師帽" ? [new OctahedronGeometry(0.085), ["#d9b8ff", "#ffe28a"]] : hat === "彩虹圍巾" ? [new OctahedronGeometry(0.08), ["#ff6b5e", "#74d874", "#ffd257", "#8fd0ff"]] : [new OctahedronGeometry(0.085), ["#ffd257", "#fff1b8"]], b = bits(props, all.length * 4, look[0], look[1]), m = from.userData.pic.material, e0 = m.emissiveIntensity;
    await st.run(1.1, (x, t) => {
      const k = wave(t, 0, 0.2, 0.7, 1); if (c) { c.shine = 0.4 * k; if (hat === "巫師帽") { c.hat.rotation.z = 0.24 * Math.sin(t * 12) * k; c.hat.rotation.x = 0.2 * Math.cos(t * 12) * k; } else if (petal) { c.hat.position.y = 14 * Math.abs(Math.sin(t * Math.PI * 2)); c.hat.rotation.y = 0.3 + t * Math.PI * 2; } else c.hat.position.y = 20 * k; } else m.emissiveIntensity = e0 + 0.8 * k;
      b.l.forEach((s, i) => { const g = all[Math.floor(i / 4)], a = i * Math.PI / 2 + t * (petal ? 2 : 7), r = petal ? 0.2 + 0.55 * t : 0.46 * (1 - 0.35 * t), late = clamp((t - Math.floor(i / 4) * 0.05) / 0.8); s.position.set(g.position.x + Math.cos(a) * r, g.position.y + (petal ? 0.95 + hop(late) * 0.5 - late * 0.5 : 0.15 + late * 1.25), g.position.z + Math.sin(a) * r); s.rotation.set(t * 5 + i, t * 7, 0); if (petal) s.scale.set(1, 0.4, 1); s.material.opacity = Math.min(1, late * 6) * (1 - clamp((t - 0.75) / 0.25)); });
    }, linear);
    if (c) c.rest(); else m.emissiveIntensity = e0; b.free();
  },
  // 大力推。觸手帽：觸手往上伸長，整頂甩過去；火氣頭帶：火苗繞著頭燒起來，往前噴
  async big({ st, props, from, to, hat }) {
    const c = capOn(from); if (!c || !to) return; const dx = to.position.x - from.position.x, w = dx < -0.1 ? -1 : dx > 0.1 ? 1 : 0, fire = hat === "火氣頭帶", b = fire ? bits(props, 9, new ConeGeometry(0.09, 0.3, 7), ["#ff7a2e", "#ffc23d", "#e2392d"]) : null, p = from.position, q = to.position;
    await st.run(0.8, (x, t) => {
      const up = wave(t, 0, 0.24, 0.3, 0.46), hit = wave(t, 0.26, 0.42, 0.55, 1);
      if (fire) { c.shine = 0.8 * wave(t, 0, 0.15, 0.6, 1); b.l.forEach((s, i) => { const a = i / 9 * Math.PI * 2 + t * 5, f = easeOut(clamp((t - 0.3 - (i % 3) * 0.05) / 0.4)), r = 0.34; s.position.set(p.x + Math.cos(a) * r * (1 - f) + (q.x - p.x) * f, p.y + 0.98 - 0.4 * f + 0.05 * Math.sin(t * 40 + i), p.z + Math.sin(a) * r * (1 - f) + (q.z - p.z) * f); s.rotation.z = -w * 1.4 * f; s.scale.setScalar((0.5 + 0.7 * clamp(t * 5)) * (1 + 0.25 * Math.sin(t * 45 + i))); s.material.opacity = 1 - clamp((t - 0.72) / 0.28); }); }
      else { c.hat.scale.set(1 - 0.14 * up + 0.2 * hit, 1 + 0.55 * up + 0.12 * hit, 1 - 0.1 * up); c.hat.rotation.z = w * 0.3 * up - w * 0.95 * hit + 0.06 * Math.sin(t * 50) * (up + hit); c.hat.rotation.x = w ? 0 : (q.z > p.z ? 0.7 : -0.5) * hit; c.hat.position.x = w * 14 * hit; }
    }, linear);
    c.rest(); if (b) b.free();
  },
  // 瓜子項鍊：壹把瓜子拋過去，落在牠腳邊
  async seeds({ st, props, from, to }) {
    if (!to) return; const b = bits(props, 9, new SphereGeometry(0.07, 8, 6), ["#3a3836", "#e9e4d6"]), p = from.position, q = to.position;
    await st.run(0.9, (x, t) => b.l.forEach((s, i) => { const f = clamp((t - i * 0.03) / 0.55), a = i * 2.4, r = 0.32 * f; s.position.set(p.x + (q.x - p.x) * f + Math.cos(a) * r, p.y + 0.5 * (1 - f) + (q.y - p.y) * f + 0.08 + hop(f) * 0.75, p.z + (q.z - p.z) * f + 0.2 * f + Math.sin(a) * r * 0.6); s.scale.set(1.5, 0.55, 0.9); s.rotation.set(f < 1 ? t * 14 + i : 0, a, 0); s.material.opacity = Math.min(1, t * 10) * (1 - clamp((t - 0.8) / 0.2)); }), linear);
    b.free();
  },
  // 燈籠帽放燈：燈籠從裡面亮起來，左右搖，暖色的光在地上散開（燈是佩佩放下去的，board_fx.js 接著演）
  async lamp({ st, props, from }) {
    const c = capOn(from); if (!c) return; const p = from.position, r = halo("#ffa552"); r.position.set(p.x, p.y + 0.06, p.z); props.add(r);
    await st.run(0.75, (x, t) => { const k = wave(t, 0, 0.3, 0.6, 1), s = 0.7 + 1.9 * easeOut(t); c.shine = 0.9 * k; c.hat.rotation.z = 0.24 * Math.sin(t * Math.PI * 4) * (1 - t); r.scale.set(s, s, 1); r.material.opacity = 0.85 * k; }, linear);
    c.rest(); freeAll(r);
  },
  // 蝴蝶結再動壹次：兩邊拍兩下，轉壹圈，繞著隊友的小星星升上去
  async encore({ st, props, from, to }) {
    const c = capOn(from), at = to || from, b = bits(props, 6, new OctahedronGeometry(0.08), ["#ff8a7e", "#ffe28a"]);
    await st.run(1, (x, t) => { if (c) { const f = Math.abs(Math.sin(clamp(t / 0.45) * Math.PI * 2)); c.hat.scale.set(1 - 0.38 * f, 1 + 0.12 * f, 1); c.hat.position.y = 16 * hop(clamp((t - 0.35) / 0.6)); c.hat.rotation.y = 0.3 + Math.PI * 2 * easeOut(clamp((t - 0.35) / 0.55)); } b.l.forEach((s, i) => { const l = clamp((t - 0.2 - i * 0.05) / 0.55), a = i * 1.05 + t * 8; s.position.set(at.position.x + Math.cos(a) * 0.45, at.position.y + 0.1 + l * 1.1, at.position.z + Math.sin(a) * 0.45); s.rotation.set(t * 6, t * 8, 0); s.material.opacity = Math.min(1, l * 6) * (1 - clamp((t - 0.78) / 0.22)); }); }, linear);
    if (c) c.rest(); b.free();
  },
  // 皇冠重擲：皇冠拋起來翻壹圈，落回頭上彈壹下，閃四顆光
  async reroll({ st, props, from }) {
    const c = capOn(from); if (!c) return; const b = bits(props, 4, new OctahedronGeometry(0.075), ["#fff1b8", "#ffd257"]), p = from.position;
    await st.run(0.9, (x, t) => { const f = clamp(t / 0.7), l = clamp((t - 0.7) / 0.3); c.shine = 0.5 * wave(t, 0, 0.2, 0.8, 1); c.hat.position.y = 46 * hop(f); c.hat.rotation.x = Math.PI * 2 * easeOut(f); const s = hop(l); c.hat.scale.set(1 + 0.18 * s, 1 - 0.24 * s, 1 + 0.18 * s); b.l.forEach((o, i) => { const a = i * Math.PI / 2 + 0.6, r = 0.25 + 0.45 * l; o.position.set(p.x + Math.cos(a) * r, p.y + 1.05 + 0.2 * l, p.z + Math.sin(a) * r); o.rotation.y = t * 9; o.scale.set(0.6, 1.5, 0.6); o.material.opacity = l > 0 ? 1 - l : 0; }); }, linear);
    c.rest(); b.free();
  },
};
