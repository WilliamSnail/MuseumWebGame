// 立體畫面的測試共用：網頁元件和顯示卡是假的，時間自己往前推；three.js 和要測的那支程式是真的跑（餐車、星盤鎖和銅門）
const { registerHooks } = require("node:module");
class El {
  constructor(tag, w = 0, h = 0) { Object.assign(this, { nodeType: 1, style: {}, tag, clientWidth: w, clientHeight: h, kids: [], parentNode: null, cls: new Set(), said: [] }); }
  get classList() { return { add: c => this.cls.add(c), remove: c => this.cls.delete(c) }; } get isConnected() { return !!this.parentNode; }
  prepend(...l) { l.reverse().forEach(x => { x.remove(); x.parentNode = this; this.kids.unshift(x); }); } append(...l) { l.forEach(x => { if (x && x.remove) { x.remove(); x.parentNode = this; } this.kids.push(x); }); } replaceChildren(...l) { this.kids = []; this.append(...l); } setAttribute(k, v) { this[k === "class" ? "className" : k] = v; } remove() { if (this.parentNode) this.parentNode.kids = this.parentNode.kids.filter(x => x !== this); this.parentNode = null; }
  getContext() { const el = this; return new Proxy({}, { get: (_, k) => k === "fillText" ? t => el.said.push(t) : k === "fillRect" ? () => { el.said = []; } : /Gradient$/.test(k) ? () => ({ addColorStop() {} }) : k === "getImageData" ? (x, y, w, hi) => ({ data: new Uint8ClampedArray(w * hi * 4).fill(255) }) : k === "measureText" ? () => ({ width: 10 }) : () => {}, set: () => true }); }
}
const canvases = [], doc = { hidden: false, on: {}, createElement: t => { const e = new El(t); if (t === "canvas") canvases.push(e); return e; }, createTextNode: t => ({ nodeType: 3, data: t }), addEventListener(k, f) { this.on[k] = f; }, removeEventListener(k) { delete this.on[k]; }, documentElement: { classList: { contains: () => false }, dataset: {} } };
const F = { jobs: [], gpu: true, still: false, now: 0, pictures: false }; // jobs 還在演的、gpu 有沒有顯示卡、still 動畫減量、now 過了幾秒、pictures 圖讀不讀得到
const stage = { canvas: new El("canvas"), ren: { info: { memory: {} }, render(s) { this.scene = s; }, compileAsync: async () => {}, initTexture() {} }, view: null, w: 0, h: 0, lost: false, size(w, h) { stage.w = w; stage.h = h; }, kick() {}, stopJobs() { F.jobs.forEach(j => j.done()); F.jobs = []; }, run: (sec, fn) => new Promise(done => F.jobs.push({ sec, fn, done, t: 0 })) };
Object.assign(globalThis, { fakeStage: () => stage, fakeGpu: () => F.gpu, fakeStill: () => F.still, fetch: async () => ({ ok: false }), Image: class { set src(_) { queueMicrotask(() => (F.pictures ? this.onload() : this.onerror())); } }, ResizeObserver: class { constructor(fn) { this.fn = fn; } observe(el) { (el.eyes = el.eyes || []).push(this.fn); } unobserve() {} disconnect() {} } });
registerHooks({ load(url, ctx, next) { const r = next(url, ctx), end = f => url.endsWith(f); if (!/\/web\/src\//.test(url)) return r; let s = String(r.source).replaceAll("import.meta.env.BASE_URL", '"/"');
  if (end("/fx/gl_stage.js")) s = s.replace('newStage("table")', "globalThis.fakeStage()"); if (end("/fx/gl_ok.js")) s = s.replace(/export const gpuOk = .*/, "export const gpuOk = () => globalThis.fakeGpu();"); if (end("/core/ui_dom.js")) s = s.replace(/export const stillMotion = .*/, "export const stillMotion = () => globalThis.fakeStill();"); return { ...r, source: s }; } });
const breathe = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
// 往前推幾秒
const pass = async sec => { for (let left = sec; left > 1e-6; left -= 0.02) { F.now += 0.02; for (const j of [...F.jobs]) { j.t = Math.min(1, j.t + 0.02 / j.sec); j.fn(j.t, j.t); if (j.t >= 1) { F.jobs = F.jobs.filter(x => x !== j); j.done(); } } await breathe(); } };
module.exports = { El, F, breathe, canvases, doc, pass, stage };
