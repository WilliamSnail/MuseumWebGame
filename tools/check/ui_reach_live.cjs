// 玩到一半才看得到的畫面：同一個分頁停在那個狀態，換 13 種大小，用 ui_reach 的方法真的去點（先開模擬器、備帳號）。
//   這裡只放共用的 measure／report；狀態怎麼走到在各自的腳本。
// 量的方法、大小都在 ui_reach.cjs；這支只管「怎麼走到那個狀態」。一起下地下的在 crate_party.cjs --case reach（也呼叫這裡的 measure）。
const fs = require("fs"), path = require("path"), os = require("os");
const R = require("./ui_reach.cjs");
const { open, sleep } = require("./crate_check.cjs");

// 目前的分頁換每一種大小量一次；有點不到、捲不到、點不全、橫向跑掉就照一張
const INK = ["p360", "p375", "t1024", "d1366", "d1707"]; // 字看不看得見要照三張圖，慢；多人的畫面會跑時間，只在這幾種量
async function measure(B, name, rows, { out, sizes = Object.keys(R.SIZES), back = [1440, 960], ready, photos = ["p360", "d1366"] } = {}) { // sizes 也可以寫 960x560 這種；photos：沒有問題也要照的
  const set = async (w, h, m) => { await B.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: !!m }); await B.send("Emulation.setTouchEmulationEnabled", { enabled: !!m, maxTouchPoints: m ? 5 : 0 }); };
  for (const size of sizes) {
    await set(...(size === "t820" ? [600, 809, 1] : R.SIZES[size] || size.split("x").map(Number))); /* 平板直拿一打開就用 600 寬排；這裡是開著才換大小，要自己給 600（12-24） */ await sleep(700);
    await B.run("for(const e of document.querySelectorAll('body *'))if(e.scrollTop>0&&e.clientHeight>innerHeight*.4&&/auto|scroll/.test(getComputedStyle(e).overflowY))e.scrollTop=0"); // 上一種大小捲過的位置會留著，回到最上面才是「一打開」的樣子（12-24）
    if (ready) { await B.run(ready); await sleep(900); } // 有些頁跨過 900px 會整頁重畫、把開著的小窗收掉，要再開一次
    for (let i = 0; i < 20 && (await B.run("document.getAnimations().some(a=>a.playState==='running'&&a.effect&&a.effect.getComputedTiming().endTime<20000)")); i++) await sleep(200); // 淡入淡到一半就量會報「字太淡」（12-27，裝置的「減少動態」不再關動畫以後）
    if (out && photos.includes(size)) { fs.mkdirSync(out, { recursive: true }); await B.shot(path.join(out, `看_${name}_${size}.png`.replace(/[\\/:*?"<>|]/g, "-"))); }
    // 剛好跳出來的提示幾秒就走，等它走了再量；量到一半才跳出來的（邀請過期這種到點才出現的），等它走了重量一次。提示會不會擋住操作，ui_states.cjs 有專門量的（12-24、12-27）
    const toast = () => B.run("!!document.querySelector('.fx-toast')");
    let r = null;
    for (let n = 0; n < 3; n++) {
      for (let i = 0; i < 30 && (await toast()); i++) await sleep(500);
      r = INK.includes(size) ? await R.look(B, size) : await B.run(R.PROBE);
      if (!(await toast())) break;
    }
    if (!r || !r.n) { rows.push({ id: name, size, error: "一個能按的東西都沒量到" }); process.exitCode = 1; continue; }
    rows.push(Object.assign({ id: name, size }, r));
    if (out && (r.hscroll > 1 || Object.keys(R.STOP).some(k => k !== "faint" && (r[k] || []).length))) { fs.mkdirSync(out, { recursive: true }); await B.shot(path.join(out, `${name}_${size}.png`.replace(/[\\/:*?"<>|]/g, "-"))); }
  }
  await set(back[0], back[1], back[2] === undefined ? back[0] < 900 : back[2]); await sleep(500);
  const bad = k => new Set(rows.filter(x => x.id === name).flatMap(x => x[k] || [])).size;
  console.log(`量好「${name}」：點不到 ${bad("hit")}、捲不到 ${bad("lost")}、點不全 ${bad("part")}、突出去 ${bad("cut")}、字被蓋住 ${bad("hid")}、兩層捲 ${bad("nest")}`);
}
// 印法跟 ui_reach 同一套，多一行「沒量到」
function report(rows) {
  R.print(rows); const e = rows.filter(r => r.error); if (e.length) console.log(`\n沒量到（算沒過）：${e.map(r => r.id + " " + r.size).join("、")}`);
}
// 開著改大小（12-24）：同一頁、不重新打開，一路改過去，每一種看「還在不在」再量。前四個是電腦拉視窗（1707→1091→820），
// 接著平板直的轉橫的再轉回來，最後手機寬。box：要一直開著的那個東西（CSS 選擇器）；end：最後停在哪個大小（[寬, 高, 手機?]）；
// only：只量這一塊裡面（整頁蓋住的框：不寫的話，底下被它蓋住的鈕全算成點不到）
const CHAIN = [["d1707", 1707, 850, 0], ["d1366", 1366, 650, 0], ["d1091", 1091, 761, 0], ["d820", 820, 850, 0], ["t820", 600, 809, 1], ["t1180", 1180, 746, 1], ["t820", 600, 809, 1], ["p375", 375, 740, 1], ["d1707", 1707, 850, 0]];
async function resizeOpen(B, name, box, { rows = [], out, check, end, only }) {
  const ready = only && `document.querySelector(${JSON.stringify(only)})?.setAttribute('data-only','1')`;
  const set = async (w, h, m) => { await B.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: !!m }); await B.send("Emulation.setTouchEmulationEnabled", { enabled: !!m, maxTouchPoints: m ? 5 : 0 }); };
  const there = () => B.run(`[...document.querySelectorAll(${JSON.stringify(box)})].some(e=>e.getBoundingClientRect().width>0)`), mine = [];
  let i = 0, ok = true;
  for (const [k, w, h, m] of CHAIN) {
    await set(w, h, m); await sleep(1800); i++;
    if (out) { fs.mkdirSync(out, { recursive: true }); await B.shot(path.join(out, `改_${name}_${i}_${k}.png`.replace(/[\\/:*?"<>|]/g, "-"))); } // 剛改完、還沒捲回最上面的樣子
    if (!(await there())) { check(`${name}：改到第 ${i} 步 ${k} 還開著`, false); ok = false; break; }
    if (i < CHAIN.length) await measure(B, name, mine, { sizes: [k], back: [w, h, m], ready });
    if (only) await B.run("document.querySelector('[data-only]')?.removeAttribute('data-only')");
  }
  if (ok) check(`${name}：開著改了 ${CHAIN.length} 次大小，都還開著`, true);
  const bad = new Set(); for (const r of mine) for (const k of Object.keys(R.STOP)) if (k !== "faint") for (const x of r[k] || []) bad.add(`${R.STOP[k]}｜${x}（${r.size}）`);
  for (const r of mine) if (r.hscroll > 1) bad.add(`橫向跑掉 ${r.hscroll}px（${r.size}）`);
  check(`${name}：改大小以後版面沒有問題` + (bad.size ? "：" + [...bad].slice(0, 12).join("／") : ""), !bad.size);
  rows.push(...mine); if (end) { await set(...end); await sleep(800); }
  return ok;
}
module.exports = { measure, report, resizeOpen };
