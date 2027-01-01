// 照圖、截圖：無頭瀏覽器把畫面照成 PNG，電腦、手機、好幾種大小一次照完（12-23 把 shot、shot_phone、shot_sizes 合成這一支）
//   npm run shot -- "http://localhost:5287/#lobby"                       照規定要看的四種：電腦 1707×850、1366×650，手機 375×740、360×640
//   npm run shot -- "…#lobby" --size p375,d1366,800x1000                 要哪幾種：名字跟 npm run ui:reach 同一份（p＝手機、t＝平板、d＝電腦），或寫 寬x高；all＝全部 16 種
//   npm run shot -- "…#lobby" --out 資料夾                               圖存成 資料夾/大小.png；只照一種時可以直接給 檔名.png。沒給就放暫存資料夾，會印出路徑
//   --js "document.querySelector('.tb-menu').click()"   照之前先跑一段（可以給好幾次，照順序；檔名 .js 也行；可以 await）
//   --measure "一段 JS"   每種大小量一次，印出回傳的東西。--full 照整頁（連捲不到的）。--wait 毫秒（預設 4000）。--chrome-arg 加瀏覽器的啟動參數
//   --film "按下去的 JS" [--sec 3] [--clip ".altar"] [--frames 16]   動畫連拍：按下去以後連照幾秒，拼成一張格子圖（每格寫第幾秒）；頁面有錯會印出來。立體的（three.js）會自動開 WebGL
//   --join 800   照完再把每種大小並排成壹張（拼圖、對照，高 800），存成 資料夾/並排.png。已經有的圖：npm run shot -- --join 800 舊.png 新.png --out 前後.png
//   --cpu 4  量之前把 CPU 放慢 4 倍（配 --measure）
//   --igpu 在 Homelab-testbed 用內顯畫（拍得出立體桌）。--serve 自己開網頁，網址只寫 ?…#畫面，& 寫成 ~
// 一次三種大小以上、或 --film 會排隊（heavy.cjs）
// 寬 900 以下模擬觸控手機，以上照電腦。只准 localhost。要登入才看得到的用同資料夾的 shot_login.cjs（它也是叫這支）。
const fs = require("fs"), path = require("path"), os = require("os");
const U = require("../../check/ui_check.cjs"), { SIZES, turned } = require("../../check/ui_reach.cjs"), { askWeb } = require("../web_idle.cjs");
const sleep = ms => new Promise(r => setTimeout(r, ms)), DEFAULT = "d1707,d1366,p375,p360";
function parseSizes(s) {
  const list = String(s || DEFAULT).split(",").map(x => x.trim()).filter(Boolean);
  return (list[0] === "all" ? Object.keys(SIZES) : list).map(x => {
    const m = /^(\d{3,4})x(\d{3,4})$/.exec(x), z = SIZES[x] || (m && [+m[1], +m[2], +m[1] < 900 ? 1 : 0]);
    if (!z) throw new Error(`大小要寫成 寬x高（例如 812x375）或名字（${Object.keys(SIZES).join("、")}），收到「${x}」`);
    return { name: x, w: z[0], h: z[1], phone: !!z[2] };
  });
}
function localOnly(url) {
  let u; try { u = new URL(url); } catch { throw new Error(`網址看不懂：${url}`); }
  if (!["localhost", "127.0.0.1"].includes(u.hostname)) throw new Error("只照 localhost 的畫面（正式站不碰）");
  return u.href;
}
// 存到哪：給 .png 而且只照一種 → 就是那個檔；不然是資料夾
function outPath(out, s, many) { if (out && /\.png$/i.test(out)) { if (many) throw new Error("照好幾種大小時，--out 要給資料夾"); return path.resolve(out); } return path.join(path.resolve(out || path.join(os.tmpdir(), "shot_out")), s.name + ".png"); }
// 動畫連拍：能照多快就照多快，再平均挑幾張拼起來
async function filmSheet(B, s, js, { sec, clip, frames, file }) {
  await B.evaluate("window.__errs=[];addEventListener('error',e=>__errs.push(e.message));addEventListener('unhandledrejection',e=>__errs.push(String(e.reason)))");
  const box = await B.evaluate(`(()=>{const e=${clip ? `document.querySelector(${JSON.stringify(clip)})` : "null"};if(!e)return null;const r=e.getBoundingClientRect();return{x:Math.max(0,r.left),y:Math.max(0,r.top),width:r.width,height:r.height}})()`), area = Object.assign(box || { x: 0, y: 0, width: s.w, height: s.h }, { scale: s.phone ? 2 : 1 }), W = area.width * area.scale;
  await B.evaluate(js + ";0"); const t0 = Date.now(), got = [];
  while (Date.now() - t0 < sec * 1000) { const at = Date.now() - t0, r = await B.send("Page.captureScreenshot", { format: "jpeg", quality: 80, clip: area }); got.push([at, (r.result || r).data]); }
  const errs = await B.evaluate("window.__errs.join('｜')"), pick = Array.from({ length: Math.min(frames, got.length) }, (_, i, a) => got[Math.round(i * (got.length - 1) / Math.max(1, Math.min(frames, got.length) - 1))]);
  const cols = Math.ceil(Math.sqrt(pick.length * area.height / area.width * 1.6)), w = Math.min(W, Math.floor(1800 / cols)), h = Math.round(area.height * w / area.width), rows = Math.ceil(pick.length / cols);
  await B.send("Emulation.setDeviceMetricsOverride", { width: cols * w, height: rows * h, deviceScaleFactor: 1, mobile: false }); await B.send("Page.navigate", { url: "about:blank" }); await sleep(150);
  await B.evaluate(`document.body.style.cssText="margin:0;background:#000;display:grid;align-content:start;grid-template-columns:repeat(${cols},${w}px)";document.body.innerHTML=${JSON.stringify(pick.map(([at, d]) => `<div style="position:relative;height:${h}px"><img src="data:image/jpeg;base64,${d}" style="width:100%;height:100%"><b style="position:absolute;left:4px;top:2px;font:14px sans-serif;color:#fff;text-shadow:0 0 3px #000">${(at / 1000).toFixed(1)}</b></div>`).join(""))};Promise.all([...document.images].map(i=>i.decode())).then(()=>1)`);
  const r = await B.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true, clip: { x: 0, y: 0, width: cols * w, height: rows * h, scale: 1 } }); fs.writeFileSync(file, Buffer.from((r.result || r).data, "base64")); return `照了 ${got.length} 張${errs ? `　頁面有錯：${errs}` : ""}`;
}
// 並排：幾張圖縮成一樣高，左到右拼成一張
async function joinSheet(B, files, high, file) {
  const pics = files.map(f => { const b = fs.readFileSync(f); if (b.toString("latin1", 1, 4) !== "PNG") throw new Error(`只能並排 PNG：${f}`); return { w: Math.round(b.readUInt32BE(16) * high / b.readUInt32BE(20)), d: b.toString("base64") }; }), wide = pics.reduce((a, p) => a + p.w + 12, -12);
  await B.send("Emulation.setDeviceMetricsOverride", { width: wide, height: high, deviceScaleFactor: 1, mobile: false }); await B.send("Page.navigate", { url: "about:blank" }); await sleep(150);
  await B.evaluate(`document.body.style.cssText="margin:0;background:#000;display:flex;gap:12px"`);
  for (const p of pics) await B.evaluate(`(async()=>{const i=new Image();i.style.cssText="flex:none;width:${p.w}px;height:${high}px";i.src="data:image/png;base64,${p.d}";await i.decode();document.body.append(i)})()`);
  await sleep(100); const r = await B.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true, clip: { x: 0, y: 0, width: wide, height: high, scale: 1 } });
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, Buffer.from((r.result || r).data, "base64")); console.log(`並排：${file}`);
}
const code = s => (/\.js$/.test(s) && fs.existsSync(s) ? fs.readFileSync(s, "utf8") : s);

async function main(args) {
  const val = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; }, all = k => args.flatMap((a, i) => (a === k ? [args[i + 1]] : [])), used = new Set(args.flatMap((a, i) => (/^--(size|sizes|out|dir|js|measure|wait|chrome-arg|film|sec|clip|frames|join|cpu)$/.test(a) ? [i, i + 1] : [])));
  const free = args.filter((a, i) => !used.has(i) && !a.startsWith("--")), high = +(val("--join") || 0), target = free[0]; if (args.includes("--join") && !(high >= 100)) throw new Error("--join 後面要寫高度，例如 --join 800");
  if (high && free.length && free.every(a => /\.png$/i.test(a))) { const B = await U.openBrowser(true, []); try { await joinSheet(B, free, high, path.resolve(val("--out") || path.join(os.tmpdir(), "shot_out", "並排.png"))); } finally { B.close(); } return; }
  if (!target) throw new Error('用法：npm run shot -- "http://localhost:5287/#lobby" [--size p375,d1366] [--out 資料夾]');
  const srv = args.includes("--serve") ? await U.startServer(await U.freePort()) : null; // --serve：自己開網頁，網址只寫 ?…#畫面，& 寫成 ~（npm run box 的參數不能有 &）
  const url = new URL(localOnly(srv ? `${srv.url}/${target.replace(/~/g, "&")}` : target)), sizes = parseSizes(val("--size") || val("--sizes")), out = val("--out") || val("--dir"), wait = +(val("--wait") || 4000), js = all("--js").map(code), measure = val("--measure") && code(val("--measure")), film = val("--film") && code(val("--film"));
  if (sizes.length >= 3 || film) { const h = require("../heavy.cjs"); h.low(); h.waitTurn("批次截圖"); }
  sizes.forEach(s => fs.mkdirSync(path.dirname(outPath(out, s, sizes.length > 1)), { recursive: true }));
  const web = await askWeb(url.href); if (web && path.relative(web.root, path.join(__dirname, "..", "..", ".."))) console.log(`⚠ 照的是 ${web.root} 開的網頁，不是這個資料夾`); // 12-23：舊的沒關掉，埠還佔著
  const B = await U.openBrowser(true, all("--chrome-arg").concat(args.includes("--igpu") ? ["--use-angle=gl-egl", "--ignore-gpu-blocklist"] : [], film ? ["--enable-unsafe-swiftshader"] : []));
  try {
    for (const s of sizes) {
      url.searchParams.set("sz", String(Date.now())); // 每次換網址，頁面才會整個重來
      await B.send("Emulation.setDeviceMetricsOverride", { width: s.w, height: s.h, deviceScaleFactor: s.phone ? 2 : 1, mobile: s.phone, screenOrientation: turned(s.w, s.h) }); await B.send("Emulation.setTouchEmulationEnabled", { enabled: s.phone, maxTouchPoints: s.phone ? 5 : 0 });
      await B.send("Page.navigate", { url: "about:blank" }); await sleep(80); await B.send("Page.navigate", { url: url.href });
      if (url.hash.length > 1 && !await U.waitDrawn(B)) console.log(`⚠ ${s.w}x${s.h}：等了 20 秒，畫面沒有說開好了，圖可能照到還沒進去的樣子（不是開發版的話不用管）`);
      await sleep(wait);
      await B.evaluate("document.body.classList.add('orient-skip')"); if (/^#(casino|bank|pass|crate)/.test(url.hash)) { await B.evaluate(U.DISMISS); await sleep(300); } // 第一次進來的說明卡先關掉
      for (const c of js) { await B.evaluate(c); await sleep(700); }
      if (val("--cpu")) await B.send("Emulation.setCPUThrottlingRate", { rate: +val("--cpu") }); // 量花多久時間用（--measure）
      if (film) { const f = outPath(out, s, sizes.length > 1), n = await filmSheet(B, s, film, { sec: +(val("--sec") || 3), clip: val("--clip"), frames: +(val("--frames") || 16), file: f }); console.log(`${s.w}x${s.h}：${f}　${n}`); continue; }
      const got = measure ? await B.evaluate(measure) : undefined, r = await B.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: args.includes("--full") }), f = outPath(out, s, sizes.length > 1);
      fs.writeFileSync(f, Buffer.from((r.result || r).data, "base64")); console.log(`${s.w}x${s.h}：${f}${got === undefined ? "" : "　" + (typeof got === "string" ? got : JSON.stringify(got))}`); for (const x of B.takeErrors().slice(0, 5)) console.log(`  ⚠ 頁面程式出錯：${x}`);
    }
    if (high && sizes.length > 1 && !film) await joinSheet(B, sizes.map(s => outPath(out, s, true)), high, path.join(path.dirname(outPath(out, sizes[0], true)), "並排.png"));
  } finally { B.close(); if (srv && srv.proc) srv.proc.kill(); }
}
module.exports = { parseSizes, localOnly, outPath };
if (require.main === module) main(process.argv.slice(2)).then(() => process.exit(0), e => { console.error(`✗ ${e.message}`); process.exit(1); });
