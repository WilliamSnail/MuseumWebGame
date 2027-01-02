// 書的翻頁（web/src/core/ui_pageturn.js、fx/page_3d.js）：不能演也一定會換字、只換一次；出錯不會卡住；翻到一半又按、收起來會收乾淨
const fs = require("fs"), path = require("path"), assert = require("assert"), read = f => fs.readFileSync(path.join(__dirname, "..", "..", f), "utf8");
(async () => {
  let still = true; global.location = { hash: "", search: "" }; global.matchMedia = () => ({ matches: true }); /* 裝置設了「減少動態」：不看（12-27） */
  global.document = { hidden: false, body: { classList: { contains: c => still && c === "reduce-motion" } }, documentElement: { classList: { contains: () => false }, dataset: {} }, createElement: () => ({ getContext: () => null }), querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
  const { pageReady, turnPage } = await import("../../web/src/core/ui_pageturn.js"), book = { querySelector: () => null };
  let n = 0; pageReady(book); assert.equal(turnPage(book, 1, () => n++), false, "減少動態：不演"); assert.equal(n, 1, "字照樣換，只換一次");
  still = false; assert.equal(turnPage(book, 1, () => n++), false, "沒有顯示卡：不演"); assert.equal(n, 2);

  // 斜著拉：紙要順順轉正，不能拉過某一點就突然跳成直的；紙頂也不能超出透明框（會被切平）
  const { pageBend } = await import("../../web/src/fx/page_bend.js"), ROOM = +read("web/src/fx/page_3d.js").match(/ROOM = (\d+)/)[1];
  for (const [W, h] of [[686, 405], [970, 591], [324, 396], [466, 582], [382, 546]]) { // 後三種：攤開左右兩頁，翻的是半本寬的紙
    const fat = Math.max(20, Math.min(62, W * 0.1)), B = pageBend(W, h, { fat, lift: Math.min(1, 900 * 30 / (h / 2 + 30) / (2 * fat)), room: ROOM });
    for (const ay of [-h / 2, h / 2, 0, -h * 0.3]) for (const up of [50, 100, 150, 250, 350]) for (let x = W, was = null; x > -W; x -= 4) {
      const t = B.tame([x, ay + (ay > 0 ? -1 : 1) * up * Math.min(1, (W - x) / (W * 0.9))], ay), b = B.bend(t, ay), deg = Math.atan2(b.uy, b.ux) * 180 / Math.PI, say = `${W}×${h} 抓 ${Math.round(ay)} 斜 ${up}，x=${Math.round(x)}`;
      assert.ok(B.over(t, ay) < ROOM, say + "：超出透明框"); if (was != null && W - x > 40) assert.ok(Math.abs(deg - was) < 3, `${say}：拉 4 像素轉了 ${Math.abs(deg - was).toFixed(1)} 度`); was = deg;
    }
  }

  const ui = read("web/src/core/ui_pageturn.js"), fx = read("web/src/fx/page_3d.js"), room = read("web/src/core/ui_room.js"), css = read("web/src/css/core/ui.css");
  assert.ok(/import\("\.\.\/fx\/page_3d\.js"\)/.test(ui) && !/from "[^"]*(three|page_3d)/.test(ui + room), "three.js 翻開書才載");
  assert.equal((ui.match(/draw\(\);/g) || []).length, 2, "兩條路各換一次字：不能演、能演"); assert.ok(ui.indexOf("draw(); if (!old)") < ui.indexOf("x.pagePlay("), "先換字才演，不用等翻完");
  assert.ok(/now = null; t\.end\(\)/.test(ui) && /turnPage\(book, d, draw\) \{\s+stop\(\);/.test(ui), "翻到一半又按，上一張先收"); assert.ok(/!book\.isConnected\) \{ end\(\)/.test(fx) && /S\.end\(\); air\.remove\(\)/.test(fx), "書收起來就收乾淨");
  assert.ok(/\.page-air \{[^}]*pointer-events: none/.test(css) && /\.book-nav[^{]*\{[^}]*z-index: 6/.test(css), "翻的時候按鈕在最上面、按得到"); assert.ok(+fx.match(/TURN_SEC = ([\d.]+)/)[1] <= 0.8, "常常要按，不能慢");
  assert.ok(room.includes("turnPage(book, d, draw)"));
  // 拉著翻（決定 0309）
  const show = room.slice(room.indexOf("const show = d =>"), room.indexOf('const book = h("div", { class: "book"')), fill = room.slice(room.indexOf("const fill ="), room.indexOf("const draw ="));
  assert.ok(show && fill && !/onEnd|bookRead|snd\(|\bi \+?= /.test(fill + show.slice(0, show.indexOf("keep()"))), "只露出來、還沒翻過去：頁數不動、不算讀完、沒有聲音");
  assert.ok(/keep\(\) \{[^\n]*i = Math\.max\(0, a\);[^\n]*draw\(true\)/.test(show) && !/\bi \+?= |draw\(/.test(show.slice(show.indexOf("drop()"), show.indexOf("keep()"))), "翻過去才算，彈回來不算");
  // 攤開左右兩頁（決定 0309）：只在夠寬的電腦；每本書可以指定怎麼攤開（layout）；讀到最後一頁只算一次
  assert.ok(/o\.layout !== "one" && window\.innerWidth > 760/.test(room) && /if \(last && !seen\) \{ seen = true;/.test(room), "一次一頁的書不攤開、讀完只算一次");
  for (const [f, k] of [["web/src/panels/ui_story.js", 'b.layout || "one"'], ["web/src/panels/ui_story.js", 'def.reward.story.layout || "one"'], ["web/src/panels/ui_story.js", "st.layout"], ["web/src/rooms/ui_rooms_main.js", "b.layout"], ["web/src/panels/ui_themeshow.js", "N.layout"]]) assert.ok(read(f).includes("layout: " + k), f + "：要把怎麼攤開帶給 bookReader；每週的書沒寫就一次一頁");
  const books = [], walk = (x, at) => { if (!x || typeof x !== "object") return; if (Array.isArray(x.pages) && x.layout !== undefined) { assert.ok(["two", "right", "one"].includes(x.layout), at); books.push(x.layout); } Object.entries(x).forEach(([k, v]) => walk(v, at + "." + k)); }, dir = d => fs.readdirSync(d, { withFileTypes: true }).forEach(e => (e.isDirectory() ? dir(path.join(d, e.name)) : e.name.endsWith(".json") && walk(JSON.parse(fs.readFileSync(path.join(d, e.name), "utf8")), e.name)));
  dir(path.join(__dirname, "../../content/weeks")); walk((await import("../../shared/core/systems_text.js")).MORE_CHAPTERS, "MORE_CHAPTERS"); walk((await import("../../shared/story/themeshow.js")).SHOW_NOTES, "SHOW_NOTES"); const many = k => books.filter(x => x === k).length; assert.ok(many("right") >= 27 && many("one") >= 21, `指定怎麼攤開的書少了（放右邊 ${many("right")}、一次一頁 ${many("one")}），不要拿掉`);
  const { casWeekDef } = await import("../../shared/casino/week.js"), wk = JSON.parse(read("content/weeks/2026-W53/week.json")); assert.strictEqual(casWeekDef({ week: wk, days: {} }, "2026-W53", "2026-12-28").reward.story.layout, "one", "賭場的小故事整理過，layout 還在");
  assert.ok(/touch-action: pan-y/.test(css) && /pointercancel/.test(ui) && /visibilitychange/.test(ui), "直的照樣捲頁；被取消、切分頁會收掉");
  assert.ok(/if \(go\) t\.keep\(\); t\.sheet\.fly\(go\)/.test(ui) && /if \(!t\.sheet\) \{ if \(ok && dx \* t\.d < -40\) o\.flip/.test(ui), "放手才換字；沒有顯示卡：拉超過 40 像素直接換"); console.log("pageturn ok");
})().catch(e => { console.error(e); process.exit(1); });
