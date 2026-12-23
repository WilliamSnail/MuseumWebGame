// 背景資料回來的重畫（web/src/core/quiet_render.js）：框捲到哪裡要留住、好幾次併成壹次
const assert = require("assert");
(async () => {
  const { scrollMarks, scrollBack, keepScroll, quietQueue, pressWatch } = await import("../../web/src/core/quiet_render.js");
  const el = (tag, cls, y = 0, x = 0) => ({ tagName: tag.toUpperCase(), className: cls, scrollTop: y, scrollLeft: x });
  const root = list => ({ querySelectorAll: () => list });
  // 重畫前：外框捲到 300、頁籤列往右捲 40；有兩個同名的框，第二個捲過
  const before = [el("div", "bank-stage", 300), el("div", "bank-tabs", 0, 40), el("ul", "bank-who"), el("ul", "bank-who", 12), el("div", "plain")];
  const marks = scrollMarks(root(before));
  assert.equal(marks.length, 3, "只記捲過的框");
  // 重畫後：新的元素，class 多了 on（狀態），還是同壹個框
  const after = [el("div", "bank-stage"), el("div", "on bank-tabs"), el("ul", "bank-who"), el("ul", "bank-who"), el("div", "plain")];
  assert.equal(scrollBack(root(after), marks), 3);
  assert.equal(after[0].scrollTop, 300, "外框捲回原本的位置");
  assert.equal(after[1].scrollLeft, 40, "頁籤列左右捲的也留住（class 多了 on 也認得）");
  assert.equal(after[2].scrollTop, 0, "同名的照順序對：第壹個沒捲過");
  assert.equal(after[3].scrollTop, 12, "同名的照順序對：第二個捲回 12");
  // 換了頁籤：框的名字不壹樣，就不硬捲
  const other = [el("div", "bank-stage bank-fx")];
  assert.equal(scrollBack(root(other), marks), 0, "不是同壹個框不捲");
  assert.deepEqual(scrollMarks(null), []);
  // 按「領」之後重畫：整塊換新，捲動的位置留著（任務板，12-12）
  let now = [el("div", "td-body", 480)];
  const panel = { querySelectorAll: () => now };
  assert.equal(keepScroll(panel, () => { now = [el("div", "td-body")]; }), 1);
  assert.equal(now[0].scrollTop, 480, "領完停在原本的地方");
  now = [el("div", "td-body")];
  assert.equal(keepScroll(panel, () => { now = [el("div", "td-body")]; }), 0, "沒捲過就不動");
  // 「往下滑還有」的提示（ui_scrollhint.js）會替捲得動的框加 class；新的框還沒有，也要認得出是同壹個
  const fs = require("fs"), path = require("path");
  const hint = fs.readFileSync(path.join(__dirname, "../../web/src/core/ui_scrollhint.js"), "utf8");
  const added = [...new Set([...hint.matchAll(/classList\.(?:add|toggle)\("(s[xy][\w-]*)"/g)].map(m => m[1]))];
  assert.ok(added.length >= 5, "讀得到提示加的 class");
  now = [el("div", "td-body " + added.join(" "), 300)];
  assert.equal(keepScroll(panel, () => { now = [el("div", "td-body")]; }), 1, "加了提示的 class 也認得");
  assert.equal(now[0].scrollTop, 300);
  // 這三個面板領完會整塊重畫，都要用 keepScroll
  for (const f of ["ui_today.js", "ui_story.js", "ui_board.js"]) assert.ok(/keepScroll\(m\.surface/.test(fs.readFileSync(path.join(__dirname, "../../web/src/panels", f), "utf8")), f + " 重畫要留住捲動位置");
  // 併成壹次
  let runs = 0, pend = null;
  assert.throws(() => quietQueue(() => {}), /等幾毫秒/, "漏寫時間要當場壞掉");
  const q = quietQueue(() => { runs++; }, 150, (f) => { pend = f; return 1; });
  q(); q(); q();
  assert.equal(runs, 0, "還沒到時間不跑");
  pend(); assert.equal(runs, 1, "叫了三次只跑壹次");
  q(); pend(); assert.equal(runs, 2, "跑完之後再叫會再跑");
  // 手指按著的時候不重畫（12-23，玩家回報「點不太到」：按下和放開之間按鈕被換掉，那壹下不算）
  const on = {}; let t = 1000;
  const held = pressWatch({ addEventListener: (ev, f) => { on[ev] = f; } }, () => t);
  assert.equal(held(), false, "沒按");
  on.pointerdown(); t += 200; assert.equal(held(), true, "按著");
  on.pointerup(); t += 20; assert.equal(held(), true, "剛放開，click 還沒走完");
  t += 100; assert.equal(held(), false, "放開壹陣子就可以畫");
  on.pointerdown(); t += 5000; assert.equal(held(), false, "按太久就不等，免得畫面壹直不更新");
  on.pointercancel(); t += 100; assert.equal(held(), false, "改成滑動也算放開");
  assert.ok(/quietDraw\([^\n]*pressing, again: refreshQuiet/.test(fs.readFileSync(path.join(__dirname, "../../web/src/core/ui_core.js"), "utf8")), "refreshQuiet 要看手指有沒有按著");
  { // 視窗換大小：底下整層換掉，蓋在上面的小視窗要是同壹個、沒被拿下來過（12-23 找人的單子不見、之後按不動）
    const { swapUnder } = await import("../../web/src/core/quiet_render.js"), off = [], host = { children: [], prepend(x) { this.children.unshift(x); } }, mk = n => ({ n, remove() { off.push(n); host.children = host.children.filter(c => c !== this); } }), a = mk("舊的"), s = mk("單子"), b = mk("新的");
    host.children = [a, s]; swapUnder(host, b, [s]); assert.deepEqual(host.children, [b, s]); assert.deepEqual(off, ["舊的"]); swapUnder(host, a); assert.deepEqual(host.children, [a], "沒說要留就全部換掉");
    const src = f => fs.readFileSync(path.join(__dirname, "../../web/src/rooms/cellar", f), "utf8"); assert.ok(/box && !box\.isConnected\) close\(\)/.test(src("crate_people.js")), "單子被整頁換掉以後，再按「找人」要打得開"); assert.ok(/people\.shut\(\)/.test(src("crate_ui.js")), "走下去以前把單子關掉");
  }
  console.log("quiet_render ok");
})().catch(e => { console.error(e); process.exit(1); });
