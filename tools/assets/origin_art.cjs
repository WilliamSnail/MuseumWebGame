// 把圖書館的書封面、「地圖」頁籤、攤開的兩頁紙畫成 webp（12-22）。畫法在 web/src/rooms/origin/origin_art.js，改顏色、紋章、摺數都改那支，再跑這支。
//   node tools/assets/origin_art.cjs                 寫進 web/public/ui_skin/
//   node tools/assets/origin_art.cjs --out 資料夾     先寫到別處看
// 用無頭的 Edge／Chrome 把 SVG 畫到 canvas，直接存 webp（不用 Python）。
const fs = require("fs"), path = require("path"), os = require("os"), { pathToFileURL } = require("url");
const { spawnSync, killBrowserProfile } = require("../dev/child.cjs");
const ROOT = path.join(__dirname, "..", "..");

// 壹串 { name, svg, w, h } → 資料夾裡的 name.webp。別的 SVG 要存 webp 也可以 require 這個
function svgToWebp(list, outDir, quality = 0.9) {
  const cands = ["C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/chromium", "/usr/bin/google-chrome", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"];
  const exe = cands.find(c => fs.existsSync(c));
  if (!exe) throw new Error("找不到 Edge 或 Chrome");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "svgwebp-")), html = path.join(dir, "a.html"), prof = path.join(dir, "prof");
  const js = `(async()=>{const L=${JSON.stringify(list).split("</").join("<\\/")};const out=[];for(const x of L){const i=new Image();i.src="data:image/svg+xml,"+encodeURIComponent(x.svg);await i.decode();const c=document.createElement("canvas");c.width=x.w;c.height=x.h;c.getContext("2d").drawImage(i,0,0,x.w,x.h);out.push(x.name+"="+c.toDataURL("image/webp",${quality}));}const p=document.createElement("pre");p.id="out";p.textContent=out.join("\\n");document.body.append(p);})()`;
  fs.writeFileSync(html, `<!doctype html><meta charset="utf-8"><body><script>${js}</script></body>`);
  const r = spawnSync(exe, ["--headless=new", "--disable-gpu", `--user-data-dir=${prof}`, "--virtual-time-budget=20000", "--dump-dom", pathToFileURL(html).href], { encoding: "utf8", timeout: 90000, maxBuffer: 1 << 28 });
  killBrowserProfile(prof);
  fs.rmSync(dir, { recursive: true, force: true });
  const m = /<pre id="out">([\s\S]*?)<\/pre>/.exec(r.stdout || "");
  if (!m) throw new Error("沒有畫出來：" + String(r.stderr || r.error || "").slice(0, 300));
  return m[1].split("\n").map(l => { const i = l.indexOf("="), name = l.slice(0, i), f = path.join(outDir, name + ".webp"); fs.writeFileSync(f, Buffer.from(l.slice(l.indexOf(",") + 1), "base64")); return f; });
}
module.exports = { svgToWebp };

if (require.main === module) (async () => {
  const i = process.argv.indexOf("--out"), out = i > 0 ? path.resolve(process.argv[i + 1]) : path.join(ROOT, "web/public/ui_skin");
  fs.mkdirSync(out, { recursive: true });
  const A = await import(pathToFileURL(path.join(ROOT, "web/src/rooms/origin/origin_art.js")).href);
  const list = Object.keys(A.EMBLEM).filter(k => A.LEATHER[k]).map(k => ({ name: "og-cover-" + k, svg: A.coverSvg(k), w: 296, h: 480 }));
  // 頁籤：手機的窄、電腦的寬，各壹張平常、壹張選好
  [["s", 92, 50], ["l", 156, 52]].forEach(([n, w, h]) => [1, 2].forEach(k => list.push({ name: `og-tab-map-${n}${k}`, svg: A.mapTabSvg(w, h, k === 2), w: w * 3, h: h * 3 })));
  list.push({ name: "og-book-two", svg: A.spreadSvg("data:image/webp;base64," + fs.readFileSync(path.join(ROOT, "web/public/ui_skin/ui2-note-1.webp")).toString("base64")), w: 960, h: 600 }, { name: "og-book-in", svg: A.insideSvg(), w: 480, h: 600 }); // 攤開的書、封面裡（01-02）
  svgToWebp(list, out).forEach(f => console.log(path.relative(process.cwd(), f), fs.statSync(f).size));
})().catch(e => { console.error("✗", e.message); process.exit(1); });
