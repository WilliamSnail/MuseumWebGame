// 拍小圖：布包和裡面的東西，照立體的樣子拍成 256×256 去背的 webp（背包、按鈕、平面模式用），平面的跟立體的才會是同一個樣子。
//   先開本機網頁：npm run dev -- --port 5399
//   node tools/dev/shot/things_shot.cjs 5399               全部拍，放進 web/public/cellar_board/prop-名字.webp
//   node tools/dev/shot/things_shot.cjs 5399 bundle 出圖資料夾   只拍一樣，放別的地方（先看看再換）
// 造型在 web/src/fx/things_3d.js、bundle_3d.js。改了造型就重拍一次。
const fs = require("fs"), path = require("path"), { openBrowser } = require("../../check/ui_check.cjs");
const ROOT = path.join(__dirname, "..", "..", ".."), [, , port = "5399", only, out = path.join(ROOT, "web/public/cellar_board")] = process.argv, sleep = t => new Promise(r => setTimeout(r, t)), N = 256;
// 畫一次、讀回來、切掉四周空的、縮成正方形
const grab = `(() => { const s = __bundle.st; s.ren.clear(); s.view.draw(s.ren); const S = innerWidth, c = Object.assign(document.createElement("canvas"), { width: S, height: S }), g = c.getContext("2d"); g.drawImage(s.canvas, 0, 0, S, S); const d = g.getImageData(0, 0, S, S).data; let a = S, b = 0, e = S, f = 0; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (d[(y * S + x) * 4 + 3] > 200) { a = Math.min(a, x); b = Math.max(b, x); e = Math.min(e, y); f = Math.max(f, y); } const n = Math.max(b - a, f - e) * 1.05, o = Object.assign(document.createElement("canvas"), { width: ${N}, height: ${N} }), k = o.getContext("2d"); k.imageSmoothingQuality = "high"; k.drawImage(c, (a + b - n) / 2, (e + f - n) / 2, n, n, 0, 0, ${N}, ${N}); return o.toDataURL("image/webp", 0.88).split(",")[1]; })()`;
(async () => {
  const { THINGS } = await import("../../../web/src/fx/things_3d.js"), B = await openBrowser(true);
  try {
    await B.send("Emulation.setDeviceMetricsOverride", { width: 1000, height: 1000, deviceScaleFactor: 1, mobile: false });
    for (const id of ["bundle", ...THINGS].filter(x => !only || x === only)) {
      await B.send("Page.navigate", { url: `http://localhost:${port}/?mock&t=${Date.now()}#bundle:${id === "bundle" ? THINGS[0] : id}` }); let ok = false;
      for (let i = 0; i < 150 && !ok; i++) { await sleep(200); ok = await B.evaluate("!!window.__bundle"); } if (!ok) throw new Error(id + "：立體的沒有開起來（本機網頁開了嗎？）");
      await sleep(1500); await B.evaluate(id === "bundle" ? "__bundle.hold(0)" : "__bundle.solo()"); await sleep(200);
      const b = Buffer.from(await B.evaluate(grab), "base64"), f = path.join(out, `prop-${id}.webp`); fs.writeFileSync(f, b); console.log(f, Math.round(b.length / 1024) + " KB");
    }
  } finally { B.close(); }
})().catch(e => { console.error(e.message); process.exit(1); });
