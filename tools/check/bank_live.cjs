// 銀行資料壹直在更新的時候，還好不好用（npm run bank:live，12-23；約壹分鐘，要瀏覽器，不在 npm test）。改了 quiet_patch.js、quiet_render.js、銀行的外框，上線前跑。
//   1 按著的時候剛好更新，那壹下算不算：用真的滑鼠事件，按下 → 更新 → 放開，連試三支股票。
//   2 連續更新 40 次（壹半有變、壹半沒變）：計時器有沒有變多、會捲的框是不是同壹個、位置和鍵盤焦點還在不在、每次花多久。
// 12-23 改之前的版本量到：1 三次都沒中；2 計時器從 6 個變 46 個、捲動框換掉 40 次、焦點掉了。數字寫在那天的日誌。
// 用法：npm run bank:live [-- --url http://localhost:5173 --times 40]
const U = require("./ui_check.cjs"), { SIZES } = require("./ui_reach.cjs"), { low, waitTurn } = require("../dev/heavy.cjs");
const sleep = ms => new Promise(r => setTimeout(r, ms));
// 頁面載入前就先數計時器
const COUNT = "window.__iv = new Set(); { const a = setInterval, b = clearInterval; window.setInterval = (f, t, ...x) => { const i = a(f, t, ...x); __iv.add(i); return i; }; window.clearInterval = i => { __iv.delete(i); b(i); }; }";
const core = 'await import("/src/core/ui_core.js")', refresh = `(async () => { const c = ${core}; if (c.refreshNow) c.refreshNow(); else { c.refreshQuiet(); await new Promise(r => setTimeout(r, 170)); } })()`;
const PAGES = [["d1440", "股票", ".bank-stk-list"], ["p375", "財報", ".bank-stage"]];

async function open(B, base, size, page) {
  const [w, h, m] = SIZES[size];
  await B.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: !!m });
  await B.send("Page.navigate", { url: "about:blank" }); await sleep(100);
  await B.send("Page.navigate", { url: `${base}/?live=${Date.now()}#bank:${encodeURIComponent(page)}` }); await sleep(5000);
  await B.evaluate("document.body.classList.add('orient-skip')"); await B.evaluate(U.DISMISS); await sleep(500);
}
async function pressTest(B) {
  const names = JSON.parse(await B.evaluate("JSON.stringify([...document.querySelectorAll('.bank-row.stock')].slice(1, 4).map(x => x.querySelector('b').textContent))")), got = [];
  for (const n of names) {
    const p = JSON.parse(await B.evaluate(`(() => { const e = [...document.querySelectorAll('.bank-row.stock')].find(x => x.querySelector('b').textContent === ${JSON.stringify(n)}); e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return JSON.stringify([r.left + 60, r.top + r.height / 2]); })()`));
    const ev = (type, on) => B.send("Input.dispatchMouseEvent", { type, x: p[0], y: p[1], button: on ? "left" : "none", buttons: type === "mousePressed" ? 1 : 0, clickCount: on ? 1 : 0 });
    await ev("mouseMoved"); await ev("mousePressed", 1); await sleep(60); await B.evaluate(`import("/src/core/ui_core.js").then(m => { m.refreshQuiet(); })`); await sleep(260); await ev("mouseReleased", 1); await sleep(600);
    got.push((await B.evaluate("document.querySelector('.bank-sv-name b').textContent")) === n);
  }
  return got;
}
const manyTest = (B, box, times) => B.evaluate(`(async () => { const { UI } = await import("/src/core/ui_dom.js"), wait = ms => new Promise(r => setTimeout(r, ms)), at = () => document.querySelector(${JSON.stringify(box)});
  const b0 = at(); b0.scrollTop = 200; const btn = [...b0.querySelectorAll("button")].filter(x => x.getClientRects().length)[2]; if (btn) btn.focus({ preventScroll: true });
  const key = e => (e.innerText || "").replace(/[\\d.,%▲▼－]+/g, "").trim(), f0 = btn ? key(btn) : "", y0 = b0.scrollTop, iv0 = __iv.size, base = structuredClone(UI.bankHall); let ms = 0, moved = 0;
  for (let i = 0; i < ${times}; i++) { const v = structuredClone(base); if (i % 2 && v.stocks) v.stocks.list.forEach((s, k) => { if (k % 4 === 0) s.price = +(s.price * (1 + i / 500)).toFixed(2); }); UI.bankHall = v; UI.bankAt = Date.now(); const was = at(), t = performance.now(); await ${refresh}; ms += performance.now() - t; if (at() !== was) moved++; await wait(15); }
  await wait(2500); return { iv0, iv1: __iv.size, moved, y0, y1: at().scrollTop, focus: !!f0 && key(document.activeElement) === f0, ms: +(ms / ${times}).toFixed(1) }; })()`);

async function main() {
  const a = process.argv.slice(2), val = (k, d) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : d; }, times = +val("--times", 40);
  low(); waitTurn("銀行更新檢查");
  let srv = null, base = val("--url", null); if (!base) { srv = await U.startServer(await U.freePort()); base = srv.url; }
  const B = await U.openBrowser(true); let bad = 0; const say = (ok, t) => { if (!ok) bad++; console.log(`${ok ? "✓" : "✗"} ${t}`); };
  try {
    await B.send("Page.addScriptToEvaluateOnNewDocument", { source: COUNT });
    for (const [size, page, box] of PAGES) {
      await open(B, base, size, page);
      if (page === "股票") { const g = await pressTest(B); say(g.every(Boolean), `按著的時候剛好更新：${g.length} 次中 ${g.filter(Boolean).length} 次`); }
      const r = await manyTest(B, box, times), n = `${page}（${size}）更新 ${times} 次`;
      say(r.iv1 <= r.iv0 + 1, `${n}：計時器 ${r.iv0} → ${r.iv1} 個`); say(!r.moved, `${n}：會捲的框被換掉 ${r.moved} 次`); say(Math.abs(r.y1 - r.y0) < 3, `${n}：捲到 ${r.y0} → ${r.y1}`); say(r.focus, `${n}：鍵盤焦點${r.focus ? "還在" : "掉了"}`); console.log(`  每次 ${r.ms} 毫秒`);
    }
  } finally { B.close(); if (srv) srv.proc.kill(); }
  console.log(bad ? `\n${bad} 項沒過` : "\n都過了"); process.exit(bad ? 1 : 0);
}
module.exports = { PAGES, COUNT };
if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
