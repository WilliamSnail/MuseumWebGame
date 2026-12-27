// 賭神版接話台詞（shared/casino/holdem_items_say.js）：node test/casino/holdem_items_say.test.cjs
// 泡泡放得下、每壹句回話都接得到、同壹組不重複。
const assert = require("assert");
const { load } = require("../load_shared.cjs");
const G = load({ __realMoney: true });
const said = new Set(), all = [];
const add = s => { for (const p of s.split("｜")) assert.ok([...p].length <= G.HD_SAY_LEN, s); all.push(s); };
for (const [kind, by] of Object.entries(G.HD_ITEM_OPEN)) for (const [id, list] of Object.entries(by)) for (const s of list) { add(s); said.add(id + "|" + s); assert.ok(kind && id.startsWith("v-"), kind); }
for (const list of Object.values(G.HD_ITEM_ANY)) list.forEach(add);
for (const [id, list] of Object.entries(G.HD_ITEM_REPLY)) for (const x of list) { assert.notStrictEqual(x.who, id); for (const s of x.say) { add(s); said.add(id + "|" + s); } }
for (const list of Object.values(G.HD_ITEM_REPLY)) for (const x of list) assert.ok(said.has(x.who + "|" + x.hear), "接不到：" + x.hear);
Object.values(G.CAS_GLASSES_SELLER).flat().forEach(add);
assert.strictEqual(new Set(all).size, all.length, "有重複的句子");
console.log(`賭神版接話台詞：${all.length} 句都過`);

// ---------- 接上牌桌以後（holdem_say.js 的 hdSayItem、hdSayEnd） ----------
const IDS = ["v-bin", "v-wei", "v-jie", "v-weima"];
const table = hand => { const t = { pid: "p", hand, acts: 3, order: IDS.concat("me"), seats: {}, talk: [] }; IDS.forEach(id => { t.seats[id] = { uid: id, nick: id, st: "in", npc: { id } }; }); t.seats.me = { uid: "me", nick: "我", st: "in" }; return t; };
const ctx = { day: "2026-12-27", secret: "s", npcList: [] };
G.NUM.casino.holdem.say.p.item = G.NUM.casino.holdem.say.p.watch = 100;
const open = scene => new Set(Object.values(G.HD_ITEM_OPEN[scene]).flat().join("｜").split("｜"));
let replied = 0;
for (const scene of ["ring", "watch", "newring", "choco", "usglasses", "swap"]) for (let hand = 1; hand <= 30; hand++) {
  const t = table(hand);
  assert.ok(G.hdSayItem(t, ctx, "me", scene), scene);
  assert.ok(open(scene).has(t.talk[0].text), scene + "：第一句要是這個場合的");
  assert.ok(t.talk.every(x => x.uid !== "me" && x.hand === hand));
  assert.strictEqual(new Set(t.talk.map(x => x.text)).size, t.talk.length, "同一手不重複");
  if (t.talk.some(x => x.re)) replied++;
  for (const c of G.CAS_CATCH) assert.ok(t.talk.filter(x => x.text.includes(c)).length <= 1, "口頭禪：" + c);
}
assert.ok(replied > 40, "接話接得起來：" + replied);
// 用的人自己是旅客：他不講、不接
for (let hand = 1; hand <= 30; hand++) { const t = table(hand); G.hdSayItem(t, ctx, "v-wei", "swap"); assert.ok(t.talk.every(x => x.uid !== "v-wei")); }
// 收音機：機率到了也只說壹句、沒人接；阿偉不在桌上，阿嬤不叫他
G.NUM.casino.holdem.say.p.radio = 100;
for (let hand = 1; hand <= 30; hand++) {
  const t = table(hand); assert.ok(G.hdSayItem(t, ctx, "me", "radio"), "radio");
  assert.strictEqual(t.talk.filter(x => x.re).length, 0, "收音機那句沒人接");
}
for (let hand = 1; hand <= 80; hand++) {
  const t = table(hand); t.order = ["v-weima", "me"]; delete t.seats["v-wei"]; G.hdSayItem(t, ctx, "me", "radio");
  assert.ok(t.talk.every(x => !x.text.startsWith("阿偉")));
}
// 走真的那條路：放了壹首，旅客接壹句；同壹手別人再放不接；收音機關著不說
G.NUM.casino.holdem.items.on = true;
for (const on of [true, false]) {
  G.NUM.casino.holdem.items.radio = on;
  const t = table(9); t.ed = "god"; t.phase = "play"; t.seats.me = { uid: "me", nick: "me", st: "fold", hole: [] }; t.seats.you = { uid: "you", nick: "you", st: "in", hole: [] }; t.order.push("you");
  const c = Object.assign({ wallets: { me: G.casWalletNew(), you: G.casWalletNew() } }, ctx);
  assert.strictEqual(G.casHItem(t, "me", { item: "radio", hand: 9, tune: "a" }, c, 1000).ok, on);
  assert.strictEqual(t.talk.length > 0, on);
  const before = t.talk.length; t.acts++;
  if (on) assert.ok(G.casHItem(t, "you", { item: "radio", hand: 9, tune: "b" }, c, 60000).ok);
  assert.strictEqual(t.talk.length, before, "壹手最多壹句");
}
// 藥水：打完公布才接，只壹句、沒人回
G.NUM.casino.holdem.say.p.inkused = 100;
for (let hand = 1; hand <= 20; hand++) {
  const t = table(5); t.said = 0; t.hiLast = { hand: 5, inked: true, west: false, fooled: [] }; G.hdSayEnd(t, ctx, { how: "showdown", net: {}, names: {}, bb: 100, bye: [] });
  const mine = t.talk.filter(x => Object.values(G.HD_ITEM_OPEN.inkused).flat().join("｜").split("｜").includes(x.text));
  assert.strictEqual(mine.length, 1);
}
// 寫過假牌那手，看過又蓋牌的旅客講一句；他看到假的也不走 fake 那句（不然聽得出有沒有被騙）
G.NUM.casino.holdem.say.p.inkwrote = 100;
for (let hand = 1; hand <= 20; hand++) {
  const t = table(5); t.said = 0; t.hiLast = { hand: 5, peekFold: ["v-wei"], fooled: ["v-wei"] }; G.hdSayEnd(t, ctx, { how: "showdown", net: {}, names: {}, bb: 100, bye: [] });
  const of = list => t.talk.filter(x => x.uid === "v-wei" && list.join("｜").split("｜").includes(x.text));
  assert.strictEqual(of(Object.values(G.HD_ITEM_OPEN.fake).flat()).length, 0);
  assert.strictEqual(of(G.HD_ITEM_OPEN.inkwrote["v-wei"].concat(G.HD_ITEM_ANY.inkwrote)).length, 1);
}
// 那手結束：公布有人用過隱形眼鏡；看到假的那位自己發現
const end = L => { const t = table(5); t.said = 0; t.hiLast = Object.assign({ hand: 5 }, L); G.hdSayEnd(t, ctx, { how: "showdown", net: {}, names: {}, bb: 100, bye: [] }); return t.talk; };
const whole = scene => Object.values(G.HD_ITEM_OPEN[scene]).flat().join("｜").split("｜");
assert.deepStrictEqual(end({ west: false, fooled: [] }).filter(x => whole("dereveal").includes(x.text) || whole("fake").includes(x.text)), []);
assert.ok(end({ west: true, fooled: [] }).some(x => x.end && whole("dereveal").includes(x.text)));
assert.ok(end({ west: true, fooled: ["v-wei"] }).some(x => x.uid === "v-wei" && whole("fake").includes(x.text)));
// 真的牌桌：隱形眼鏡不出聲，巧克力有人接
const G2 = load({ __realMoney: true }); G2.NUM.casino.holdem.items.on = true; G2.NUM.casino.holdem.say.p.item = 100;
const DAY = "2026-11-21", NOW = 1e6, house = G2.casHouseFix(G2.casHouseNew(), DAY).house, c2 = { wallets: {}, house, day: DAY, hlog: [], secret: "s" };
const t2 = G2.casHNew({ pid: "p1", lv: 2, ed: "god", now: NOW });
for (const [u, n] of [["A", "甲"], ["B", "乙"], ["C", "丙"]]) { c2.wallets[u] = G2.casWalletFix(G2.casWalletNew(), DAY); c2.wallets[u].chips = 1e9; G2.hiGift(c2.wallets[u]); assert.ok(G2.casHBuyin(t2, u, n, G2.NUM.casino.holdem.levels[2][1] * 100, c2.wallets[u], c2, NOW).ok); }
assert.ok(G2.casHStart(t2, c2, NOW).ok);
const me = t2.toAct, others = ["A", "B", "C"].filter(x => x !== me);
t2.seats[others[0]].npc = { id: "v-wei" };
const before = JSON.stringify(t2.talk || []);
assert.ok(G2.casHItem(t2, me, { item: "west", to: others[1], hand: t2.hand }, c2).ok);
assert.strictEqual(JSON.stringify(t2.talk || []), before, "隱形眼鏡不能有人出聲");
assert.ok(G2.casHItem(t2, me, { item: "choco", hand: t2.hand }, c2).ok);
assert.ok((t2.talk || []).length > JSON.parse(before).length, "巧克力沒人接");
console.log("接上牌桌：過");
