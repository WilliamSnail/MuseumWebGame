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
  assert.ok(/now = null; t\.end\(\)/.test(ui) && /turnPage\(book, d, draw\) \{\s+stop\(\);/.test(ui), "翻到一半又按，上一張先收"); assert.ok(/!book\.isConnected\) \{ end\(\)/.test(fx) && /S\.end\(\); air\.remove\(\)/.test(fx), "書收起來就收乾淨");
  assert.ok(/\.page-air \{[^}]*pointer-events: none/.test(css) && /\.book-nav[^{]*\{[^}]*z-index: 6/.test(css), "翻的時候按鈕在最上面、按得到"); assert.ok(+fx.match(/TURN_SEC = ([\d.]+)/)[1] <= 0.8, "常常要按，不能慢");
  assert.ok(room.includes("turnPage(book, d, draw)"));
  // 拉著翻（決定 0309）
  const show = room.slice(room.indexOf("const show = d =>"), room.indexOf('const book = h("div", { class: "book"')), fill = room.slice(room.indexOf("const fill ="), room.indexOf("const draw ="));
  assert.ok(show && fill && !/onEnd|bookRead|snd\(|i \+=/.test(fill + show.slice(0, show.indexOf("keep()"))), "只露出來、還沒翻過去：頁數不動、不算讀完、沒有聲音");
  assert.ok(/keep\(\) \{[^\n]*i \+= d;[^\n]*draw\(true\)/.test(show) && !/i \+=|draw\(/.test(show.slice(show.indexOf("drop()"), show.indexOf("keep()"))), "翻過去才算，彈回來不算");
  assert.ok(/touch-action: pan-y/.test(css) && /pointercancel/.test(ui) && /visibilitychange/.test(ui), "直的照樣捲頁；被取消、切分頁會收掉");
  assert.ok(/if \(go\) t\.keep\(\); t\.sheet\.fly\(go\)/.test(ui) && /if \(!t\.sheet\) \{ if \(ok && dx \* t\.d < -40\) o\.flip/.test(ui), "放手才換字；沒有顯示卡：拉超過 40 像素直接換"); console.log("pageturn ok");
})().catch(e => { console.error(e); process.exit(1); });
