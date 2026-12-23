// 誰在用電腦（12-22，翊文：「79 個 node 在跑 怎麼會這麼多? 不過沒關係，有效率運用電腦資源就行」）。
//   npm run who              照工作副本列出開著幾支程式、用多少記憶體、最久開了多久；最後寫剩多少記憶體、忙不忙
//   npm run who -- --sweep   先把沒人在控制的測試瀏覽器收掉（開它的 node 已經不在；child.cjs 的 sweepStaleBrowsers）
//   npm run who -- --close 5497   關掉自己開的本機網頁：連底下的一起關，再確認那個埠真的沒回應（停背景工作會回報成功，網頁卻可能還活著，12-23）
// 只看、只收孤兒；別的 session 開的東西不會動。剩不到 5 GB 或忙到 90% 以上，就先不要再開一套模擬器（伺服器每一支功能會開一個 node，一套 25～30 個）。
const path = require("path");
const { spawnSync, sweepStaleBrowsers } = require("./child.cjs"), { askWeb } = require("./web_idle.cjs");
const PS = "$ErrorActionPreference='SilentlyContinue';$o=Get-CimInstance Win32_OperatingSystem;$l=(Get-CimInstance Win32_Processor|Measure-Object LoadPercentage -Average).Average;$p=Get-CimInstance Win32_Process|Where-Object{$_.Name -in 'node.exe','java.exe','msedge.exe','chrome.exe'}|ForEach-Object{[pscustomobject]@{id=$_.ProcessId;pp=$_.ParentProcessId;n=$_.Name;c=[string]$_.CommandLine;mb=[math]::Round($_.WorkingSetSize/1MB);min=[math]::Round(((Get-Date)-$_.CreationDate).TotalMinutes)}};[Console]::OutputEncoding=[Text.Encoding]::UTF8;@{free=[math]::Round($o.FreePhysicalMemory/1MB,1);all=[math]::Round($o.TotalVisibleMemorySize/1MB,1);load=$l;p=@($p)}|ConvertTo-Json -Depth 4 -Compress";

// 這支程式是哪個工作副本的：看自己的指令；看不出來就往上找開它的那支。測試瀏覽器看設定資料夾
function ownerOf(x, by) {
  const of = c => { const m = /[\\/](?:wt|worktrees)[\\/]([A-Za-z0-9_-]+)/.exec(c || ""); return m ? m[1] : null; };
  if (/msedge|chrome/.test(x.n)) return /--headless/.test(x.c) || /(crate_|ui_check|shot|museum)[^\\/]*/.test((/--user-data-dir=("?)([^"\s]+)/.exec(x.c) || [])[2] || "") ? "測試瀏覽器" : null; // 翊文自己開的瀏覽器不算
  let y = x; for (let i = 0; i < 8 && y; i++) { const o = of(y.c); if (o) return o; y = by.get(y.pp); } return /MuseumWebGame/.test(x.c) ? "main" : null;
}
function table(list) {
  const by = new Map(list.map(x => [x.id, x])), g = new Map();
  for (const x of list) { const o = ownerOf(x, by); if (!o) continue; const r = g.get(o) || { who: o, n: 0, mb: 0, min: 0 }; r.n++; r.mb += x.mb || 0; r.min = Math.max(r.min, x.min || 0); g.set(o, r); }
  return [...g.values()].sort((a, b) => b.mb - a.mb);
}
// 開著的本機網頁（vite）：哪個埠、哪個工作副本、開了幾分鐘
function webs(list) {
  const by = new Map(list.map(x => [x.id, x]));
  return list.filter(x => /node/.test(x.n) && /vite[\\/]bin[\\/]vite\.js/.test(x.c || "") && /MuseumWebGame/.test(x.c) && !/vite\.js"?\s+(build|preview)/.test(x.c))
    .map(x => ({ port: +(/--port[ =](\d+)/.exec(x.c) || [])[1] || 5173, who: ownerOf(x, by), min: x.min || 0, id: x.id })).sort((a, b) => b.min - a.min);
}
const webLine = (w, i) => `本機網頁 ${w.port}　${w.who}　開了 ${w.min} 分鐘${!i ? "（問不到有沒有人用：舊分支開的，不會自己關）" : i.pages ? `，${i.pages} 個頁面開著` : `，${i.idleMin} 分鐘沒人用`}`;
// 關一個本機網頁。有頁面開著的不關（可能是別人的），要關加 --force
async function closeWeb(port, list, force) {
  const w = webs(list).find(x => x.port === port), url = `http://localhost:${port}/`;
  if (!w) return { ok: false, say: `${port} 沒有本機網頁開著` };
  const i = await askWeb(url);
  if (i && i.keep) return { ok: false, say: `${port} 是 npm run local 開的，用 npm run local -- --set N --stop` };
  if (i && i.pages && !force) return { ok: false, say: `${port}（${w.who}）還有 ${i.pages} 個頁面開著，不關。確定是自己的，加 --force` };
  spawnSync("taskkill", ["/T", "/F", "/PID", String(w.id)], { stdio: "ignore" });
  await new Promise(r => setTimeout(r, 500));
  const up = await fetch(url, { signal: AbortSignal.timeout(3000) }).then(() => true, () => false);
  return { ok: !up, say: up ? `✗ ${port} 還有回應，沒關掉` : `關了 ${port}（${w.who}），確認沒有回應` };
}
module.exports = { ownerOf, table, webs, webLine, closeWeb };
async function main() {
  if (process.platform !== "win32") { console.log("只有 Windows 能看"); process.exit(0); }
  if (process.argv.includes("--sweep")) console.log(`收掉沒人控制的測試瀏覽器：${sweepStaleBrowsers()} 組`);
  const r = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", PS], { encoding: "utf8", maxBuffer: 6e7 }); let d; try { d = JSON.parse(r.stdout); } catch (e) { console.error("✗ 讀不到程式清單"); process.exit(1); }
  const list = [].concat(d.p || []), k = process.argv.indexOf("--close");
  if (k > 0) { const c = await closeWeb(+process.argv[k + 1], list, process.argv.includes("--force")); console.log(c.say); process.exitCode = c.ok ? 0 : 1; return; }
  for (const x of table(list)) console.log(`${x.who.padEnd(26)} ${String(x.n).padStart(3)} 支　${String(x.mb).padStart(6)} MB　最久開了 ${x.min} 分鐘`);
  const w = webs(list), info = await Promise.all(w.map(x => askWeb(`http://localhost:${x.port}/`))); w.forEach((x, i) => console.log(webLine(x, info[i])));
  console.log(`剩 ${d.free} GB／${d.all} GB，忙 ${d.load}%${d.free < 5 || d.load >= 90 ? "　← 很滿：先不要再開一套模擬器或整套測試" : ""}`);
}
if (require.main === module) main();
