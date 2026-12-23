// 帽子總覽圖：每頂帽子 × 每種姿勢，再加兩排縮到館友證小圖大小（64、48）的，照成一張 PNG（新帽子畫好先看這張）
//   node tools/assets/hat_sheet.cjs                        預設照做到一件事就送的那幾頂（limited: "deed"）
//   node tools/assets/hat_sheet.cjs 紳士帽 毛帽 --out a.png   指定哪幾頂；--all 全部帽子
//   --color 白　青蛙的顏色（預設綠）。沒給 --out 就放暫存資料夾，會印出路徑。
// 畫法直接讀 web/src/core/art.js。每一格用 <img> 畫（跟地下的立體棋盤一樣），超出框的地方看得出被切掉。
const fs = require("fs"), path = require("path"), os = require("os");
const { pathToFileURL } = require("url");
const U = require("../check/ui_check.cjs");
const load = p => import(pathToFileURL(path.join(__dirname, "..", "..", p)).href);
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function main(args) {
  const val = k => (args.includes(k) ? args[args.indexOf(k) + 1] : null);
  const picked = args.filter((a, i) => !a.startsWith("--") && !["--out", "--color"].includes(args[i - 1]));
  const { ART } = await load("web/src/core/art.js"), { PEPE_PARTS } = await load("shared/core/config.js");
  const opts = n => PEPE_PARTS.find(p => p.name === n).options, poses = opts("姿勢").map(o => o.name);
  const hats = picked.length ? picked : opts("帽子").filter(o => args.includes("--all") ? o.name !== "沒有" : o.limited === "deed").map(o => o.name);
  const missing = hats.filter(n => !ART.parts.HATS[n]);
  if (!hats.length || missing.length) throw new Error(`沒有這頂帽子的畫法：${missing.join("、") || "（一頂都沒選到）"}`);
  const out = path.resolve(val("--out") || path.join(os.tmpdir(), `hat_sheet_${Date.now()}.png`));
  const img = (pick, size) => `<img width="${size}" height="${size}" src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(ART.frog(Object.assign({ 顏色: val("--color") || "綠" }, pick), { noBg: true }))}">`;
  const W = 150 + poses.length * 208;
  const rows = [`<tr><th></th>${poses.map(p => `<th>${p}</th>`).join("")}</tr>`].concat(hats.map(h => `<tr><th>${h}</th>${poses.map(p => `<td>${img({ 帽子: h, 姿勢: p }, 200)}</td>`).join("")}</tr>`));
  const small = [64, 48].map(n => `<p><b>${n}</b>${hats.map(h => `<span>${img({ 帽子: h }, n)}</span>`).join("")}</p>`).join("");
  const html = `<style>body{margin:0;padding:8px;background:#f3ead6;font:15px sans-serif;width:${W - 16}px}table{border-collapse:separate;border-spacing:4px}td{border:1px solid #c9b98f;padding:0;line-height:0;width:200px;height:200px}th{font-size:15px}p{display:flex;gap:10px;align-items:center;margin:10px 0}p b{width:130px;text-align:center}p span{line-height:0;border:1px solid #c9b98f;background:#fff}</style><table>${rows.join("")}</table>${small}`;
  const B = await U.openBrowser(true, []);
  try {
    await B.send("Emulation.setDeviceMetricsOverride", { width: W, height: 800, deviceScaleFactor: 1, mobile: false });
    await B.send("Page.navigate", { url: "about:blank" }); await sleep(200);
    const bad = await B.evaluate(`(async()=>{document.open();document.write(${JSON.stringify(html)});document.close();const r=await Promise.allSettled([...document.images].map(i=>i.decode()));return r.filter(x=>x.status!=="fulfilled").length})()`);
    const h = await B.evaluate("Math.ceil(document.body.getBoundingClientRect().height)");
    const r = await B.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true, clip: { x: 0, y: 0, width: W, height: h, scale: 1 } });
    fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, Buffer.from((r.result || r).data, "base64"));
    console.log(`${out}　${hats.length} 頂 × ${poses.length} 種姿勢${bad ? `　畫不出來的圖 ${bad} 張` : ""}`);
    if (bad) process.exitCode = 1;
  } finally { B.close(); }
}
if (require.main === module) main(process.argv.slice(2)).catch(e => { console.error(e.message); process.exit(1); });
