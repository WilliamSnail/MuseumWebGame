// 立體材料庫的圖先算好存成檔（web/public/gl/），遊戲只讀圖，不用每個人的手機自己算壹秒（翊文 12-23：「先顯示平面一秒，然後才變成立體的」）。
// 用法：npm run dev 開著，node tools/dev/shot/mats_bake.cjs [port，預設 5173] [--only 名字,名字]。改了下面的花紋、升級 three.js 就重跑，再跑 mats_sheet.cjs 重照樣本。
//   花紋：下面的 draw，名字＝檔名，在 gl_mats.js 的 MATS 用。room.png：房間的反光（六面、五層模糊拼成壹張，亮度開三次方根存），gl_mats.js 的 roomLight 還原。
//   反光是照這壹版 three.js 的格式存的，版本記在 web/public/gl/three.txt，test/web/gl_mats.test.cjs 會對。
const fs = require("fs"), path = require("path"), U = require("../../check/ui_check.cjs");
const OUT = path.join(__dirname, "..", "..", "..", "web", "public", "gl"), PORT = process.argv.slice(2).find(x => /^\d+$/.test(x)) || 5173, wait = ms => new Promise(r => setTimeout(r, ms));
const only = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1].split(",") : null;

// 在頁面裡跑的：借遊戲自己的 three.js
const page = async () => {
const { canvasOf, seeded, glOverlay } = await import("/src/fx/gl_stage.js"), T = await import(/from "([^"]*\/deps\/three\.js[^"]*)"/.exec(await (await fetch("/src/fx/gl_stage.js")).text())[1]);
// ---------- 花紋 ----------
const mix = (a, b, t) => a + (b - a) * t, step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// 接得起來的雜訊：cells 是壹邊幾格，x、y 是 0～1
function noise(cells, seed) {
  const r = seeded(seed), v = Float32Array.from({ length: cells * cells }, r), at = (i, j) => v[((j % cells) + cells) % cells * cells + ((i % cells) + cells) % cells];
  return (x, y) => { const a = x * cells, b = y * cells, i = Math.floor(a), j = Math.floor(b), u = step(0, 1, a - i), w = step(0, 1, b - j); return mix(mix(at(i, j), at(i + 1, j), u), mix(at(i, j + 1), at(i + 1, j + 1), u), w); };
}
// 細胞狀的紋（皮革）：離最近兩顆點的距離差，靠近 0 就是皺摺
function cells(n, seed) {
  const r = seeded(seed), px = Float32Array.from({ length: n * n }, r), py = Float32Array.from({ length: n * n }, r);
  return (x, y) => { const a = x * n, b = y * n, i = Math.floor(a), j = Math.floor(b); let d1 = 9, d2 = 9; for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const k = ((j + q + n) % n) * n + (i + p + n) % n, d = Math.hypot(i + p + px[k] - a, j + q + py[k] - b); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; } return d2 - d1; };
}
// 壹點壹點算出來的圖：fn(x, y) 回 0～255 的灰，或 [紅, 綠, 藍]
const pixels = (w, h, fn) => canvasOf(w, h, g => { const im = g.createImageData(w, h), d = im.data; for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++, k += 4) { const c = fn(x / w, y / h); if (typeof c === "number") d[k] = d[k + 1] = d[k + 2] = c; else { d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; } d[k + 3] = 255; } g.putImageData(im, 0, 0); });
// 短短的毛：桌布、地毯
const fibers = (seed, n, len, base, lo, hi) => canvasOf(512, 512, g => { const r = seeded(seed); g.fillStyle = base; g.fillRect(0, 0, 512, 512); g.lineWidth = 1; for (let i = 0; i < n; i++) { const x = r() * 512, y = r() * 512, a = r() * 6.28, l = len * (0.5 + r()); g.strokeStyle = r() < 0.5 ? lo : hi; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.6, y + Math.sin(a) * l * 0.6, x + Math.cos(a + 0.7) * l, y + Math.sin(a + 0.7) * l); g.stroke(); } });
const suits = c => { const g = c.getContext("2d"); g.textAlign = "center"; g.textBaseline = "middle"; g.font = "92px serif"; ["♠", "♥", "♣", "♦"].forEach((s, i) => { g.fillStyle = i % 2 ? "#ffffff12" : "#00000012"; g.fillText(s + "\ufe0e", 128 + (i % 2) * 256, 128 + (i >> 1) * 256); }); return c; };
function grain() { // 木頭：每片板子壹組年輪，加上順著木紋的細孔
  const warp = noise(4, 21), fine = noise(32, 22), tone = noise(3, 23), c = pixels(512, 512, (x, y) => { const p = Math.floor(y * 3), ly = y * 3 - p, off = p * 0.37, w = warp(x + off, y) * 1.5 + warp(x * 2 + off, y * 2 + 0.3) * 0.3, ring = Math.abs(((ly * 9 + w) % 1) * 2 - 1), k = mix(0.8, 1, step(0, 1, ring)) * (0.8 + 0.2 * fine(x * 0.125, y * 4)) * (0.84 + 0.2 * tone(x + off, y)) * [1, 0.92, 1.05][p] * (ly < 0.012 || ly > 0.988 ? 0.35 : 1); return [k * 214, k * 160, k * 108]; });
  const g = c.getContext("2d"), r = seeded(24); for (let i = 0; i < 1500; i++) { const x = r() * 512, y = r() * 512, l = 8 + r() * 46; g.strokeStyle = i % 4 ? "#2a120630" : "#ffe2b01c"; g.lineWidth = 0.5 + r() * 0.8; g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y + (r() - 0.5) * 2); g.stroke(); } return c;
}
const hide = () => { const a = cells(26, 31), b = cells(58, 32), n = noise(8, 33); return pixels(512, 512, (x, y) => (0.5 + 0.38 * step(0.02, 0.3, a(x, y)) + 0.12 * step(0, 0.35, b(x, y)) - 0.12 * n(x, y)) * 255); };
const draw = {
  "hide": hide,
  "hide-tone": () => { const n = noise(6, 34), a = cells(26, 31); return pixels(256, 256, (x, y) => (0.74 + 0.16 * n(x, y) + 0.1 * step(0.02, 0.25, a(x, y))) * 255); },
  "fiber": () => fibers(41, 26000, 7, "#808080", "#50505070", "#c8c8c870"),
  "fiber-tone": () => fibers(42, 15000, 6, "#dcdcdc", "#a8a8a840", "#ffffff44"),
  "fiber-suits": () => suits(fibers(42, 15000, 6, "#dcdcdc", "#a8a8a840", "#ffffff44")),
  "grain": grain,
  "brush": () => { const r = noise(128, 51), q = noise(12, 52); return pixels(256, 256, (x, y) => (0.5 + 0.3 * r(x * 0.06, y) + 0.2 * q(x, y)) * 255); },
  "speck": () => { const n = noise(90, 61); return pixels(256, 256, (x, y) => (0.6 + 0.4 * n(x, y)) * 255); },
  "weave": () => pixels(128, 128, (x, y) => (0.6 + 0.2 * Math.sin(x * 6.2832 * 32) + 0.2 * Math.sin(y * 6.2832 * 32)) * 255),
  "glaze": () => { const n = noise(7, 81), f = noise(60, 82); return pixels(256, 256, (x, y) => (0.84 + 0.12 * n(x, y) + 0.04 * f(x, y)) * 255); },
  "pile": () => fibers(71, 30000, 4, "#707070", "#30303090", "#d0d0d080"),
  "pile-tone": () => { const n = noise(5, 72); return pixels(256, 256, (x, y) => (0.7 + 0.3 * n(x, y)) * 255); },
};
// ---------- 房間的反光：暗暗的房間、天花板三盞暖燈、旁邊壹扇窗 ----------
function room() {
  const { Scene, BoxGeometry, MeshBasicMaterial, Mesh, BackSide } = T, ren = glOverlay().ren, gl = ren.getContext();
  const sc = new Scene(), box = new BoxGeometry(1, 1, 1), put = (color, k, x, y, z, w, h, d, side) => { const m = new MeshBasicMaterial({ color }); m.color.multiplyScalar(k); if (side) m.side = side; const o = new Mesh(box, m); o.position.set(x, y, z); o.scale.set(w, h, d); sc.add(o); };
  put("#3a2418", 0.9, 0, 0, 0, 20, 20, 20, BackSide); put("#5a2c20", 0.8, 0, 0, -9.5, 19, 19, 0.5); [-5, 0, 5].forEach(x => put("#ffe0b0", 9, x, 3, 9, 2.4, 1.2, 0.2)); put("#ffd9a0", 3, 0, -5, 9, 9, 0.7, 0.2); put("#9fc4ff", 1.6, -9.4, 1, 2, 0.2, 5, 5);
  const pm = new T.PMREMGenerator(ren), t = pm.fromScene(sc, 0.03).texture, tex = ren.properties.get(t).__webglTexture, fb = gl.createFramebuffer(), g = document.createElement("canvas").getContext("2d"); g.canvas.width = 768; g.canvas.height = 248;
  if (t.mipmaps.length !== 6 || t.mipmaps[0].width !== 256) throw new Error("three.js 的反光格式變了：" + JSON.stringify(t.mipmaps)); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  // 第 0 層（像鏡子，沒有材料用得到）不存。左右鏡射、左右兩面對調：three.js 讀自己畫的跟讀別人給的六面圖，左右相反
  for (let lv = 1, y0 = 0; lv < 6; lv++) {
    const n = 256 >> lv, im = g.createImageData(n, n), px = new Float32Array(n * n * 4);
    for (let f = 0; f < 6; f++) {
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, tex, lv); gl.readPixels(0, 0, n, n, gl.RGBA, gl.FLOAT, px);
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const a = (y * n + x) * 4, b = (y * n + n - 1 - x) * 4; for (let c = 0; c < 3; c++) im.data[a + c] = Math.round(Math.cbrt(Math.min(1, px[b + c] / 10)) * 255); im.data[a + 3] = 255; }
      g.putImageData(im, (f < 2 ? 1 - f : f) * n, y0);
    }
    y0 += n;
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); ren.resetState(); pm.dispose(); return g.canvas;
}
const out = {}, blob = async (c, q) => new Promise(ok => c.toBlob(b => { const r = new FileReader(); r.onload = () => ok(r.result.split(",")[1]); r.readAsDataURL(b); }, q == null ? "image/png" : "image/webp", q));
for (const k in draw) out[k] = await blob(draw[k](), 0.8);
out.room = await blob(room(), null); return JSON.stringify({ out, three: T.REVISION });
};
{ const h = require("../heavy.cjs"); h.low(); h.waitTurn("算立體材料"); }
(async () => {
  const B = await U.openBrowser(true);
  try {
    await B.send("Page.navigate", { url: `http://localhost:${PORT}/?mock#lobby` }); await wait(5000);
    const r = JSON.parse(await B.evaluate(`(${page})()`)); fs.mkdirSync(OUT, { recursive: true }); let sum = 0;
    for (const [k, b64] of Object.entries(r.out)) { if (only && !only.includes(k)) continue; const f = path.join(OUT, k + (k === "room" ? ".png" : ".webp")), buf = Buffer.from(b64, "base64"); fs.writeFileSync(f, buf); sum += buf.length; console.log(path.basename(f), Math.round(buf.length / 1024) + " KB"); }
    fs.writeFileSync(path.join(OUT, "three.txt"), r.three + "\n"); console.log("合計 " + Math.round(sum / 1024) + " KB，three.js " + r.three);
  } finally { B.close(); }
})().catch(e => { console.log("壞：" + e.message); process.exit(1); });
