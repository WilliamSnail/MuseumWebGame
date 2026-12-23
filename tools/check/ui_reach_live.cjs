// 玩到一半才看得到的畫面：同一個分頁停在那個狀態，換 13 種大小，用 ui_reach 的方法真的去點（先開模擬器、備帳號）。
//   這裡只放共用的 measure／report；狀態怎麼走到在各自的腳本。
// 量的方法、大小都在 ui_reach.cjs；這支只管「怎麼走到那個狀態」。一起下地下的在 crate_party.cjs --case reach（也呼叫這裡的 measure）。
const fs = require("fs"), path = require("path"), os = require("os");
const R = require("./ui_reach.cjs");
const { open, sleep } = require("./crate_check.cjs");

// 目前的分頁換每一種大小量一次；有點不到、捲不到、點不全、橫向跑掉就照一張
async function measure(B, name, rows, { out, sizes = Object.keys(R.SIZES), back = [1440, 960], ready } = {}) {
  const set = async (w, h, m) => { await B.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: !!m }); await B.send("Emulation.setTouchEmulationEnabled", { enabled: !!m, maxTouchPoints: m ? 5 : 0 }); };
  for (const size of sizes) {
    await set(...R.SIZES[size]); await sleep(700);
    if (ready) { await B.run(ready); await sleep(900); } // 有些頁跨過 900px 會整頁重畫、把開著的小窗收掉，要再開一次
    if (out && (size === "p360" || size === "d1366")) { fs.mkdirSync(out, { recursive: true }); await B.shot(path.join(out, `看_${name}_${size}.png`.replace(/[\\/:*?"<>|]/g, "-"))); }
    const r = await B.run(R.PROBE);
    if (!r || !r.n) { rows.push({ id: name, size, error: "一個能按的東西都沒量到" }); process.exitCode = 1; continue; }
    rows.push(Object.assign({ id: name, size }, r));
    if (out && (r.hit.length || r.lost.length || r.part.length || r.hscroll > 1)) { fs.mkdirSync(out, { recursive: true }); await B.shot(path.join(out, `${name}_${size}.png`.replace(/[\\/:*?"<>|]/g, "-"))); }
  }
  await set(back[0], back[1], back[0] < 900); await sleep(500);
  const bad = k => new Set(rows.filter(x => x.id === name).flatMap(x => x[k] || [])).size;
  console.log(`量好「${name}」：點不到 ${bad("hit")}、捲不到 ${bad("lost")}、點不全 ${bad("part")}、兩層捲 ${bad("nest")}`);
}
function report(rows) {
  const N = { hit: "點不到", lost: "捲不到", part: "點不全", tiny: "太小", nest: "兩層捲" };
  for (const [k, t] of Object.entries(N)) { const g = R.group(rows, k); console.log(`\n${t}：${g.length} 件`); for (const [x, z] of g) console.log(`   ${x}（${z.join("、")}）`); }
  const e = rows.filter(r => r.error); if (e.length) console.log(`\n沒量到（算沒過）：${e.map(r => r.id + " " + r.size).join("、")}`);
  const h = rows.filter(r => r.hscroll > 1); console.log(`\n橫向跑掉：${h.length} 次`); for (const r of h) console.log(`   ${r.id} ${r.size} 多 ${r.hscroll}px`);
}
module.exports = { measure, report };
