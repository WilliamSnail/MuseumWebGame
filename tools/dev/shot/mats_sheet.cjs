// 照立體材料庫（web/src/fx/gl_mats.js）的樣本圖：每種材料壹顆球加壹塊板子，存成 docs/素材/立體材質.webp。
// 用法：npm run dev 開著，node tools/dev/shot/mats_sheet.cjs [port，預設 5173]。加了材料、調了材料就重照。
const fs = require("fs"), path = require("path"), U = require("../../check/ui_check.cjs");
const OUT = path.join(__dirname, "..", "..", "..", "docs", "素材", "立體材質.webp"), PORT = process.argv[2] || 5173, wait = ms => new Promise(r => setTimeout(r, ms));
// 在頁面裡跑的：借遊戲自己的 three.js 和材料庫
const page = async () => {
  const [S, M] = await Promise.all([import("/src/fx/gl_stage.js"), import("/src/fx/gl_mats.js").then(m => m.matsReady().then(() => m))]), T = await import(/from "([^"]*\/deps\/three\.js[^"]*)"/.exec(await (await fetch("/src/fx/gl_stage.js")).text())[1]); // 跟遊戲用同壹份 three
  const st = S.glOverlay(), ids = Object.keys(M.MATS), COL = 3, W = 960, CH = 250, H = Math.ceil(ids.length / COL) * CH, sc = new T.Scene(), cam = new T.OrthographicCamera(-W / 2, W / 2, H / 2, -H / 2, 1, 2000), sun = new T.DirectionalLight("#fff0cf", 2.2);
  cam.position.set(0, 0, 900); sun.position.set(-300, 500, 700); sc.background = new T.Color("#241814"); sc.environment = M.roomLight(); sc.environmentIntensity = 0.6; sc.add(sun, new T.AmbientLight("#ffe6c4", 0.7));
  ids.forEach((id, i) => { const x = (i % COL - (COL - 1) / 2) * W / COL, y = H / 2 - (Math.floor(i / COL) + 0.44) * CH, ball = new T.Mesh(new T.SphereGeometry(70, 64, 40), M.mat(id, { repeat: [3, 1.5] })), slab = new T.Mesh(new T.BoxGeometry(120, 150, 12), M.mat(id)); ball.position.set(x - 62, y, 40); slab.position.set(x + 76, y, 0); slab.rotation.y = -0.35; sc.add(ball, slab); });
  st.size(W, H); st.ren.clear(); st.ren.render(sc, cam); const c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d"); g.drawImage(st.canvas, 0, 0, W, H); g.textAlign = "center"; g.fillStyle = "#ffe9bd";
  ids.forEach((id, i) => { const x = (i % COL + 0.5) * W / COL, y = (Math.floor(i / COL) + 1) * CH - 20; g.font = "700 20px serif"; g.fillText(id + "　" + M.MATS[id].name, x, y); }); return c.toDataURL("image/webp", 0.86);
};
(async () => {
  const B = await U.openBrowser(true, ["--enable-unsafe-swiftshader"]);
  try {
    await B.send("Page.navigate", { url: `http://localhost:${PORT}/?mock#lobby` }); await wait(5000);
    const r = await B.evaluate(`(${page})()`); if (!/^data:image\/webp/.test(r || "")) throw new Error("沒照到：" + String(r).slice(0, 200));
    fs.writeFileSync(OUT, Buffer.from(r.split(",")[1], "base64")); console.log("照好了：" + path.relative(process.cwd(), OUT) + " " + Math.round(fs.statSync(OUT).size / 1024) + " KB");
  } finally { B.close(); }
})().catch(e => { console.log("壞：" + e.message); process.exit(1); });
