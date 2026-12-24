// 量每頂帽子實際佔多大，寫進 web/src/core/hat_fit.js（手作坊的格子照這個縮，每頂看起來才壹樣大）。加新帽子、改帽子的畫法就重跑：node tools/assets/hat_fit.cjs
//   佔多大＝外面繃壹圈橡皮筋圍起來的面積（項鍊中間是空的，照顏料算會被放得太大）。深淺也在這裡量：淺色的在米色紙上要加深色的邊。
const fs = require("fs"), path = require("path"), { pathToFileURL } = require("url"), U = require("../check/ui_check.cjs"), ROOT = path.join(__dirname, "..", ".."), OUT = path.join(ROOT, "web/src/core/hat_fit.js"), load = p => import(pathToFileURL(path.join(ROOT, p)).href);
const S = 600, V = 200; // 量的時候畫多大、對應圖上幾單位

// 在頁面裡跑：回傳 [左, 上, 右, 下, 佔的面積, 是不是淺色]，都用圖上的單位；底邊中間是 0，上面是負的
const measure = async (list, S, V) => {
  const out = {};
  for (const [name, svg] of list) {
    const im = new Image(); im.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg); await im.decode();
    const c = document.createElement("canvas"); c.width = c.height = S; const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(im, 0, 0, S, S);
    const d = g.getImageData(0, 0, S, S).data, pts = []; let sum = 0, n = 0;
    for (let y = 0; y < S; y++) { let a = -1, b = -1; for (let x = 0; x < S; x++) { const i = (y * S + x) * 4; if (d[i + 3] < 110) continue; if (a < 0) a = x; b = x; sum += (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255; n++; } if (a >= 0) pts.push([a, y], [b + 1, y], [a, y + 1], [b + 1, y + 1]); }
    pts.sort((p, q) => p[0] - q[0] || p[1] - q[1]); const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const half = l => { const h = []; for (const p of l) { while (h.length > 1 && cross(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); } h.pop(); return h; }, hull = half(pts).concat(half(pts.slice().reverse()));
    const area = Math.abs(hull.reduce((s, p, i) => { const q = hull[(i + 1) % hull.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2, k = V / S, xs = hull.map(p => p[0]), ys = hull.map(p => p[1]), r = v => Math.round(v * 10) / 10;
    out[name] = [r(Math.min(...xs) * k - 100), r(Math.min(...ys) * k - 120), r(Math.max(...xs) * k - 100), r(Math.max(...ys) * k - 120), Math.round(area * k * k), sum / n > 0.72 ? 1 : 0];
  }
  return JSON.stringify(out);
};

(async () => {
  const { ART } = await load("web/src/core/art.js"), { hatSig } = await load("web/src/core/hat_fit.js"), names = Object.keys(ART.parts.HATS).filter(n => n !== "沒有");
  const list = names.map(n => [n, `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 ${V} ${V}">${ART.hatOnly(n, 120)}</svg>`]), B = await U.openBrowser(true, []);
  try {
    await B.send("Page.navigate", { url: "about:blank" }); await new Promise(r => setTimeout(r, 300));
    const fit = JSON.parse(await B.evaluate(`(${measure})(${JSON.stringify(list)}, ${S}, ${V})`)), src = fs.readFileSync(OUT, "utf8"), at = src.indexOf("export const HAT_FIT");
    fs.writeFileSync(OUT, src.slice(0, at) + "export const HAT_FIT = {\n" + names.map(n => `  ${n}: ${JSON.stringify([...fit[n], hatSig(ART.hatOnly(n, 120))])},`).join("\n") + "\n};\n"); console.log(`量好了：${names.length} 頂 → web/src/core/hat_fit.js`);
  } finally { B.close(); }
})().catch(e => { console.log("壞：" + e.message); process.exit(1); });
