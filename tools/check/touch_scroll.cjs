// 手機觸控檢查：用手指上下滑、按住，看捲不捲得動（模擬真的手指，不是滑鼠；12-24，介面設計原則：手指放在哪裡往上推都要捲得動）
//   node tools/check/touch_scroll.cjs --screen pillow --at ".pl-stage" [--size 375x560] [--url http://localhost:5501]
//   --at 可以給好幾次：手指放在那個東西的正中間往上推 160px，印出哪個框捲了多少。0＝滑不動
//   --hold ".pl-stage" --watch "一段 JS"   按住 0.8 秒再放開，印出按之前、按著、放開後那段 JS 的值
//   --screen a,b,c 可以好幾個。--parts：不用寫 --at，自動把主區（.onescreen-main）裡每一塊都推一次；外層沒東西可捲的寫「不用捲」，兩層一起動的算錯
//   --js "一段 JS"   量之前先跑（可以給好幾次）
// 視窗要矮到有東西可以捲（預設 375×560），不然本來就不會動。沒給 --url 就自己開 dev server，做完關掉。
const U = require("./ui_check.cjs"), { turned } = require("./ui_reach.cjs");
const sleep = ms => new Promise(r => setTimeout(r, ms));

// 記下每個捲得動的框現在捲到哪；回頭比就知道是誰動了
const MARK = `(() => { window.__sc = [document.scrollingElement, ...document.querySelectorAll("body *")].filter(e => e.scrollHeight > e.clientHeight + 4 && (e === document.scrollingElement || /auto|scroll/.test(getComputedStyle(e).overflowY))).map(e => { e.scrollTop = 0; return [e, e.scrollTop]; }); return __sc.map(([e]) => (e === document.scrollingElement ? '整頁' : '.' + [...e.classList].join('.')) + '（多 ' + (e.scrollHeight - e.clientHeight) + 'px，' + getComputedStyle(e).overflowY + '）').join('、') || '沒有'; })()`;
const MOVED = `__sc.filter(([e, y]) => Math.abs(e.scrollTop - y) > 3).map(([e, y]) => (e === document.scrollingElement ? "整頁" : "." + [...e.classList].join(".")) + " " + Math.round(e.scrollTop - y) + "px").join("、")`;
// 東西在捲動框外面、手指碰不到：先捲進來；那時已經捲到底了，改成往下滑
const SHOW = s => `(() => { const e = document.querySelector(${JSON.stringify(s)}); if (!e) return 0; const b = e.getBoundingClientRect(), t = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); if (t && (e.contains(t) || t.contains(e))) return 0; e.scrollIntoView({ block: "center", behavior: "instant" }); __sc.forEach(x => { x[1] = x[0].scrollTop; }); return 1; })()`;
const spot = s => `(() => { const e = document.querySelector(${JSON.stringify(s)}); if (!e) return null; const b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; })()`;

// 主區每一塊做記號；看得到、而且外面有框可以捲的才量
const PARTS = `(() => { const out = []; document.querySelectorAll(".onescreen-main > *").forEach((e, i) => { const b = e.getBoundingClientRect(); if (b.width < 2 || b.height < 2) return; e.dataset.tp = i; let up = false; for (let x = e; x; x = x.parentElement) if (x.scrollHeight > x.clientHeight + 4 && (x === document.scrollingElement || /auto|scroll/.test(getComputedStyle(x).overflowY))) up = true; out.push([i, "." + [...e.classList].join("."), up]); }); return out; })()`;
async function main(args) {
  const all = k => args.flatMap((a, i) => (a === k ? [args[i + 1]] : [])), val = k => all(k)[0];
  const screens = (val("--screen") || "").split(",").filter(Boolean), [w, h] = (val("--size") || "375x560").split("x").map(Number);
  if (!screens.length || !(w && h)) throw new Error('用法：node tools/check/touch_scroll.cjs --screen pillow --at ".pl-stage"');
  const own = val("--url") ? null : await U.startServer(await U.freePort()), base = val("--url") || own.url;
  let B = null, bad = 0;
  try {
    B = await U.openBrowser(false);
    await B.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 2, mobile: true, screenOrientation: turned(w, h) });
    await B.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
    for (const screen of screens) {
    if (screens.length > 1) console.log(`── ${screen}`);
    await B.send("Page.navigate", { url: `${base}/?sz=${Date.now()}#${screen}` });
    await U.waitDrawn(B); await sleep(2500);
    await B.evaluate("document.body.classList.add('orient-skip')"); await B.evaluate(U.DISMISS); await sleep(300);
    const touch = (type, x, y) => B.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
    for (const js of all("--js")) { await B.evaluate(js); await sleep(900); }
    const names = {}, list = all("--at");
    if (args.includes("--parts")) for (const [i, name, up] of await B.evaluate(PARTS)) { if (up) { list.push(`[data-tp="${i}"]`); names[`[data-tp="${i}"]`] = name; } else console.log(`－ ${name}：不用捲`); }
    for (const at of list) {
      const n = await B.evaluate(MARK), down = await B.evaluate(SHOW(at)), p = await B.evaluate(spot(at));
      if (!p) { console.log(`✗ 找不到 ${at}`); bad++; continue; }
      await touch("touchStart", p[0], p[1]);
      for (let d = 10; d <= 160; d += 10) { await touch("touchMove", p[0], p[1] + (down ? d : -d)); await sleep(16); }
      await touch("touchEnd"); await sleep(600);
      const moved = await B.evaluate(MOVED);
      const two = moved.includes("、"); console.log(`${moved && !two ? "✓" : "✗"} ${two ? "兩層一起動：" : ""}手指放在 ${names[at] || at} 往${down ? "下拉" : "上推"}：${moved || `沒有動（這一頁捲得動的：${n}）`}`); if (!moved || two) bad++;
    }
    for (const at of all("--hold")) {
      const js = val("--watch") || "''"; await B.evaluate(MARK);
      const p = await B.evaluate(spot(at)), before = await B.evaluate(js);
      await touch("touchStart", p[0], p[1]); await sleep(800); const on = await B.evaluate(js);
      await touch("touchEnd"); await sleep(700);
      console.log(`按住 ${at}：之前 ${before}｜按著 ${on}｜放開 ${await B.evaluate(js)}`);
    }
    }
    for (const x of B.takeErrors()) { console.log(`✗ 頁面程式出錯：${x}`); bad++; }
  } finally { if (B) B.close(); if (own) own.proc.kill(); }
  return bad;
}
main(process.argv.slice(2)).then(n => process.exit(n ? 1 : 0), e => { console.error(`✗ ${e.message}`); process.exit(1); });
