// ================================================================
//  地下重造（決定 0207）：three.js 的共用零件。只有進到地下才會下載（crate_entry.js 用 import() 載入）。
//    stage()        整個遊戲共用壹張畫布、壹個 renderer（進出很多次也只有壹個，記憶體才不會壹直長）
//      .kick()      畫壹次。停著不動就不畫，連 requestAnimationFrame 都不排（手機才不會熱）
//      .live(fn)    氣氛（水在流、燈火在晃）：有人在玩的時候每秒畫 24 次，停手 LIVE_SEC 秒就慢慢停下來，回到不畫
//      .run(秒, fn) 演壹段：fn(0～1)，演完就停；回傳 promise
//    makeFaces()    把整張地圖的面按材質合成幾個（壹種材質叫壹次顯示卡），每壹格可以單獨變暗
//    standee()      紙板立牌：四邊有奶油色的紙邊，暗處也認得出是誰
//    freeAll(物件)   離開時釋放形狀、材質、貼圖（測試抓過：只 clear() 不釋放，記憶體會壹直長）
// ================================================================
import {
  BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, DynamicDrawUsage, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial,
  PCFShadowMap, PlaneGeometry, RepeatWrapping, SRGBColorSpace, WebGLRenderer,
} from "three";

export const easeOut = t => 1 - (1 - t) ** 3, easeIn = t => t * t, linear = t => t, hop = t => Math.sin(Math.PI * t);
// 畫面上的小亂數：同樣的種子每次壹樣（特效的碎片位置、木紋）
export const seeded = n => { let a = n | 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

// ---------- 畫布 ----------
let one = null;
export const LIVE_SEC = 8, LIVE_FPS = 24;
export function webglOk() { try { if (/[?&]flat\b/.test(location.search)) return false; const c = document.createElement("canvas"); return !!(window.WebGL2RenderingContext && c.getContext("webgl2")); } catch (e) { return false; } }
export function stage() {
  if (one && !one.lost) return one;
  const canvas = document.createElement("canvas"); canvas.className = "crate-canvas"; canvas.setAttribute("aria-hidden", "true");
  const ren = new WebGLRenderer({ canvas, antialias: true, powerPreference: "low-power" });
  ren.shadowMap.enabled = true; ren.shadowMap.type = PCFShadowMap; ren.autoClear = false; ren.info.autoReset = false;
  const st = { canvas, ren, frames: 0, calls: 0, lost: false, w: 1, h: 1, view: null, onLost: null }, jobs = new Set(); let raf = 0, last = 0;
  const tick = t => {
    raf = 0; const dt = last ? Math.min(0.05, (t - last) / 1000) : 1 / 60; last = t;
    for (const j of [...jobs]) if (j.step(dt) === false) { jobs.delete(j); j.done(); }
    if (st.view && !st.lost) { ren.info.reset(); ren.clear(); st.view.draw(ren); st.frames++; st.calls = ren.info.render.calls; }
    if (jobs.size) ask(); else last = 0;
  };
  const ask = () => { if (!raf) raf = requestAnimationFrame(tick); };
  // 檢查用：畫面上壹塊的平均亮度（0～1），css 的座標。畫完馬上讀，不用留著畫面
  st.lum = (x, y, w, h) => { if (st.view) { ren.clear(); st.view.draw(ren); } const k = ren.getPixelRatio(), gl = ren.getContext(), W = Math.max(1, Math.round(w * k)), H = Math.max(1, Math.round(h * k)), d = new Uint8Array(W * H * 4); gl.readPixels(Math.round(x * k), Math.round((st.h - y - h) * k), W, H, gl.RGBA, gl.UNSIGNED_BYTE, d); const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; let n = 0; for (let i = 0; i < d.length; i += 4) n += 0.2126 * f(d[i]) + 0.7152 * f(d[i + 1]) + 0.0722 * f(d[i + 2]); return n / (W * H); };
  st.kick = ask;
  st.run = (sec, fn, ease = easeOut) => new Promise(done => { let t = 0; jobs.add({ step(dt) { t = Math.min(1, t + dt / sec); fn(ease(t), t); return t < 1 ? true : false; }, done }); ask(); });
  let amb = null, until = 0, clock = 0, tm = 0; const pulse = () => { tm = 0; if (!amb || document.hidden) return; const left = (until - performance.now()) / 1000; if (left <= 0) return; clock += 1 / LIVE_FPS; amb(clock, Math.min(1, left / 1.5)); ask(); tm = setTimeout(pulse, 1000 / LIVE_FPS); };
  st.live = fn => { amb = fn; if (!fn) { clearTimeout(tm); tm = 0; } }; st.wake = () => { until = performance.now() + LIVE_SEC * 1000; if (amb && !tm) pulse(); }; // 第二個參數：快停的時候從 1 降到 0，動作才不會突然定住
  ["pointerdown", "pointermove", "keydown"].forEach(k => document.addEventListener(k, () => { if (amb) st.wake(); }, { passive: true }));
  st.busy = () => jobs.size > 0;
  st.stopJobs = () => { st.live(null); for (const j of jobs) j.done(); jobs.clear(); };
  st.size = (w, h) => { st.w = Math.max(1, w); st.h = Math.max(1, h); ren.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); ren.setSize(st.w, st.h, false); ask(); };
  canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); st.lost = true; if (st.onLost) st.onLost(); });
  one = st; return st;
}

// ---------- 圖 ----------
const imgs = new Map();
// src：網址，或整段 "<svg …>"。載不到回 null（畫面照樣能玩，只是那樣東西用方塊代替）
export function loadImg(src) {
  if (!imgs.has(src)) imgs.set(src, new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => { imgs.delete(src); ok(null); }; i.src = src.startsWith("<svg") ? "data:image/svg+xml;utf8," + encodeURIComponent(src.replace("<svg ", () => '<svg width="256" height="256" ')) : src; }));
  return imgs.get(src);
}
export const forgetImgs = () => imgs.clear();
export const canvasOf = (w, h, draw) => { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); return c; };
export function texOf(canvas, repeat = false) { const t = new CanvasTexture(canvas); t.colorSpace = SRGBColorSpace; t.anisotropy = 4; if (repeat) t.wrapS = t.wrapT = RepeatWrapping; return t; }
export const tileTex = img => texOf(canvasOf(512, 512, g => { if (img) g.drawImage(img, 0, 0, 512, 512); else { g.fillStyle = "#6b4a30"; g.fillRect(0, 0, 512, 512); } }), true);
// 木板（箱子的側面、外框）：四片木條、幾條木紋
export function planks(seed, base, alt) {
  return texOf(canvasOf(256, 256, g => { const r = seeded(seed); g.fillStyle = base; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 4; i++) { g.globalAlpha = 0.12 + r() * 0.3; g.fillStyle = alt; g.fillRect(0, i * 64, 256, 62); g.globalAlpha = 0.6; g.fillStyle = "#150c08"; g.fillRect(0, i * 64, 256, 3); g.fillRect(30 + r() * 190, i * 64, 3, 64); } g.globalAlpha = 0.14; for (let i = 0; i < 60; i++) g.fillRect(r() * 256, r() * 256, 16 + r() * 60, 1.5); }), true);
}
// 打過蠟的地板：深蜜色的長木條，上面斜斜的反光。白布：摺痕；hang ＝垂下來那片，下緣是波浪
export const waxCanvas = () => canvasOf(128, 128, g => {
  g.fillStyle = "#a8662a"; g.fillRect(0, 0, 128, 128); g.fillStyle = "#8a4f1e"; for (let i = 1; i < 4; i++) g.fillRect(0, i * 32 - 1, 128, 2);
  for (const [x, w, a] of [[8, 26, 0.6], [44, 9, 0.42], [92, 16, 0.34]]) { const r = g.createLinearGradient(x, 0, x + w, 0); r.addColorStop(0, "#fff3cf00"); r.addColorStop(0.5, `rgba(255,243,207,${a})`); r.addColorStop(1, "#fff3cf00"); g.save(); g.transform(1, 0, -0.45, 1, 40, 0); g.fillStyle = r; g.fillRect(x, 0, w, 128); g.restore(); }
  g.strokeStyle = "#ffe2a4"; g.lineWidth = 3; g.strokeRect(1.5, 1.5, 125, 125);
});
export const clothCanvas = hang => canvasOf(128, 128, g => {
  g.beginPath(); if (hang) { g.moveTo(0, 0); g.lineTo(128, 0); g.lineTo(128, 112); for (let x = 128; x > 0; x -= 32) g.quadraticCurveTo(x - 16, 132, x - 32, 112); g.closePath(); g.clip(); }
  g.fillStyle = hang ? "#e4dfd2" : "#f3efe4"; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 5; i++) { const x = 14 + i * 26, r = g.createLinearGradient(x - 9, 0, x + 9, 0); r.addColorStop(0, "#8d88a000"); r.addColorStop(0.5, hang ? "#8d88a0aa" : "#8d88a055"); r.addColorStop(1, "#8d88a000"); g.fillStyle = r; g.fillRect(x - 9, 0, 18, 128); }
  if (hang) { g.fillStyle = "#fffdf6"; g.fillRect(0, 0, 128, 9); }
});
// 紙板立牌的圖：從圖裡切壹格（i／n），底部對齊，外面描壹圈奶油色的紙邊。flat ＝全黑的影子（還沒去過的層）
export function paperCanvas(img, { i = 0, n = 1, edge = 1.2, flat = null, size = 256 } = {}) {
  return canvasOf(size, size, g => {
    if (!img) { g.fillStyle = "#c9b38a"; g.fillRect(size * 0.2, size * 0.25, size * 0.6, size * 0.75); return; }
    const sw = img.width / n, k = Math.min((size - edge * 2 - 4) / sw, (size - edge - 6) / img.height), w = sw * k, h = img.height * k, dx = (size - w) / 2, dy = size - h - 2, put = (x, y) => g.drawImage(img, sw * i, 0, sw, img.height, dx + x, dy + y, w, h);
    if (edge && !flat) { g.filter = "brightness(0) invert(.8) sepia(.4)"; g.globalAlpha = 0.5; for (let a = 0; a < 12; a++) put(Math.cos(a * Math.PI / 6) * edge, Math.sin(a * Math.PI / 6) * edge); g.filter = "none"; g.globalAlpha = 1; }
    put(0, 0); if (flat) { g.globalCompositeOperation = "source-in"; g.fillStyle = flat; g.fillRect(0, 0, size, size); }
  });
}

// 圓的小點（碎片、水花、灰塵）：沒有這張圖的話，點是方的
export const dotTex = () => texOf(canvasOf(32, 32, g => { const r = g.createRadialGradient(16, 16, 1, 16, 16, 15); r.addColorStop(0, "#fff"); r.addColorStop(0.55, "#fff"); r.addColorStop(1, "#fff0"); g.fillStyle = r; g.fillRect(0, 0, 32, 32); }));
// ---------- 形狀 ----------
const PLANE = new PlaneGeometry(1, 1); PLANE.userData.keep = true;
export const plane = PLANE;
export function standee(tex, size, { glow = 0.36 } = {}) {
  const m = new Mesh(PLANE, new MeshLambertMaterial({ map: tex, transparent: true, alphaTest: 0.3, side: DoubleSide, emissiveMap: tex, emissive: new Color("#ffffff"), emissiveIntensity: glow }));
  m.scale.set(size, size, 1); m.castShadow = true; return m;
}
// 面的合併：quad(材質, 四個角〔左下、右下、右上、左上〕, 法線, uv 四組, 這是哪壹格)
export function makeFaces() {
  const bins = new Map();
  return {
    quad(mat, p, n, uv, tag = null, tone = 1) { if (!bins.has(mat)) bins.set(mat, []); bins.get(mat).push({ p, n, uv, tag, tone }); },
    build(mats) {
      const g = new Group(), parts = [];
      bins.forEach((list, key) => {
        const pos = new Float32Array(list.length * 12), nor = new Float32Array(list.length * 12), uvs = new Float32Array(list.length * 8), col = new Float32Array(list.length * 12).fill(1), idx = [];
        list.forEach((q, k) => { q.p.forEach((v, j) => { pos.set(v, k * 12 + j * 3); nor.set(q.n, k * 12 + j * 3); }); q.uv.forEach((v, j) => uvs.set(v, k * 8 + j * 2)); const b = k * 4; idx.push(b, b + 1, b + 2, b, b + 2, b + 3); });
        const geo = new BufferGeometry(); geo.setAttribute("position", new BufferAttribute(pos, 3)); geo.setAttribute("normal", new BufferAttribute(nor, 3)); geo.setAttribute("uv", new BufferAttribute(uvs, 2)); const c = new BufferAttribute(col, 3); c.setUsage(DynamicDrawUsage); geo.setAttribute("color", c); geo.setIndex(idx);
        const m = new Mesh(geo, mats[key]); m.receiveShadow = true; m.castShadow = key !== "trim" && key !== "litter"; g.add(m); parts.push({ list, c });
      });
      // 每壹格單獨的明暗：tone(格子的名字) 回傳 [r, g, b]
      g.userData.tint = tone => parts.forEach(({ list, c }) => { list.forEach((q, k) => { const t = q.tag == null ? [1, 1, 1] : tone(q.tag); for (let j = 0; j < 4; j++) c.setXYZ(k * 4 + j, t[0] * q.tone, t[1] * q.tone, t[2] * q.tone); }); c.needsUpdate = true; });
      g.userData.tint(() => [1, 1, 1]); return g;
    },
  };
}
// 地上的記號：同壹種記號合成壹次畫
export function makeDecals(max = 64) {
  const g = new Group(), kinds = new Map(), m4 = new Matrix4(), turned = new Matrix4(); let lift = 0;
  return {
    group: g, fade(test, v) { kinds.forEach((k, id) => { if (test(id)) k.material.opacity = v; }); },
    clear() { kinds.forEach(k => { k.count = 0; }); lift = 0; },
    put(id, draw, x, y, z, size = 0.94, order = 2, turn = 0, thin = 1) { // turn 轉幾度（弧度）、thin 高度縮成幾倍（邊線用）
      let k = kinds.get(id);
      if (!k) { k = new InstancedMesh(PLANE, new MeshBasicMaterial({ map: texOf(canvasOf(128, 128, draw)), transparent: true, depthWrite: false }), max); k.count = 0; k.frustumCulled = false; k.renderOrder = order; kinds.set(id, k); g.add(k); }
      if (k.count >= max) return; m4.makeRotationX(-Math.PI / 2); if (turn) m4.multiply(turned.makeRotationZ(turn)); m4.scale({ x: size, y: size * thin, z: 1 }); m4.setPosition(x, y + 0.02 + (lift += 0.0003), z); k.setMatrixAt(k.count++, m4); k.instanceMatrix.needsUpdate = true;
    },
  };
}

// ---------- 收拾 ----------
// 整個畫面後面的底圖：石牆、架子、木箱（翊文 12-22：「背景現在黑黑的。可以放原本收藏庫的背景圖嗎」）。鋪滿，不跟鏡頭動。
//   lift 調亮幾倍（這張圖本來很暗，圖大半被櫃子擋住，露出來的兩邊要看得到）。回傳 { fit(寬, 高), free() }；圖抓不到就維持深色底
export async function coverBack(sc, lift = 1) {
  const im = await loadImg("/cellar/bg.webp"); if (!im) return { fit() {}, free() {} };
  const c = canvasOf(4, 4, () => {}), t = texOf(c); let was = 0;
  return { fit(w, h) {
    const k = w / h, W = Math.round(im.height * k); if (!(W > 0) || W === was) return; was = W; c.width = W; c.height = im.height; const g = c.getContext("2d"), half = Math.ceil(W / 2); g.filter = `brightness(${lift})`;
    if (W >= im.width) { const hh = im.width / k; g.drawImage(im, 0, 0, im.width, hh, 0, 0, W, im.height); } // 比圖寬：放大、裁下面
    else { g.drawImage(im, 0, 0, half, im.height, 0, 0, half, im.height); g.drawImage(im, im.width - (W - half), 0, W - half, im.height, half, 0, W - half, im.height); } // 比圖窄：左半貼左、右半貼右，架子和木箱才不會被裁掉；接縫在中間，被櫃子擋住
    t.dispose(); t.needsUpdate = true; sc.background = t;
  }, free() { t.dispose(); } };
}
export function freeAll(obj) {
  obj.traverse(o => {
    if (o.isInstancedMesh) o.dispose(); if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose();
    (Array.isArray(o.material) ? o.material : [o.material]).filter(Boolean).forEach(m => { ["map", "emissiveMap", "alphaMap"].forEach(k => { if (m[k] && !m[k].userData.keep) m[k].dispose(); }); m.dispose(); });
    if (o.isLight && o.dispose) o.dispose();
  });
  if (obj.parent) obj.parent.remove(obj); obj.clear();
}
