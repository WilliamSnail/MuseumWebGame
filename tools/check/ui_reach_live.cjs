// 玩到一半才看得到的畫面：同一個分頁停在那個狀態，換 13 種大小，用 ui_reach 的方法真的去點（先開模擬器、備帳號）。
//   這裡只放共用的 measure／report；狀態怎麼走到在各自的腳本。
// 量的方法、大小都在 ui_reach.cjs；這支只管「怎麼走到那個狀態」。一起下地下的在 crate_party.cjs --case reach（也呼叫這裡的 measure）。
const fs = require("fs"), path = require("path"), os = require("os");
const R = require("./ui_reach.cjs");
const { open, sleep } = require("./crate_check.cjs");

// 目前的分頁換每一種大小量一次；有點不到、捲不到、點不全、橫向跑掉就照一張
const INK = ["p360", "p375", "t1024", "d1366", "d1707"]; // 字看不看得見要照三張圖，慢；多人的畫面會跑時間，只在這幾種量
async function measure(B, name, rows, { out, sizes = Object.keys(R.SIZES), back = [1440, 960], ready } = {}) {
  const set = async (w, h, m) => { await B.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: !!m }); await B.send("Emulation.setTouchEmulationEnabled", { enabled: !!m, maxTouchPoints: m ? 5 : 0 }); };
  for (const size of sizes) {
    await set(...(size === "t820" ? [600, 809, 1] : R.SIZES[size])); /* 平板直拿一打開就用 600 寬排；這裡是開著才換大小，要自己給 600（12-24） */ await sleep(700);
    await B.run("for(const e of document.querySelectorAll('body *'))if(e.scrollTop>0&&e.clientHeight>innerHeight*.4&&/auto|scroll/.test(getComputedStyle(e).overflowY))e.scrollTop=0"); // 上一種大小捲過的位置會留著，回到最上面才是「一打開」的樣子（12-24）
    if (ready) { await B.run(ready); await sleep(900); } // 有些頁跨過 900px 會整頁重畫、把開著的小窗收掉，要再開一次
    for (let i = 0; i < 16 && (await B.run("!!document.querySelector('.fx-toast')")); i++) await sleep(500); // 剛好跳出來的提示幾秒就走，等它走了再量。提示會不會擋住操作，ui_states.cjs 有專門量的（12-24）
    if (out && (size === "p360" || size === "d1366")) { fs.mkdirSync(out, { recursive: true }); await B.shot(path.join(out, `看_${name}_${size}.png`.replace(/[\\/:*?"<>|]/g, "-"))); }
    const r = INK.includes(size) ? await R.look(B, size) : await B.run(R.PROBE);
    if (!r || !r.n) { rows.push({ id: name, size, error: "一個能按的東西都沒量到" }); process.exitCode = 1; continue; }
    rows.push(Object.assign({ id: name, size }, r));
    if (out && (r.hscroll > 1 || Object.keys(R.STOP).some(k => k !== "faint" && (r[k] || []).length))) { fs.mkdirSync(out, { recursive: true }); await B.shot(path.join(out, `${name}_${size}.png`.replace(/[\\/:*?"<>|]/g, "-"))); }
  }
  await set(back[0], back[1], back[0] < 900); await sleep(500);
  const bad = k => new Set(rows.filter(x => x.id === name).flatMap(x => x[k] || [])).size;
  console.log(`量好「${name}」：點不到 ${bad("hit")}、捲不到 ${bad("lost")}、點不全 ${bad("part")}、突出去 ${bad("cut")}、字被蓋住 ${bad("hid")}、兩層捲 ${bad("nest")}`);
}
// 印法跟 ui_reach 同一套，多一行「沒量到」
function report(rows) {
  R.print(rows); const e = rows.filter(r => r.error); if (e.length) console.log(`\n沒量到（算沒過）：${e.map(r => r.id + " " + r.size).join("、")}`);
}
module.exports = { measure, report };
