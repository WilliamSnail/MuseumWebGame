// 德州賭神版的道具演出（web/src/rooms/casino/holdem_item_fx.js）：該演的才演，顯影還沒演完不能先看到牌。
const { test } = require("node:test"), assert = require("node:assert");
const mod = import("../../web/src/rooms/casino/holdem_item_fx.js");
const view = (hi, o) => Object.assign({ pid: "p", hand: 3, seats: [], hi }, o), ring = { k: "ring", uid: "b" }, choco = { k: "choco", uid: "a" };
test("只演新的：剛坐下、換一手、一樣的樣子再來一次都不演", async () => {
  const { itemNews } = await mod;
  assert.deepEqual(itemNews(view({ pub: [ring] }), view({ pub: [ring, choco] })), { fresh: [choco], seen: null, rest: false });
  assert.equal(itemNews(null, view({ pub: [ring] })), null, "剛坐下、重新整理"); assert.equal(itemNews(view({ pub: [] }, { hand: 2 }), view({ pub: [ring] })), null, "換一手"); assert.equal(itemNews(view({ pub: [ring] }), view({ pub: [ring] })), null);
  assert.equal(itemNews(view(null), view(null)), null, "傳統版沒有道具");
});
test("自己戴眼鏡、後悔眼鏡：第一次看到才演", async () => {
  const { itemNews } = await mod, seen = { kind: "west", to: "b", cards: [1, 2] };
  assert.deepEqual(itemNews(view({ pub: [] }), view({ pub: [], seen })), { fresh: [], seen, rest: false }); assert.equal(itemNews(view({ pub: [], seen }), view({ pub: [], seen })), null);
  assert.equal(itemNews(view({ pub: [] }), view({ pub: [], rest: [5] })).rest, true); assert.equal(itemNews(view({ pub: [], rest: [5] }), view({ pub: [], rest: [5] })), null);
});
test("別人用了隱形眼鏡：畫面上什麼都不演", async () => {
  const { itemNews } = await mod;
  assert.equal(itemNews(view({ pub: [], west: false }), view({ pub: [], west: false })), null); assert.equal(itemNews(view({ pub: [], west: false }), view({ pub: [], west: true })), null, "打完才公布的那句也不演動作");
});
test("顯影演完以前先不翻牌；換一手就不藏", async () => {
  const { hideSeen } = await mod, v = view({ pub: [], seen: { kind: "us", to: "b", idx: 0, card: 7 } });
  assert.equal(hideSeen({ fxHide: 3 }, v).hi.seen, null); assert.equal(v.hi.seen.card, 7, "伺服器給的那份不能被改到"); assert.equal(hideSeen({ fxHide: 2 }, v), v); assert.equal(hideSeen({}, v), v); assert.equal(hideSeen({}, null), null);
});
test("戴哪款就演哪款：玉尾戒用舊的名字，每一款都有小圖和造型", async () => {
  const fs = require("node:fs"), path = require("node:path"), root = path.join(__dirname, "../.."), { ringKey } = await mod, { NUM } = await import("../../shared/core/config.js"), src = fs.readFileSync(path.join(root, "web/src/rooms/casino/holdem_rings_3d.js"), "utf8");
  assert.equal(ringKey(undefined), "ring"); assert.equal(ringKey("jade"), "ring"); assert.equal(ringKey("ruby"), "ring-ruby");
  for (const [k, r] of Object.entries(NUM.casino.rings.list)) {
    for (const p of ["item", "turn"]) assert.ok(fs.existsSync(path.join(root, `web/public/casino/${p}-${ringKey(k)}.webp`)), `${k} 少了 ${p} 的圖：tools/dev/shot/props_bake.cjs --only casino/${p}-${ringKey(k)}`);
    if (k !== "jade") assert.match(src.slice(src.indexOf(r.watch ? "const WATCH = {" : "const RINGS = {")), new RegExp(`\\n  ${k}\\(`), `${k} 沒有造型，或戒指和手錶放錯邊`);
  }
});
test("戒指和手錶都戴著：不管先按哪一樣，都是同一隻手，兩樣都在上面；兩個戒指、只戴一樣就照舊", async () => {
  globalThis.document = require("./fake_gl.cjs").doc; const { bothWorn } = await import("../../web/src/rooms/casino/holdem_act_3d.js"), { watchArm } = await import("../../web/src/rooms/casino/holdem_things_3d.js");
  assert.equal(bothWorn("ring-ruby", "ring-gear"), "ring-gear+ring-ruby"); assert.equal(bothWorn("ring-gear", "ring-ruby"), "ring-gear+ring-ruby"); assert.equal(bothWorn("ring", "ring-gold"), "ring-gold+ring");
  for (const [k, also] of [["ring"], ["ring-gold"], ["ring", "ring-ruby"], ["ring-gold", "ring-gear"], ["choco", "ring-gold"]]) assert.equal(bothWorn(k, also), "", k + "、" + also);
  assert.equal(watchArm("gold").parts.ring, null); for (const r of ["ring", "ring-ruby"]) assert.equal(typeof watchArm("gold", r).parts.ring, "function");
});
test("手機上的手：不蓋到要跟多少、底池、籌碼和牌，也不跑到別人的名牌旁邊", async () => {
  globalThis.document = require("./fake_gl.cjs").doc; const { clearSpot } = await import("../../web/src/rooms/casino/holdem_act_3d.js"), R = (l, t, r, b) => ({ l, t, r, b });
  // 360×640 量到的位置
  const hint = [R(31, 250, 200, 265), R(212, 250, 307, 265)], pot = R(139, 150, 199, 172), lines = [R(92, 49, 154, 67), R(70, 163, 122, 181), R(244, 159, 296, 177), R(55, 323, 121, 341)], cards = [[165, 24, 201, 75], [204, 24, 240, 75], [219, 84, 255, 134], [258, 84, 294, 134], [68, 193, 106, 247], [109, 193, 147, 247], [150, 193, 188, 247], [191, 193, 229, 247], [179, 290, 228, 357], [231, 290, 279, 357]].map(q => R(...q)), keep = [...hint, pot, ...lines, ...cards];
  for (const [who, q] of Object.entries({ 自己: [17, 300, 129, 347], 老K: [212, 137, 302, 183], 阿福: [54, 26, 162, 73], 小雨: [38, 137, 128, 187] })) {
    const p = R(...q); p.y = p.t + (p.b - p.t) * 0.55; const { side, s, x0, y } = clearSpot(p, 27, 338, keep, []), l = side > 0 ? x0 : x0 - 3.2 * s, hand = R(l, y - 1.4 * s, l + 3.2 * s, y + 0.66 * s);
    keep.forEach(k => assert.ok(Math.min(hand.r, k.r) - Math.max(hand.l, k.l) < 2 || Math.min(hand.b, k.b) - Math.max(hand.t, k.t) < 2, who + " 的手蓋到 " + JSON.stringify([k, hand]))); assert.ok(hand.t < p.b + 10 && hand.b > p.t - 10, who + " 的手離名牌太遠"); assert.ok(s >= 19, who);
  }
});
test("轉戒指、看錶：這個人還戴著的另一樣從座位的 worn、watch 認", async () => {
  globalThis.document = require("./fake_gl.cjs").doc; const { alsoWorn } = await import("../../web/src/rooms/casino/holdem_item_fx.js");
  const v = { seats: [{ uid: "a", worn: "ruby", watch: "gear" }, { uid: "b", watch: "gold" }, { uid: "c", worn: "black" }] };
  assert.deepEqual([["ring-ruby", "a"], ["ring-gear", "a"], ["ring", "b"], ["ring-gold", "b"], ["ring-black", "c"], ["choco", "a"], ["ring", "x"]].map(([k, u]) => alsoWorn(v, k, u)), ["ring-gear", "ring-ruby", "ring-gold", "ring", null, null, null]);
});
test("手伸著的時候翻了新的公共牌：新的那張在手底下才先收手", async () => {
  globalThis.document = require("./fake_gl.cjs").doc; const { inTheWay } = await import("../../web/src/rooms/casino/holdem_act_3d.js"), card = i => ({ l: 68 + i * 41, r: 106 + i * 41, t: 193, b: 247 }), four = [0, 1, 2, 3].map(card), hand = { l: 230, r: 316, t: 180, b: 230 };
  assert.equal(inTheWay(four, 4, hand), false); assert.equal(inTheWay([...four, card(4)], 4, hand), true); assert.equal(inTheWay([...four, card(4)], 5, hand), false, "本來就在的不算"); assert.equal(inTheWay([...four, card(4)], 4, { l: 20, r: 110, t: 270, b: 330 }), false, "沒蓋到的照舊演完"); assert.equal(inTheWay([], 5, hand), false);
});
test("元宇宙眼鏡：小圖都在；沒戴是暗的，戴上整副亮起來、聲音條會跳；別人看到的動作跟自己的一樣", async () => {
  const fs = require("node:fs"), path = require("node:path"), root = path.join(__dirname, "../.."); for (const k of ["item-meta", "item-meta-on", "turn-meta", "desk-meta", "desk-meta-on", "flip-meta"]) assert.ok(fs.existsSync(path.join(root, `web/public/casino/${k}.webp`)), "少了 " + k + " 的圖：tools/dev/shot/props_bake.cjs");
  globalThis.document = require("./fake_gl.cjs").doc; const { makeItem } = await import("../../web/src/rooms/casino/holdem_things_3d.js"), { settle } = await import("../../web/src/rooms/casino/holdem_act_3d.js");
  const shown = m => { let n = 0; m.g.traverse(o => { if (o.renderOrder && o.visible) n++; }); return n; }, m = makeItem("meta"); // renderOrder：亮的那層鏡片和五條聲音條
  assert.equal(shown(m), 0, "沒戴的時候不亮"); assert.equal(shown(makeItem("meta-on")), 6); settle("meta", m); assert.equal(shown(m), 6, "演完是戴著、亮著"); assert.ok(m.parts.arms.every(a => Math.abs(a.rotation.y) < 1e-6), "鏡腳有打開");
  const high = () => { const l = []; m.g.traverse(o => { if (o.renderOrder === 2) l.push(o.scale.y); }); return l; }; m.parts.talk(0.2); const a = high(); m.parts.talk(0.5); assert.notDeepEqual(high(), a); m.parts.talk(null); assert.ok(high().every(y => y > 0));
});
test("道具列換格：沒有圖、動不了的時候直接算演完，不會卡住", async () => { const { itemFlip } = await mod; let n = 0; itemFlip(null, { done: () => n++ }).stop(); assert.equal(n, 1); });
