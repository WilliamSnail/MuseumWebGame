// 銀行資料壹直在更新的時候，還好不好用（npm run bank:live，12-23；約壹分鐘，要瀏覽器，不在 npm test）。改了 quiet_patch.js、quiet_render.js、銀行的外框，上線前跑。
//   1 按著的時候剛好更新，那壹下算不算：用真的滑鼠事件，按下 → 更新 → 放開，連試三支股票。
//   更新沒有真的發生（價錢變了畫面沒跟著變）、網頁自己報錯，都算沒過：12-23 量舊版時網頁壹直出錯、壹次都沒重畫，卻印「都過了」。
//   2 連續更新 40 次（壹半有變、壹半沒變）：計時器有沒有變多、會捲的框是不是同壹個、位置和鍵盤焦點還在不在、每次花多久。
// 用法：npm run bank:live [-- --url http://localhost:5173 --times 40]
const U = require("./ui_check.cjs"), { SIZES } = require("./ui_reach.cjs"), { low, waitTurn } = require("../dev/heavy.cjs"), CASE = require("./bank_cases.cjs");
const sleep = ms => new Promise(r => setTimeout(r, ms));
// 頁面載入前就先數計時器、記網頁報的錯、記每次背景更新花多久（refreshQuiet 等 150 毫秒才畫，只算畫的那壹段，連重新排版壹起算；新舊版都走這條）
const COUNT = "performance.setResourceTimingBufferSize(3000); window.__err = []; addEventListener('error', e => /ResizeObserver loop/.test(e.message) || __err.push(e.message)); addEventListener('unhandledrejection', e => __err.push(String(e.reason && e.reason.message || e.reason))); window.__ms = []; { const s = setTimeout; window.setTimeout = (f, t, ...x) => s(t === 150 && typeof f === 'function' ? () => { const a = performance.now(); try { f(); } finally { void document.body.offsetHeight; __ms.push(performance.now() - a); } } : f, t, ...x); } window.__iv = new Set(); { const a = setInterval, b = clearInterval; window.setInterval = (f, t, ...x) => { const i = a(f, t, ...x); __iv.add(i); return i; }; window.clearInterval = i => { __iv.delete(i); b(i); }; }";
const core = `await ${CASE.MOD}("/src/core/ui_core.js")`, dom = `await ${CASE.MOD}("/src/core/ui_dom.js")`;
// 叫壹次背景更新，等它真的畫完
const refresh = `(async () => { const n = __ms.length; (${core}).refreshQuiet(); for (let i = 0; i < 100 && __ms.length === n; i++) await new Promise(r => setTimeout(r, 20)); return __ms.length > n; })()`;
// 最後一格：這一頁上有沒有股價。財報是每天結一次的帳，不會跟著股價變，只看有沒有真的重畫
const PAGES = [["d1440", "股票", ".bank-stk-list", true], ["p375", "股票", ".bank-stage", true], ["p375", "財報", ".bank-stage", false]];

async function open(B, base, size, page, box) {
  const [w, h, m] = SIZES[size];
  await B.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: !!m });
  await B.send("Page.navigate", { url: "about:blank" }); await sleep(100);
  await B.send("Page.navigate", { url: `${base}/?live=${Date.now()}#bank:${encodeURIComponent(page)}` });
  for (let i = 0; i < 60 && !(await B.evaluate(`!!document.querySelector(${JSON.stringify(box)} + " button")`).catch(() => false)); i++) await sleep(500); // 電腦忙的時候五秒還沒載完，按的那項就變成「0 次中 0 次」也算過（12-23）
  await sleep(1500);
  await B.evaluate("document.body.classList.add('orient-skip')"); await B.evaluate(U.DISMISS); await sleep(500);
}
async function pressTest(B) {
  const names = JSON.parse(await B.evaluate("JSON.stringify([...document.querySelectorAll('.bank-row.stock')].slice(1, 4).map(x => x.querySelector('b').textContent))")), got = [];
  for (const n of names) {
    const p = JSON.parse(await B.evaluate(`(() => { const e = [...document.querySelectorAll('.bank-row.stock')].find(x => x.querySelector('b').textContent === ${JSON.stringify(n)}); e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return JSON.stringify([r.left + 60, r.top + r.height / 2]); })()`));
    const ev = (type, on) => B.send("Input.dispatchMouseEvent", { type, x: p[0], y: p[1], button: on ? "left" : "none", buttons: type === "mousePressed" ? 1 : 0, clickCount: on ? 1 : 0 });
    await ev("mouseMoved"); await ev("mousePressed", 1); await sleep(60); await B.evaluate(`(async () => { (${core}).refreshQuiet(); })()`); await sleep(260); await ev("mouseReleased", 1); await sleep(600);
    got.push((await B.evaluate("document.querySelector('.bank-sv-name b').textContent")) === n);
  }
  return got;
}
const manyTest = (B, box, times) => B.evaluate(`(async () => { const { UI } = ${dom}, { change } = ${CASE.PAGE}, wait = ms => new Promise(r => setTimeout(r, ms)), at = () => document.querySelector(${JSON.stringify(box)});
  const b0 = at(); b0.scrollTop = 200; const btn = [...b0.querySelectorAll("button")].filter(x => x.getClientRects().length)[2]; if (btn) btn.focus({ preventScroll: true });
  const key = e => (e.innerText || "").replace(/[\\d.,%▲▼－]+/g, "").trim(), f0 = btn ? key(btn) : "", y0 = b0.scrollTop, iv0 = __iv.size, base = structuredClone(UI.bankHall); let moved = 0, drew = 0, shown = 0; __ms.length = 0;
  for (let i = 0; i < ${times}; i++) { const v = structuredClone(base); change[["沒變", "沒變", "價錢", "價錢"][i % 4]](v); /* 壹半跟上壹次壹樣、壹半有變 */ UI.bankHall = v; UI.bankAt = Date.now(); const was = at(), old = at().textContent, same = i % 4 !== 2 && i % 4 !== 0; if (await ${refresh}) drew++; if (!same && at().textContent !== old) shown++; if (at() !== was) moved++; await wait(15); }
  await wait(2500); return { iv0, iv1: __iv.size, moved, y0, y1: at().scrollTop, focus: !!f0 && key(document.activeElement) === f0, f0, twins: [...document.querySelectorAll("#room button")].filter(x => key(x) === f0).length, drew, shown, err: __err.slice(0, 3), ms: [...__ms].sort((a, b) => a - b).map(x => +x.toFixed(1)) }; })()`);

async function main() {
  const a = process.argv.slice(2), val = (k, d) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : d; }, times = +val("--times", 40);
  low(); waitTurn("銀行更新檢查");
  let srv = null, base = val("--url", null); if (!base) { srv = await U.startServer(await U.freePort()); base = srv.url; }
  const B = await U.openBrowser(true); let bad = 0; const say = (ok, t) => { if (!ok) bad++; console.log(`${ok ? "✓" : "✗"} ${t}`); };
  try {
    await B.send("Page.addScriptToEvaluateOnNewDocument", { source: COUNT });
    for (const [size, page, box, priced] of PAGES) {
      await open(B, base, size, page, box);
      if (page === "股票" && size === "d1440") { const g = await pressTest(B); say(g.length === 3 && g.every(Boolean), `按著的時候剛好更新：${g.length} 次中 ${g.filter(Boolean).length} 次${g.length === 3 ? "" : "（要試到三次才算有測）"}`); }
      const r = await manyTest(B, box, times), n = `${page}（${size}）更新 ${times} 次`;
      say(r.drew === times && (r.shown > 0 || !priced) && !r.err.length, `${n}：真的重畫 ${r.drew} 次、畫面跟著價錢變 ${r.shown} 次${r.err.length ? "；網頁報錯：" + r.err.join("｜") : ""}`);
      say(r.iv1 <= r.iv0 + 1, `${n}：計時器 ${r.iv0} → ${r.iv1} 個`); say(!r.moved, `${n}：會捲的框被換掉 ${r.moved} 次`); say(Math.abs(r.y1 - r.y0) < 3, `${n}：捲到 ${r.y0} → ${r.y1}`); say(r.focus, `${n}：鍵盤焦點${r.focus ? "還在" : `掉了（停在「${r.f0}」，整頁有 ${r.twins} 顆同樣的字）`}`); console.log(`  每次中間值 ${r.ms[r.ms.length >> 1]} 毫秒、最慢 ${r.ms[r.ms.length - 1]}`);
    }
  } finally { B.close(); if (srv) srv.proc.kill(); }
  console.log(bad ? `\n${bad} 項沒過` : "\n都過了"); process.exit(bad ? 1 : 0);
}
module.exports = { PAGES, COUNT };
if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
