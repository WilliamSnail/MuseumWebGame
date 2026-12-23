// ================================================================
//  three.js 共用的底：畫布、壹次只畫需要的、圖。地下（rooms/cellar/gl_kit.js）、立體骰子（gl_dice.js）、手作坊的揭曉都用這份。
//    stage()／glOverlay()  畫布，進出很多次也只有壹張。.kick() 畫壹次；.run(秒, fn) 演壹段；.live(fn) 氣氛，停手 LIVE_SEC 秒就停
//  這個檔會把 three.js 拉進來：只能用 import() 載入的檔 import 它，壹般畫面檔不行（不然壹進遊戲就要多下載）。
// ================================================================
import { CanvasTexture, PCFShadowMap, RepeatWrapping, SRGBColorSpace, WebGLRenderer } from "three";

export const easeOut = t => 1 - (1 - t) ** 3, easeIn = t => t * t, linear = t => t, hop = t => Math.sin(Math.PI * t);
// 畫面上的小亂數：同樣的種子每次壹樣（特效的碎片位置、木紋）
export const seeded = n => { let a = n | 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

// ---------- 畫布 ----------
const made = { room: null, over: null, table: null };
export const LIVE_SEC = 8, LIVE_FPS = 24;
export function webglOk() { try { if (/[?&]flat\b/.test(location.search)) return false; const c = document.createElement("canvas"); return !!(window.WebGL2RenderingContext && c.getContext("webgl2")); } catch (e) { return false; } }
// 有沒有真的顯示卡。沒有的話瀏覽器用 CPU 硬算，21 點發牌時壹秒只有 3 格（12-23 量的），所以賭場的立體畫面看這個，不看 webglOk
const SOFT = /swiftshader|llvmpipe|softpipe|basic render|\bwarp\b|software/i; let gpu = null;
export const isSoft = name => SOFT.test(String(name || ""));
export function gpuOk() {
  if (gpu != null) return gpu; if (!webglOk()) return (gpu = false);
  try { const g = document.createElement("canvas").getContext("webgl2"), x = g.getExtension("WEBGL_debug_renderer_info"), n = g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER), l = g.getExtension("WEBGL_lose_context"); if (l) l.loseContext(); return (gpu = !isSoft(n)); } catch (e) { return (gpu = false); }
}
// 整個遊戲最多三張：room 是整個場景（地下），over 是透明的、疊在壹般畫面上（骰子、揭曉的光），table 是壹直在的牌桌（21 點）
export const stage = () => newStage("room"), glOverlay = () => newStage("over"), glTable = () => newStage("table");
function newStage(kind) {
  const over = kind !== "room"; if (made[kind] && !made[kind].lost) return made[kind];
  const canvas = document.createElement("canvas"); canvas.className = { room: "crate-canvas", over: "gl-over", table: "gl-table" }[kind]; canvas.setAttribute("aria-hidden", "true");
  const ren = new WebGLRenderer({ canvas, antialias: true, alpha: over, powerPreference: "low-power" });
  ren.shadowMap.enabled = true; ren.shadowMap.type = PCFShadowMap; ren.autoClear = false; ren.info.autoReset = false;
  const st = { canvas, ren, frames: 0, calls: 0, lost: false, w: 1, h: 1, view: null, onLost: null, rush: false }, jobs = new Set(); let raf = 0, last = 0;
  const tick = t => {
    raf = 0; const dt = last ? Math.min(0.05, (t - last) / 1000) : 1 / 60; last = t;
    for (const j of [...jobs]) if (j.step(st.rush ? dt * 9 : dt) === false) { jobs.delete(j); j.done(); }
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
  made[kind] = st; return st;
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
// 圓的小點（碎片、水花、灰塵）：沒有這張圖的話，點是方的
export const dotTex = () => texOf(canvasOf(32, 32, g => { const r = g.createRadialGradient(16, 16, 1, 16, 16, 15); r.addColorStop(0, "#fff"); r.addColorStop(0.55, "#fff"); r.addColorStop(1, "#fff0"); g.fillStyle = r; g.fillRect(0, 0, 32, 32); }));
export function freeAll(obj) {
  obj.traverse(o => {
    if (o.isInstancedMesh) o.dispose(); if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose();
    (Array.isArray(o.material) ? o.material : [o.material]).filter(Boolean).forEach(m => { ["map", "emissiveMap", "alphaMap", "bumpMap"].forEach(k => { if (m[k] && !m[k].userData.keep) m[k].dispose(); }); m.dispose(); });
    if (o.isLight && o.dispose) o.dispose();
  });
  if (obj.parent) obj.parent.remove(obj); obj.clear();
}
