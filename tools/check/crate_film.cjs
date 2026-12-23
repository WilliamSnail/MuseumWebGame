// 把地下的一段動畫錄成影片，自己檢查用（一格一格的截圖看不出順不順；12-22 進房間的動畫）。翊文自己在遊戲裡看，不用傳
//   先開網頁：npm run dev -- --port 5498 --strictPort；電腦要有 ffmpeg
//   node tools/check/crate_film.cjs --out 影片.mp4 [--port 5498] [--size 1440x960] [--sec 6] [--do enter]
//     --do enter  從入口走進常設場景（預設）；其他動作加在 DO
// 用瀏覽器的 screencast：每次畫面有變就收一張，照真的時間接起來，所以快慢跟看到的一樣。沒有聲音。
const fs = require("fs"), os = require("os"), path = require("path"), { open, sleep } = require("./crate_check.cjs"), { spawnSync } = require("../dev/child.cjs");
const val = (k, d) => { const i = process.argv.indexOf("--" + k); return i >= 0 ? process.argv[i + 1] : d; };
const DO = { enter: "(l=>l.length&&l[l.length-1].click())([...document.querySelectorAll('.crate-place')]);document.querySelector('.crate-side .crate-go').click()" };
async function film(B, file, code, sec) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "film_")), list = []; let n = 0;
  B.on("Page.screencastFrame", p => { const f = path.join(dir, String(n++).padStart(5, "0") + ".jpg"); fs.writeFileSync(f, Buffer.from(p.data, "base64")); list.push([f, p.metadata.timestamp]); B.send("Page.screencastFrameAck", { sessionId: p.sessionId }); });
  await B.send("Page.startScreencast", { format: "jpeg", quality: 82, everyNthFrame: 1 }); await sleep(500); await B.run(code); await sleep(sec * 1000); await B.send("Page.stopScreencast");
  const q = f => "file '" + f.split("\\").join("/") + "'", txt = list.map(([f, t], i) => q(f) + "\nduration " + Math.max(0.01, (i + 1 < list.length ? list[i + 1][1] : t + 0.4) - t).toFixed(4)).concat(list.length ? [q(list[list.length - 1][0])] : []).join("\n"); fs.writeFileSync(path.join(dir, "list.txt"), txt);
  const r = spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", path.join(dir, "list.txt"), "-vf", "fps=30,scale=trunc(iw/2)*2:trunc(ih/2)*2", "-pix_fmt", "yuv420p", file], { encoding: "utf8" }); fs.rmSync(dir, { recursive: true, force: true });
  if (r.status !== 0) throw new Error("ffmpeg 沒成功：" + (r.stderr || r.error || "")); return list.length;
}
module.exports = { film };
if (require.main === module) (async () => {
  const [W, H] = val("size", "1440x960").split("x").map(Number), out = path.resolve(val("out", "film.mp4")), B = await open(`http://localhost:${val("port", "5498")}/?x=1#cellar`, W, H);
  try { if (!(await B.until("window.__crate&&!__crate.busy&&document.querySelector('.crate-go')", 70000))) throw new Error("入口沒開起來"); await sleep(800); const n = await film(B, out, DO[val("do", "enter")], +val("sec", 6)); console.log(`錄好 ${out}（${n} 張）`); if (B.errs.length) console.log("有錯：" + B.errs.slice(0, 3).join("｜")); }
  finally { B.close(); setTimeout(() => process.exit(0), 300); }
})();
