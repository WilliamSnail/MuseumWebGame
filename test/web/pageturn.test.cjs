// 書的翻頁（web/src/core/ui_pageturn.js、fx/page_3d.js）：不能演也一定會換字、只換一次；出錯不會卡住；翻到一半又按、收起來會收乾淨
const fs = require("fs"), path = require("path"), assert = require("assert"), read = f => fs.readFileSync(path.join(__dirname, "..", "..", f), "utf8");
(async () => {
  let still = true; global.location = { hash: "", search: "" }; global.matchMedia = () => ({ matches: true }); /* 裝置設了「減少動態」：不看（12-27） */
  global.document = { hidden: false, body: { classList: { contains: c => still && c === "reduce-motion" } }, documentElement: { classList: { contains: () => false }, dataset: {} }, createElement: () => ({ getContext: () => null }), querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
  const { pageReady, turnPage } = await import("../../web/src/core/ui_pageturn.js"), book = { querySelector: () => null };
  let n = 0; pageReady(book); assert.equal(turnPage(book, 1, () => n++), false, "減少動態：不演"); assert.equal(n, 1, "字照樣換，只換一次");
  still = false; assert.equal(turnPage(book, 1, () => n++), false, "沒有顯示卡：不演"); assert.equal(n, 2);

  const ui = read("web/src/core/ui_pageturn.js"), fx = read("web/src/fx/page_3d.js"), room = read("web/src/core/ui_room.js"), css = read("web/src/css/core/ui.css");
  assert.ok(/import\("\.\.\/fx\/page_3d\.js"\)/.test(ui) && !/from "[^"]*(three|page_3d)/.test(ui + room), "three.js 翻開書才載");
  assert.equal((ui.match(/draw\(\);/g) || []).length, 2, "兩條路各換一次字：不能演、能演"); assert.ok(ui.indexOf("draw(); if (!old)") < ui.indexOf("x.pagePlay("), "先換字才演，不用等翻完");
  assert.ok(/if \(now\) \{ now\.end\(\);/.test(ui), "翻到一半又按，上一張先收"); assert.ok(/!book\.isConnected\) \{ end\(\)/.test(fx) && /S\.end\(\); air\.remove\(\)/.test(fx), "書收起來就收乾淨");
  assert.ok(/\.page-air \{[^}]*pointer-events: none/.test(css) && /\.book-nav[^{]*\{[^}]*z-index: 6/.test(css), "翻的時候按鈕在最上面、按得到"); assert.ok(+fx.match(/TURN_SEC = ([\d.]+)/)[1] <= 0.8, "常常要按，不能慢");
  assert.ok(room.includes("turnPage(book, d, draw)")); console.log("pageturn ok");
})().catch(e => { console.error(e); process.exit(1); });
