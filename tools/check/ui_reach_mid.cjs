// 賭場、銀行、邀請、信箱這些要登入、按幾下才看得到的畫面：停在那裡，13 種大小真的點（只開一個瀏覽器）。
//   先：npm run local -- --set 3 --port 5393 和 npm run qa:user -- --set 3 --nick 甲,乙 --chips 50000000 --born 2026-01-01
//   node tools/check/ui_reach_mid.cjs [--port 5393] [--set 3] [--only 賭場,銀行] [--out 資料夾]
// 地下走到一半的在 crate_party.cjs --users 甲 --fake-npc 2 --case reach。走不到的步驟會寫「沒走到」，不算過。
const fs = require("fs"), path = require("path"), os = require("os");
const { measure, report } = require("./ui_reach_live.cjs");
const { open, sleep } = require("./crate_check.cjs");
const a = process.argv.slice(2), val = (k, d) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : d; };
const PORT = val("--port", "5393"), SET = +val("--set", 3), OUT = val("--out", path.join(os.tmpdir(), "ui_reach_mid")), ONLY = val("--only", ""), J = JSON.stringify, BACK = [1440, 960];

// 按畫面上看得到、字開頭是 t 的那顆（within：只找這個框裡的）
const tap = (t, within = "body") => `(()=>{const l=[...document.querySelectorAll(${J(within)}+' button, '+${J(within)}+' [role=tab], '+${J(within)}+' summary')].filter(e=>e.getBoundingClientRect().width>0&&!e.disabled&&e.textContent.trim().startsWith(${J(t)}));const e=l[0];if(!e)return false;e.scrollIntoView({block:'center'});e.click();return true})()`;
const type = (sel, v) => `(()=>{const e=[...document.querySelectorAll(${J(sel)})].find(x=>x.getBoundingClientRect().width>0);if(!e)return false;e.value=${J(String(v))};e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`;

(async () => {
  const rows = [], missed = [], B = await open(`http://localhost:${PORT}/?user=${encodeURIComponent("甲")}`, ...BACK);
  const m = name => measure(B, name, rows, { out: OUT, back: BACK });
  const step = async (label, code, wait = 1200) => { const ok = await B.run(code); if (!ok) { missed.push(label); console.log("　沒走到：" + label); } await sleep(wait); return ok; };
  const fresh = async room => { await B.send("Page.navigate", { url: `http://localhost:${PORT}/?user=${encodeURIComponent("甲")}&r=${Date.now()}` }); await sleep(1500); await B.until("window.__qa&&__qa.NET.loggedIn", 60000); await sleep(800); await B.run(`__qa.enter(${J(room || "")})`); await sleep(2500); await B.run("[...document.querySelectorAll('button')].filter(e=>e.offsetParent&&e.textContent.trim()==='知道了').forEach(e=>e.click())"); await sleep(600); };
  const want = g => !ONLY || ONLY.split(",").includes(g);
  const FLOWS = {
    賭場: async () => {
      await fresh("賭場");
      await step("21 點下注", type("input[aria-label='下注的籌碼']", 1000), 500);
      if (await step("發牌", tap("發牌"), 3500)) await m("21點·輪到我");
      await B.run(tap("停牌")); await sleep(4000); await m("21點·結算");
      if (await step("餐車頁籤", tap("餐車"), 1500)) { await m("餐車"); if (await step("餐車買", tap("買"), 1500)) await m("餐車·按了買"); }
      if (await step("大禮包頁籤", tap("大禮包"), 1500)) { await m("大禮包"); if (await step("開壹包", tap("開壹包"), 4000)) await m("大禮包·開完"); }
      if (await step("我的頁籤", tap("我的"), 1500)) await m("賭場·我的");
    },
    德州: async () => { // 打牌中要好幾個人，用假伺服器的畫面（排版是同壹份）
      for (const [k, name] of [["play", "德州·輪到我"], ["other", "德州·別人"], ["over", "德州·攤牌"]]) {
        await B.send("Page.navigate", { url: `http://localhost:${PORT}/?mock&holdem=${k}&r=${Date.now()}#${encodeURIComponent("casino:德州")}` }); await sleep(5000); await B.run("document.body.classList.add('orient-skip')"); await m(name);
        if (k === "play" && (await step("德州加注", tap("加注"), 1200))) await m("德州·加注");
      }
    },
    銀行: async () => {
      await fresh("銀行");
      if (await step("股票頁籤", tap("股票"), 2500)) {
        await m("銀行·股票");
        await step("買幾股", type(".bk-in", 10), 600); if (await step("買進", tap("▲ 買進"), 1500)) { await m("銀行·買進確認"); await step("確認買", "(()=>{const b=[...document.querySelectorAll('[aria-modal=true] button, .nb-layer button, .mini-layer button')].filter(e=>e.offsetParent&&/確|買/.test(e.textContent)).pop();if(!b)return false;b.click();return true})()", 3000); }
        await step("賣幾股", type(".bk-in", 5), 600); if (await step("賣出", tap("▼ 賣出"), 1500)) { await m("銀行·賣出確認"); await B.run(tap("取消")); await B.run(tap("先不要")); await sleep(800); }
        if (await step("掛單", tap("掛單"), 1500)) await m("銀行·掛單");
      }
      await fresh("銀行");
      if (await step("基金", tap("基金"), 2500)) {
        await m("銀行·基金");
        await B.run("[...document.querySelectorAll('.bank-fund, .fund-row, [data-fund]')].find(e=>e.offsetParent)?.click()"); await sleep(1200);
        await step("申購金額", type(".bk-in", 1000000), 600); if (await step("申購", tap("申購"), 1500)) { await m("銀行·申購小視窗"); await B.run(tap("取消")); await B.run(tap("先不要")); await sleep(600); }
        if (await step("贖回頁", tap("贖回"), 1000)) await m("銀行·贖回");
      }
      for (const t of ["存款", "借款", "館債", "外匯"]) { await fresh("銀行"); if (await step(t, tap(t), 2500)) await m("銀行·" + t); }
    },
    邀請和信: async () => {
      await fresh("");
      const u = await require("../dev/emu/emu_lib.cjs").asUser(SET, "乙"); // 第二個人不開瀏覽器，直接叫伺服器
      const me = await B.run("__qa.me().id"), r = await u.call("invite", { to: me, kind: "board" });
      console.log("　乙邀請甲", J(r).slice(0, 160)); await sleep(4000); await m("大廳·邀請卡");
      await B.run(tap("婉拒", ".inv-card")); await sleep(1000);
      if (await step("選單", tap("選單"), 1200)) { await m("選單"); if (await step("信箱", tap("信箱"), 1500)) await m("信箱"); }
      await fresh("融合"); await m("融合");
    },
  };
  try {
    for (const [g, f] of Object.entries(FLOWS)) if (want(g)) { try { await f(); } catch (e) { console.log(g, "出錯", e.message); missed.push(g + "：" + e.message); } }
  } finally {
    report(rows); console.log("\n沒走到：", missed.join("、") || "無"); fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, "rows.json"), J(rows));
    B.close(); setTimeout(() => process.exit(0), 400);
  }
})();
