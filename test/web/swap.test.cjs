// 畫面交換的動畫（web/src/core/ui_swap.js）：不支援、減少動態、牆上找不到就直接換；換的事只做壹次；名字同時只有壹個；播到壹半又換不會亂
const assert = require("assert");
(async () => {
  let reduce = false, runs = [], wall = null;
  const cls = () => { const c = new Set(); return { add: (...x) => x.forEach(i => c.add(i)), remove: x => c.delete(x), contains: x => c.has(x) }; };
  const el = (rect = { width: 90, top: 100, bottom: 220 }) => ({ style: { viewTransitionName: "" }, classList: cls(), getBoundingClientRect: () => rect });
  const pic = (key, f) => ({ dataset: { pic: key }, querySelector: () => f, asked: 0, dispatchEvent() { this.asked++; } });
  const screen = el();
  global.innerHeight = 700; global.matchMedia = () => ({ matches: true }); /* 裝置設了「減少動態」：照演（12-27） */ global.requestAnimationFrame = f => f();
  global.document = { hidden: false, addEventListener() {}, body: { classList: { contains: c => reduce && c === "reduce-motion" } }, documentElement: { dataset: {}, style: { setProperty() {} } }, querySelectorAll: () => (wall ? [wall] : []), querySelector: () => screen };
  const start = change => { let done; const t = { ready: Promise.reject(new Error("跳過")), finished: new Promise(r => { done = r; }), done: () => done() }; t.updateCallbackDone = Promise.resolve().then(change); runs.push(t); return t; };
  const { swap, walk, zoomIn, zoomOut } = await import("../../web/src/core/ui_swap.js"), html = document.documentElement, tick = () => new Promise(r => setTimeout(r, 0));
  let n = 0; swap("x", () => n++); assert.equal(n, 1, "不支援：馬上換"); assert.equal(html.dataset.vt, undefined);
  document.startViewTransition = start;
  reduce = true; swap("x", () => n++); assert.equal(n, 2, "減少動態：馬上換"); reduce = false;
  document.hidden = true; swap("x", () => n++); assert.equal(n, 3, "分頁在背景：馬上換"); document.hidden = false; assert.equal(runs.length, 0);

  const layer = el(), art = el(), f = el(); let put = 0;
  await zoomIn("w:a", layer, art, () => put++); assert.equal(put, 1); assert.ok(layer.classList.contains("in") && !layer.classList.contains("flown")); assert.equal(runs.length, 0, "牆上沒有這壹件：照原本的樣子");
  wall = pic("w:a", el({ width: 90, top: 900, bottom: 990 })); await zoomIn("w:a", layer, art, () => put++); assert.equal(runs.length, 0, "捲到看不見：不飛");

  wall = pic("w:a", f); const p = zoomIn("w:a", layer, art, () => put++); assert.equal(f.style.viewTransitionName, "vt-art"); assert.equal(html.dataset.vt, "zoom");
  await p; assert.equal(put, 3); assert.ok(layer.classList.contains("flown")); assert.ok(wall.asked, "牆先算好大小"); assert.deepEqual([f, art].map(x => x.style.viewTransitionName), ["", "vt-art"], "名字交給大圖，牆上的拿掉");
  // 還沒飛完就關掉：上壹段的收尾不能把新的名字拿掉
  screen.classList.add("enter"); let shut = 0; zoomOut("w:a", art, () => shut++); runs[0].done(); await tick();
  assert.equal(shut, 1); assert.equal(html.dataset.vt, "zoom"); assert.deepEqual([f, art].map(x => x.style.viewTransitionName), ["vt-art", ""]); assert.ok(!screen.classList.contains("enter"), "後面的房間不再滑壹次");
  runs[1].done(); await tick(); assert.equal(html.dataset.vt, undefined); assert.equal(f.style.viewTransitionName, "", "播完收乾淨");
  wall = null; zoomOut("w:a", art, () => shut++); assert.equal(shut, 2); assert.equal(runs.length, 2);
  // 換房間：換的事只做壹次、換好就把「進房間」的淡入拿掉（只留壹個動畫）
  screen.classList.add("enter"); let rooms = 0; walk(() => rooms++); assert.equal(html.dataset.vt, "room"); await tick(); assert.equal(rooms, 1); assert.ok(!screen.classList.contains("enter"));
  runs[2].done(); await tick(); assert.equal(html.dataset.vt, undefined);
  // 很慢的手機：拍照多等太久兩次，之後直接換；換房間自己花的時間不算
  let clock = 0; const real = performance.now; performance.now = () => clock; const slowStart = (own, wait) => { document.startViewTransition = change => { const t = { finished: Promise.resolve(), updateCallbackDone: Promise.resolve().then(change) }; t.ready = t.updateCallbackDone.then(() => { clock += wait; }); runs.push(t); return t; }; return () => { clock += own; rooms++; }; };
  const go1 = async (own, wait) => { walk(slowStart(own, wait)); await tick(); await tick(); }; rooms = 0;
  await go1(900, 50); await go1(900, 50); await go1(10, 260); assert.equal(runs.length, 6, "還會播"); await go1(10, 260); await go1(10, 260); assert.equal(runs.length, 7, "慢兩次就不播了"); assert.equal(rooms, 5, "房間照樣有換"); performance.now = real; rooms = 1; runs.length = 3;
  reduce = true; walk(() => rooms++); assert.equal(rooms, 2, "減少動態：馬上換"); assert.equal(runs.length, 3);
  console.log("swap ok");
})().catch(e => { console.error(e); process.exit(1); });
