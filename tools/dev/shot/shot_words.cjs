// 重排畫面以後，對一遍有沒有漏字：舊的、新的兩個網址各開一次，把畫面上的字逐條對，列出少了哪些、多了哪些（12-24 翊文：「要注意有沒有任何資訊被遺漏」）
//   npm run shot:words -- "http://localhost:5173/?mock#casino:大禮包" "http://localhost:5541/?mock#casino:大禮包" [--in .cas-body] [--size d1366,p375] [--js "先按一下"] [--wait 毫秒]
// 舊的那邊開一個還沒改的資料夾（例如 main）。--in 只看哪一塊（預設整頁）。--js、--size、--wait 跟 npm run shot 一樣。只有符號的（★、♦）不比。少了字，結束碼是 1。
const { spawnSync } = require("../child.cjs"), path = require("path"), os = require("os");
const words = sel => `(()=>{const box=document.querySelector(${JSON.stringify(sel)});if(!box)return"沒有這一塊";const o=[],w=document.createTreeWalker(box,4);while(w.nextNode()){const n=w.currentNode,p=n.parentElement,t=n.textContent.replace(/\\s+/g," ").trim();if(/[\\p{L}\\p{N}]/u.test(t)&&!p.closest("script,style,[aria-hidden=true]")&&p.getClientRects().length&&getComputedStyle(p).visibility!=="hidden")o.push(t)}return JSON.stringify(o)})()`;
// 兩串字逐條對：同樣的字出現幾次也算
function diff(was, now) {
  const left = now.slice(), miss = was.filter(t => { const i = left.indexOf(t); if (i < 0) return true; left.splice(i, 1); return false; });
  return { miss, more: left };
}
function read(url, sel, pass) {
  const r = spawnSync(process.execPath, [path.join(__dirname, "shot.cjs"), url, ...pass, "--out", path.join(os.tmpdir(), "shot_words"), "--measure", words(sel)], { encoding: "utf8", maxBuffer: 1 << 26 });
  if (r.status) throw new Error((r.stderr || r.stdout).trim());
  const got = r.stdout.split("\n").map(l => /^(\d+x\d+)：.*?　(\[.*\]|沒有這一塊)\s*$/.exec(l)).filter(Boolean);
  if (!got.length) throw new Error(`讀不到字：${url}\n${r.stdout}`);
  return got.map(m => { if (m[2][0] !== "[") throw new Error(`${url}（${m[1]}）沒有「${sel}」`); return [m[1], JSON.parse(m[2])]; });
}
function main(args) {
  const urls = args.filter(a => /^https?:/.test(a)), i = args.indexOf("--in"), sel = i >= 0 ? args[i + 1] : "body";
  if (urls.length !== 2) throw new Error('用法：npm run shot:words -- "舊的網址" "新的網址" [--in .cas-body] [--size d1366,p375]');
  const pass = args.filter((a, k) => !urls.includes(a) && (i < 0 || (k !== i && k !== i + 1))), was = read(urls[0], sel, pass), now = read(urls[1], sel, pass);
  let bad = 0;
  was.forEach(([size, a], k) => { const d = diff(a, now[k][1]); bad += d.miss.length; console.log(`${size}：舊 ${a.length} 條、新 ${now[k][1].length} 條${d.miss.length ? `\n  ✗ 少了：${d.miss.join("｜")}` : "，一條都沒少"}${d.more.length ? `\n  多了：${d.more.join("｜")}` : ""}`); });
  return bad ? 1 : 0;
}
module.exports = { diff };
if (require.main === module) try { process.exit(main(process.argv.slice(2))); } catch (e) { console.error(`✗ ${e.message}`); process.exit(1); }
