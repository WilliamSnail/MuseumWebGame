// 平板直拿有沒有真的換成手機的排法、換不換得回來（web/src/core/ui_orient.js 的 watchTablet）。判斷本身的測試在 test/web/orient.test.cjs，這支是真的開瀏覽器走一遍。
// 先開網頁，再跑：node tools/check/tablet_view.cjs [--url http://localhost:5501] [--hash lobby]。要瀏覽器，不在 npm test。
// 走：直拿 → 兩指放大 → 打字（鍵盤把視窗變矮）→ 轉橫 → 轉回來 → 分割畫面變窄；另外看手機和電腦窄視窗不會被換。真的平板還是要有人開一次。
const U = require("./ui_check.cjs");
const sleep = ms => new Promise(r => setTimeout(r, ms)), a = process.argv.slice(2), val = (k, d) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : d; };
async function main() {
  const base = val("--url", "http://localhost:5501"), hash = val("--hash", "lobby"), B = await U.openBrowser(true); let bad = 0;
  const size = async (w, h, touch, up = h > w) => { await B.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: touch, screenOrientation: { type: up ? "portraitPrimary" : "landscapePrimary", angle: up ? 0 : 90 } }); await B.send("Emulation.setTouchEmulationEnabled", { enabled: touch, maxTouchPoints: touch ? 5 : 0 }); await sleep(900); };
  const open = async () => { await B.send("Page.navigate", { url: "about:blank" }); await sleep(80); await B.send("Page.navigate", { url: `${base}/?tv=${Date.now()}#${hash}` }); await sleep(4000); };
  const see = async (name, want) => { const r = await B.evaluate("({ w: innerWidth, phone: matchMedia('(max-width: 760px)').matches, over: document.scrollingElement.scrollWidth - document.scrollingElement.clientWidth, scale: +visualViewport.scale.toFixed(2), real: Math.round(visualViewport.width * visualViewport.scale) })"), ok = r.w === want && r.over <= 1; if (!ok) bad++; console.log(`${ok ? "✓" : "✗"} ${name}：排版寬 ${r.w}（要 ${want}）、${r.phone ? "手機" : "電腦"}的排法、放大 ${r.scale}、視窗真的寬 ${r.real}${r.over > 1 ? `、左右多出 ${r.over}px` : ""}`); return r; };
  try {
    await size(820, 1106, true); await open(); const first = await see("平板直拿", 600);
    await B.send("Emulation.setPageScaleFactor", { pageScaleFactor: first.scale * 1.5 }); await sleep(600); const z = await see("兩指放大", 600); if (!(z.scale > first.scale * 1.2)) { bad++; console.log("✗ 放大沒有作用"); } await B.send("Emulation.setPageScaleFactor", { pageScaleFactor: first.scale }); await sleep(400);
    await size(820, 640, true, true); await see("打字，鍵盤把視窗變矮", 600);
    await size(1106, 820, true); await see("轉成橫的", 1106); await size(820, 1106, true); await see("轉回直的", 600);
    await size(410, 1106, true); await see("分割畫面變窄", 410);
    await size(375, 740, true); await open(); await see("手機", 375); await size(820, 1106, false); await open(); await see("電腦的窄視窗", 820);
  } finally { B.close(); }
  console.log(bad ? `有 ${bad} 件不對` : "全部都過"); process.exit(bad ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(1); });
