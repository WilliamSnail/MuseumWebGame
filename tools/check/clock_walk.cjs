// 撥時鐘走一遍：把整台機器的時間撥到以後的日子（換週、跨年、第 53 週、節日），真的登入、每個房間走一次，看有沒有錯（12-24：下週一進 2026-W53，程式從來沒走過）。
//   npm run cloud -- mid --screens 撥時鐘年底,撥時鐘年初　　　只在 GitHub 的機器跑：會改整台電腦的時間，在自己的電腦上會拒絕。
//   要走哪些時間：改下面的 TIMES（台北時間）。wait 是「開著頁面等到 05:00 換日」。
// 為什麼不用假時鐘（qa_clock.cjs）：那支只動一個行程，瀏覽器、模擬器裡的函式、資料庫還是真的時間；這裡全部一起撥。
// 每個時間、每個房間：頁面有沒有出錯、伺服器有沒有回 500、畫面上有沒有 undefined／NaN／Invalid Date，再存一張照片和畫面上的字（字拿來比日期、週次對不對）。
const fs = require("fs"), path = require("path"), os = require("os");
const { spawnSync } = require("../dev/child.cjs"), { taipeiMs } = require("../dev/qa/qa_clock.cjs");
const { open, sleep } = require("./crate_check.cjs");
const TIMES = [
  { at: "2026-12-28 04:50", wait: true, what: "開著頁面換到第 53 週" },
  { at: "2026-12-31 22:00", what: "跨年夜" },
  { at: "2027-01-01 04:50", wait: true, what: "開著頁面換到新的一年（還在第 53 週）" },
  { at: "2027-01-04 04:50", wait: true, what: "開著頁面換到 2027 年第 1 週" },
];
const ROOMS = ["lobby", "gallery", "origin", "workshop", "fusion", "commission", "hall", "codex", "cellar", "casino", "bank", "office"];
const BAD = /undefined|\bNaN\b|Invalid Date|\[object |\bnull\b/;
// 真的現在＝開始的時間＋過了多久（用不會被撥的碼表），撥回去才準
const T0 = Date.now(), H0 = process.hrtime.bigint(), realNow = () => T0 + Number((process.hrtime.bigint() - H0) / 1000000n);
const canSet = env => !!env.GITHUB_ACTIONS && process.platform === "win32";
// 已經開著的程式（node、瀏覽器）最多一分鐘才會發現時間變了（它們自己拿碼表加，每分鐘對一次）：等到跟上才回來
async function setMachine(ms) {
  if (!canSet(process.env)) throw new Error("會改整台電腦的時間，只在 GitHub 的機器跑：npm run cloud -- mid --screens 撥時鐘年底,撥時鐘年初");
  const r = spawnSync("powershell", ["-NoProfile", "-Command", `Set-Date -Date ([DateTimeOffset]::FromUnixTimeMilliseconds(${Math.round(ms)}).LocalDateTime) | Out-Null`], { encoding: "utf8" });
  const h = process.hrtime.bigint(), gone = () => Number((process.hrtime.bigint() - h) / 1000000n);
  while (gone() < 80000 && Math.abs(Date.now() - ms - gone()) > 5000) await sleep(1000);
  if (r.status || Math.abs(Date.now() - ms - gone()) > 5000) throw new Error(`時間撥不動（結束碼 ${r.status}，現在 ${tw(Date.now())}）：${(r.stderr || "").slice(0, 200)}`);
}
const stopSync = () => canSet(process.env) && spawnSync("powershell", ["-NoProfile", "-Command", "Stop-Service w32time,vmictimesync -Force -ErrorAction SilentlyContinue"], { encoding: "utf8" }); // 不然機器會自己對時
const tw = ms => new Date(ms + 8 * 3600e3).toISOString().slice(0, 16).replace("T", () => " ");

// 換日會跳「今天的心情」（要擲骰）、簽到、公佈欄、玩法卡：都關掉才照得到房間。
// 賭場本身也是一個有 ✕ 的框（.nb-casino），不能當成擋路的關掉：以前就這樣把自己關出去，照到大廳還說走過了（12-24）
const CLEAR = "(()=>{const v=e=>e.getBoundingClientRect().width>0,o=document.querySelector('.fx-overlay');if(o){const b=[...o.querySelectorAll('button')].find(x=>!x.disabled&&v(x));(b||o.querySelector('.fx-card')||o).click();return 1}const k=[...document.querySelectorAll('.inv-card button')].filter(e=>v(e)&&e.textContent.trim()==='知道了'),x=[...document.querySelectorAll('.nb-x')].filter(e=>v(e)&&!e.closest('.nb-casino'));k.concat(x).forEach(e=>e.click());return k.length+x.length})()";
async function clear(B) {
  for (let n = 0; n < 14; n++) { if (!(await B.run(CLEAR))) return; await sleep(900); }
}
// 進了那一間才算數。地下兩種畫面都算；賭場是疊在上面的框，要等到下注的格子出來
const inRoom = r => r === "casino" ? "!!document.querySelector('.nb-casino #casBet')" : r === "cellar" ? "['cellar','crate'].includes(document.body.dataset.screen)" : `document.body.dataset.screen===${JSON.stringify(r)}`;
// 館內 GDP 那四塊（消費、投資、政府支出、淨出口）：撥到後面的日子看到 0，數值平衡要數字
async function printGdp(set) {
  const lib = require("../dev/emu/emu_lib.cjs"), r = await fetch(`http://127.0.0.1:${lib.ports(set).fs}/v1/projects/demo-pepe4/databases/(default)/documents/casinoReport?pageSize=60`, { headers: { Authorization: "Bearer owner" } }).then(x => x.json());
  for (const d of r.documents || []) { const o = JSON.parse(d.fields.data.stringValue), a = (o.diff && o.diff.act) || {}; console.log(`GDP ${o.day}（前一份 ${o.prevDay || "沒有"}）${JSON.stringify(o.gdp)}　每天 ${o.index && o.index.perDay}　餐車 ${a.food || 0}、21 點 ${a.bjHands || 0}、拚經濟 ${a.econWin || 0}`); }
  if (!(r.documents || []).length) console.log("GDP：沒有日報");
}

async function main() {
  const a = process.argv.slice(2), val = (k, d) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : d; };
  const ONLY = val("--times", ""), times = TIMES.map((T, i) => [i, T]).filter(([i]) => !ONLY || ONLY.split(",").includes(String(i))), SET = +val("--set", 1);
  const PORT = val("--port", "5393"), OUT = val("--out", path.join(os.tmpdir(), "clock_walk")), bad = [];
  if (!canSet(process.env)) { console.error("會改整台電腦的時間，只在 GitHub 的機器跑：npm run cloud -- mid --screens 撥時鐘年底,撥時鐘年初"); process.exitCode = 2; return; }
  fs.mkdirSync(OUT, { recursive: true });
  stopSync(); let B = null;
  const no = t => { bad.push(t); console.log("✗ " + t); };
  const url = () => `http://localhost:${PORT}/?user=${encodeURIComponent("甲")}&qa=lobby&r=${Date.now()}`;
  try {
    for (const [i, T] of times) {
      await setMachine(taipeiMs(T.at)); console.log(`\n── ${T.at}　${T.what}`);
      // 每個時間開一個新的瀏覽器：跟玩家隔天再進來一樣
      B = await open("about:blank", 1366, 650); await B.send("Network.enable"); const net = [], who = new Map();
      B.on("Network.requestWillBeSent", p => who.set(p.requestId, `${(p.request.url.split("/").pop() || "").split("?")[0]} ${(p.request.postData || "").slice(0, 120)}`));
      B.on("Network.responseReceived", p => { if (p.response.status >= 400 && !/favicon/.test(p.response.url)) net.push(`${p.response.status} ${who.get(p.requestId) || p.response.url}`); });
      await B.send("Page.navigate", { url: url() });
      if (!(await B.until("window.__qaReady===true", 90000))) { no(`${T.at}：90 秒還沒進大廳`); await B.shot(path.join(OUT, `${i}_沒進去.png`)); B.close(); continue; }
      const take = label => { const e = [...new Set(B.errs.splice(0))], n = [...new Set(net.splice(0))]; for (const x of e) no(`${label}：${x.slice(0, 300)}`); for (const x of n) no(`${label}：伺服器 ${x}`); };
      const look = async (label, file) => {
        const text = String(await B.run("document.body.innerText") || ""), m = BAD.exec(text); take(label);
        if (m) no(`${label}：畫面上有「${text.slice(Math.max(0, m.index - 30), m.index + 30).replace(/\s+/g, " ")}」`);
        fs.writeFileSync(path.join(OUT, file + ".text"), text); await B.shot(path.join(OUT, file + ".png"));
      };
      const day = () => B.run("__qa.P()&&__qa.P().day&&(__qa.P().day.date||__qa.P().day.d||JSON.stringify(__qa.P().day).slice(0,80))");
      console.log("　遊戲裡的今天", await day()); take(T.at + " 進館");
      if (T.wait) {
        await look(`${T.at} 換日前`, `${i}_換日前`);
        const five = taipeiMs(T.at.slice(0, 11) + "05:00"), until = five + 40000; await setMachine(five - 90000); /* 進館要多久不一定：進好了再撥到差一分半（一分鐘讓開著的頁面跟上） */ while (Date.now() < until) await sleep(2000);
        await look(`${T.at} 換日後（沒有重新整理）`, `${i}_換日後`); console.log("　換日後，遊戲裡的今天", await day());
      }
      for (const r of ROOMS) {
        await clear(B);
        // 賭場不是畫面、是蓋上去的框：照玩家的路按導覽列（__qa.go 只會換代號，畫面還是大廳）
        await B.run(r === "casino" ? "document.querySelector('.nav-link[data-room=casino]').click()" : `__qa.go(${JSON.stringify(r)})`); await sleep(r === "casino" || r === "bank" || r === "cellar" ? 7000 : 2500); await clear(B);
        const inside = await B.until(inRoom(r), r === "casino" ? 60000 : 15000); await clear(B);
        if (!inside || !(await B.run(inRoom(r)))) no(`${T.at} ${r}：沒有進去（現在在 ${await B.run("document.body.dataset.screen")}）`);
        await look(`${T.at} ${r}`, `${i}_${r}`);
        if (r === "casino") { await B.run("document.querySelectorAll('.nb-casino .nb-x').forEach(e=>e.click())"); if (!(await B.until("!document.querySelector('.nb-casino')", 8000))) no(`${T.at}：賭場關不掉`); }
      }
      // 手機寬度的大廳再看一次；存檔真的有送出去
      await B.send("Emulation.setDeviceMetricsOverride", { width: 375, height: 740, deviceScaleFactor: 2, mobile: true }); await B.run("__qa.go('lobby')"); await sleep(3000); await look(`${T.at} 手機大廳`, `${i}_手機大廳`);
      const saved = await B.run("__qa.NET.flush().then(()=>'好',e=>'✗ '+e.message)"); if (saved !== "好") no(`${T.at}：存檔 ${saved}`); take(`${T.at} 存檔`);
      B.close(); B = null;
    }
    await printGdp(SET).catch(e => console.log("GDP 讀不到：" + e.message));
  } finally { if (B) B.close(); try { await setMachine(realNow()); console.log("\n時間撥回來了：" + tw(Date.now())); } catch (e) { console.log("時間沒撥回來：" + e.message); } }
  console.log(bad.length ? `\n${bad.length} 個要看：\n${bad.join("\n")}` : `\n✓ 撥時鐘：${times.length} 個時間、${ROOMS.length} 個房間都走過，沒有問題（${Math.round((realNow() - T0) / 1000)} 秒）`);
  if (bad.length) process.exitCode = 1;
}
module.exports = { TIMES, ROOMS, BAD, canSet, setMachine, stopSync, realNow };
if (require.main === module) main().then(() => setTimeout(() => process.exit(), 400), e => { console.error("✗ " + e.stack); process.exit(1); });
