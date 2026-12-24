// 把 Hamachi Casino 的標誌存成透明底的圖（12-23，翊文：「把它存在素材庫裡」）。畫法只有一份，在 web/src/rooms/casino/casino_mark.js；改了畫法再跑這支。
//   node tools/assets/casino_mark.cjs                 寫進 web/public/casino/（hamachi-mark.webp 橫的、hamachi-mark-tall.webp 直的）
//   node tools/assets/casino_mark.cjs --out 資料夾     先寫到別處看
// 遊戲裡不讀這兩張（畫面直接用 markEl 畫）；這是給公告、宣傳圖、別的畫面拿去用的。要開無頭瀏覽器，跟 origin_art.cjs 一樣。
const fs = require("fs"), path = require("path"), os = require("os"), { pathToFileURL } = require("url");
const { spawnSync, killBrowserProfile } = require("../dev/child.cjs");
const ROOT = path.join(__dirname, "..", ".."), i = process.argv.indexOf("--out"), out = i > 0 ? path.resolve(process.argv[i + 1]) : path.join(ROOT, "web/public/casino");
const exe = ["C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe"].find(c => fs.existsSync(c));
if (!exe) { console.error("✗ 找不到 Edge 或 Chrome"); process.exit(1); }
const src = fs.readFileSync(path.join(ROOT, "web/src/rooms/casino/casino_mark.js"), "utf8").split("export ").join("");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mark-")), html = path.join(dir, "a.html"), prof = path.join(dir, "prof");
fs.writeFileSync(html, `<!doctype html><meta charset="utf-8"><body><script>${src}
const p = document.createElement("pre"); p.id = "out"; p.textContent = [["hamachi-mark", false], ["hamachi-mark-tall", true]].map(([n, tall]) => n + "=" + markEl("", tall, 2).toDataURL("image/webp", 0.92)).join("\\n"); document.body.append(p);</script></body>`);
const r = spawnSync(exe, ["--headless=new", "--disable-gpu", `--user-data-dir=${prof}`, "--virtual-time-budget=5000", "--dump-dom", pathToFileURL(html).href], { encoding: "utf8", timeout: 90000, maxBuffer: 1 << 28 });
killBrowserProfile(prof); fs.rmSync(dir, { recursive: true, force: true });
const m = /<pre id="out">([\s\S]*?)<\/pre>/.exec(r.stdout || "");
if (!m) { console.error("✗ 沒有畫出來：" + String(r.stderr || r.error || "").slice(0, 300)); process.exit(1); }
fs.mkdirSync(out, { recursive: true });
for (const l of m[1].split("\n")) { const k = l.indexOf("="), f = path.join(out, l.slice(0, k) + ".webp"); fs.writeFileSync(f, Buffer.from(l.slice(l.indexOf(",") + 1), "base64")); console.log(f, fs.statSync(f).size); }
