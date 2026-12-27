// 拿到徽章、配方、新材料的演出（web/src/core/ui_got.js、fx/got_3d.js）：挑哪幾樣、飛去哪、什麼時候不演、用完會收
const fs = require("fs"), path = require("path"), assert = require("assert"), read = f => fs.readFileSync(path.join(__dirname, "..", "..", f), "utf8");
(async () => {
  let still = false, crate = false, els = {}, made = 0; const box = (w, x = 10) => ({ getBoundingClientRect: () => ({ width: w, height: w, top: 5, bottom: 5 + w, left: x, right: x + w }) });
  global.innerWidth = 400; global.innerHeight = 700; global.location = { hash: "", search: "" }; global.matchMedia = () => ({ matches: true }); /* 裝置設了「減少動態」：照演（12-27） */
  global.document = { hidden: false, body: { append() {}, classList: { contains: c => still && c === "reduce-motion" } }, documentElement: { classList: { contains: () => false }, dataset: {} }, createElement: () => { made++; return { getContext: () => null, setAttribute() {}, remove() {} }; }, querySelector: s => (s === ".crate-canvas" && crate ? {} : null), querySelectorAll: s => Object.entries(els).filter(([k]) => s.includes(k)).map(([, v]) => v), addEventListener() {} };
  const { GOT_MAX, gotList, gotShow, homeOf } = await import("../../web/src/core/ui_got.js"), b = { type: "badge", id: "first", name: "第一隻" };
  assert.equal(gotList([b, b, b, b, b]).length, GOT_MAX, "一次最多三樣"); assert.deepEqual(gotList([{ type: "insp" }, { type: "chapter" }, null].filter(Boolean)), [], "靈感、章節不演"); assert.deepEqual(gotList(null), []);
  assert.deepEqual(gotList([{ type: "unlock", how: "deed", cat: "帽子" }]), [], "九頂鴨舌帽有自己的卡片"); assert.deepEqual(gotList([b, { type: "recipe", id: "r" }, { type: "unlock", cat: "帽子", how: "gift" }]).map(x => x.room), ["codex", "codex", "workshop"]);
  els = { ".nav-links [data-room": box(20), ".tb-menu": box(30) }; assert.equal(homeOf("codex"), els[".nav-links [data-room"], "有房間鈕就飛去房間鈕"); els[".nav-links [data-room"] = box(0); assert.equal(homeOf("codex"), els[".tb-menu"], "房間鈕收起來就飛去選單"); els = {}; assert.equal(homeOf("codex"), null);
  crate = true; made = 0; await gotShow([b]); assert.equal(made, 0, "在地下不演"); crate = false; still = true; await gotShow([b]); assert.equal(made, 0, "減少動態不演");
  const fx = read("web/src/fx/got_3d.js"), ui = read("web/src/core/ui_got.js"), core = read("web/src/core/ui_core.js"), css = read("web/src/css/fx/fx.css");
  assert.ok(/import\("\.\.\/fx\/got_3d\.js"\)/.test(ui) && !/from "[^"]*(three|got_3d)/.test(ui), "three.js 拿到東西才載"); assert.ok(/finally \{ host\.remove\(\)/.test(ui) && /S\.end\(\)/.test(fx), "演完會收"); assert.ok(core.includes("gotShow(events)")); assert.ok(/\.got-fly \{[^}]*pointer-events: none/.test(css), "不擋按鈕");
  assert.ok(+fx.match(/SEC = ([\d.]+)/)[1] <= 2, "一次不超過 2 秒"); console.log("got ok");
})().catch(e => { console.error(e); process.exit(1); });
