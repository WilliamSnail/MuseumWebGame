// 讀一個測試瀏覽器自己用掉多少顯示卡、多少 CPU（12-24 翊文：「GPU可以用嗎 測試這些東西」「手機也有GPU不是嗎」）。
// 為什麼：手機會燙，是顯示卡一直重畫。GitHub 的機器沒有顯示卡，用 CPU 模擬，只看得出「有沒有停」；要比「省多少」，在這台用這份量。
// 用法：const m = await meter(prof)（prof＝瀏覽器的 --user-data-dir；openBrowser 會給）；const r = await m.use(6)；m.close()
//   r＝{ gpu: 顯示卡 %（不是 Windows、讀不到就是 null）, paint: 繪圖行程每秒幾毫秒 CPU, page: 頁面每秒幾毫秒 CPU }；m.text(r) 印成一句
// 只算這個瀏覽器的，別人同時在用電腦也不會混進來。但顯示卡閒的時候會降速，% 會偏高：改以前、改以後要在同一台、差不多的時候量，差一兩成不算差。
"use strict";
const { cdpPort, spawn } = require("./child.cjs"), sleep = ms => new Promise(r => setTimeout(r, ms));
function gpuOf(pid, sec) {
  if (process.platform !== "win32" || !pid) return Promise.resolve(null);
  const cmd = `(Get-Counter '\\GPU Engine(pid_${pid}_*)\\Utilization Percentage' -MaxSamples ${sec}).CounterSamples | Measure-Object CookedValue -Sum | % { $_.Sum / ${sec} }`;
  return new Promise(r => { let o = ""; const p = spawn("powershell", ["-NoProfile", "-Command", cmd], { windowsHide: true, stdio: ["ignore", "pipe", "ignore"] }); p.stdout.on("data", d => { o += d; }); p.on("exit", () => { const n = parseFloat(o); r(Number.isFinite(n) ? n : null); }); p.on("error", () => r(null)); });
}
async function meter(prof) {
  const ver = await (await fetch(`http://127.0.0.1:${cdpPort(prof)}/json/version`)).json(), ws = new WebSocket(ver.webSocketDebuggerUrl); await new Promise(r => ws.addEventListener("open", r, { once: true }));
  let id = 0; const list = () => new Promise(r => { const n = ++id, on = m => { const d = JSON.parse(m.data); if (d.id !== n) return; ws.removeEventListener("message", on); r(d.result.processInfo); }; ws.addEventListener("message", on); ws.send(JSON.stringify({ id: n, method: "SystemInfo.getProcessInfo" })); });
  const use = async sec => {
    const a = await list(), t = Date.now(), g = gpuOf((a.find(p => p.type === "GPU") || {}).id, sec); await sleep(sec * 1000);
    const b = await list(), s = (Date.now() - t) / 1000, was = new Map(a.map(p => [p.id, p.cpuTime])); // 換頁關掉的行程不算，不然會變負的
    const per = k => Math.round(b.filter(p => p.type === k && was.has(p.id)).reduce((n, p) => n + p.cpuTime - was.get(p.id), 0) * 1000 / s); return { paint: per("GPU"), page: per("renderer"), gpu: await g };
  };
  return { use, text: r => `每秒繪圖 ${r.paint}、頁面 ${r.page} 毫秒${r.gpu === null ? "" : `、顯示卡 ${r.gpu.toFixed(1)}%`}`, close: () => ws.close() };
}
module.exports = { meter, gpuOf };
