// 同一個畫面，用好幾種視窗大小各照一張（只開一個瀏覽器，照完就關）。大小的清單跟 npm run ui:reach 同一份。
// 用法：node tools/dev/shot/shot_sizes.cjs "http://localhost:5501/#crate" --dir 資料夾 [--sizes p360,d1366,1100x640] [--wait 3500] [--js "先跑的一段"] [--measure "每種大小量一次，印出回傳的東西"]
// 只准 localhost。--js 可以是會等的（async）；--measure 給檔名（.js）也可以。圖存成 資料夾/大小.png
const fs = require("fs"), path = require("path");
const U = require("../../check/ui_check.cjs"), { SIZES } = require("../../check/ui_reach.cjs");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const a = process.argv.slice(2), val = (k, d) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : d; };
const code = s => (s && /\.js$/.test(s) && fs.existsSync(s) ? fs.readFileSync(s, "utf8") : s);
const sizeOf = k => SIZES[k] || (/^\d+x\d+$/.test(k) ? k.split("x").map(Number).concat(+k.split("x")[0] < 900 ? 1 : 0) : null);
async function main() {
  const url = a[0], dir = val("--dir", ""), wait = +val("--wait", 3500), js = code(val("--js", "")), measure = code(val("--measure", ""));
  if (!/^https?:\/\/(localhost|127\.0\.0\.1)[:/]/.test(url || "") || !dir) { console.error('用法：node tools/dev/shot/shot_sizes.cjs "http://localhost:5501/#crate" --dir 資料夾（只准 localhost）'); process.exit(1); }
  const names = val("--sizes", Object.keys(SIZES).join(",")).split(","), odd = names.filter(k => !sizeOf(k)); if (odd.length) { console.error("沒有這種大小：" + odd.join("、")); process.exit(1); }
  fs.mkdirSync(dir, { recursive: true }); const B = await U.openBrowser(true), u = new URL(url);
  try {
    for (const k of names) {
      const [w, h, m] = sizeOf(k); u.searchParams.set("sz", String(Date.now()));
      await B.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: !!m }); await B.send("Emulation.setTouchEmulationEnabled", { enabled: !!m, maxTouchPoints: m ? 5 : 0 });
      await B.send("Page.navigate", { url: "about:blank" }); await sleep(80); await B.send("Page.navigate", { url: u.href }); await sleep(wait);
      await B.evaluate("document.body.classList.add('orient-skip')"); await B.evaluate(U.DISMISS); await sleep(300);
      if (js) { await B.evaluate(js); await sleep(700); }
      const got = measure ? await B.evaluate(measure) : undefined, r = await B.send("Page.captureScreenshot", { format: "png" }), f = path.join(dir, k + ".png");
      fs.writeFileSync(f, Buffer.from((r.result || r).data, "base64")); console.log(`${k} ${w}×${h}${got === undefined ? "" : "　" + (typeof got === "string" ? got : JSON.stringify(got))}`);
    }
  } finally { B.close(); }
  process.exit(0);
}
main().catch(e => { console.error(e); process.exit(1); });
