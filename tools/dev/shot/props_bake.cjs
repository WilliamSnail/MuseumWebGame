// 立體的小東西先算好存成圖（去背的 webp）：寶箱展台、手電筒……遊戲只放圖，不用在玩家的手機上算（12-24）。做圖、算圖、去背、道具的圖都找這支。
// 用法：npm run dev 開著，npm run heavy -- node tools/dev/shot/props_bake.cjs [port，預設 5173] [--only 名字,名字] [--out 資料夾，預設 web/public]
//   東西寫在 props.page.js 的 MAKE（名字＝存到哪，不用副檔名）：回傳 { obj, cam, w, h, layers }；材料用立體材料庫（docs/素材/立體材質.md）。
//   layers：分幾層存（寶箱要分「後面」「前面」，佩佩夾在中間）；同壹個鏡頭、同壹個大小，疊起來剛好對上。
const fs = require("fs"), path = require("path"), U = require("../../check/ui_check.cjs");
const A = process.argv.slice(2), opt = k => (A.includes("--" + k) ? A[A.indexOf("--" + k) + 1] : null), PORT = A.find(x => /^\d+$/.test(x)) || 5173, wait = ms => new Promise(r => setTimeout(r, ms));
const OUT = path.resolve(opt("out") || path.join(__dirname, "..", "..", "..", "web", "public")), only = opt("only") ? opt("only").split(",") : null;
(async () => {
  const B = await U.openBrowser(true);
  try {
    await B.send("Page.navigate", { url: `http://localhost:${PORT}/?mock#lobby` }); await wait(5000);
    const out = JSON.parse(await B.evaluate(`(${fs.readFileSync(path.join(__dirname, "props.page.js"), "utf8").replace(/^\/\/.*\n/gm, "")})(${JSON.stringify(only)})`));
    for (const [k, b64] of Object.entries(out)) { const f = path.join(OUT, k + ".webp"), buf = Buffer.from(b64, "base64"); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, buf); console.log(k + ".webp", Math.round(buf.length / 1024) + " KB"); }
  } finally { B.close(); }
})().catch(e => { console.log("壞：" + e.message); process.exit(1); });
