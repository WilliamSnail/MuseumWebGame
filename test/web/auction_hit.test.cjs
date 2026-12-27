// 拍賣收標的木槌演出（web/src/rooms/gallery/auction_hit.js）：用真的收標函式產生的句子對得回哪幅畫；歡呼只叫一次；不能演就馬上歡呼
const fs = require("fs"), path = require("path"), assert = require("assert"), { load } = require("../load_shared.cjs");
const read = f => fs.readFileSync(path.join(__dirname, "..", "..", f), "utf8");
(async () => {
  global.innerWidth = 400; global.innerHeight = 700; global.location = { hash: "", search: "" }; global.matchMedia = () => ({ matches: true });
  global.document = { hidden: false, body: { append() {}, classList: { contains: c => c === "reduce-motion" } }, /* 不能演：遊戲自己把動畫關掉 */ documentElement: { classList: { contains: () => false }, dataset: {} }, createElement: () => ({ getContext: () => null, setAttribute() {}, remove() {} }), querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
  const { hitOf, hitShow } = await import("../../web/src/rooms/gallery/auction_hit.js");

  // 館方的畫：u1 拍到、u2 沒拍到
  const G = load(), DAY = "2026-11-16", END = "2026-11-19", WORK = "2026-W47/r1", T0 = Date.UTC(2026, 10, 16, 2, 0, 0), T1 = T0 + 4 * 86400000;
  const house = G.casHouseFix(G.casHouseNew(), DAY).house, doc = G.casAucDocFix({}), wallets = {}, saves = {};
  for (const u of ["u1", "u2"]) { const w = G.casWalletFix(G.casWalletNew(), DAY); w.chips = 50000000; G.casBondFix(w, DAY).born = "2026-01-01"; wallets[u] = w; saves[u] = {}; }
  G.casAucOpenHouse(doc, [{ id: WORK, date: DAY, tier: 2, title: "珍藏的畫" }], DAY, T0, house);
  const a = doc.open[0]; assert.ok(G.casAucBid(doc, wallets.u2, saves.u2, "u2", a.id, a.reserve, DAY, T0 + 1000, { name: "乙", pub: true }).ok); const over = G.casAucBid(doc, wallets.u1, saves.u1, "u1", a.id, a.reserve * 2, DAY, T0 + 2000, { name: "甲", pub: true, prevWallet: wallets.u2, house }); assert.ok(over.ok); wallets.u2.auc.notes = [over.outbidLine]; // 伺服器被超過時留的那句
  G.casAucSettle(doc, a.id, { house, wallets, saves, day: END, nowMs: T1 });
  const see = u => G.casAucView(doc, wallets[u], u, END, T1), v1 = see("u1"), v2 = see("u2");
  assert.deepEqual(hitOf(v1.notes, v1.done), { kind: "won", work: WORK, title: "珍藏的畫" }, "拍到的對得回那幅畫");
  assert.ok(v2.notes.length, "沒拍到的人也有句子"); assert.equal(hitOf(v2.notes, v2.done), null, "沒拍到不演");

  // 賣出、流標、名字裡有怪字、名字很像
  const { CAS_AUC } = G, say = (line, title) => line.replace("{title}", () => title).replace("{n}", "5 萬").replace("{fee}", "1 萬"), d = (title, price = 9) => ({ work: "w-" + title, title, price });
  assert.deepEqual(hitOf([say(CAS_AUC.soldLine, "夜")], [d("夜班"), d("夜")]), { kind: "sold", work: "w-夜", title: "夜" }, "名字很像不會認錯");
  assert.equal(hitOf([say(CAS_AUC.soldLine, "$& 夜")], [d("$& 夜")]).work, "w-$& 夜"); assert.equal(hitOf([say(CAS_AUC.unsoldLine, "夜")], [d("夜", null)]), null, "流標不演");
  assert.equal(hitOf([say(CAS_AUC.soldLine, "夜"), say(CAS_AUC.wonLine, "晨")], [d("夜"), d("晨")]).kind, "won", "兩種都有，先演拍到的"); assert.equal(hitOf(null, null), null);

  let n = 0; await hitShow({ notes: [say(CAS_AUC.wonLine, "晨")], done: [d("晨")] }, () => "", () => n++); assert.equal(n, 1, "不能演：照樣歡呼，只有一次");
  await hitShow({ notes: [say(CAS_AUC.wonLine, "晨")], done: [] }, null, () => n++); assert.equal(n, 2, "找不到畫：照樣歡呼");
  const hit = read("web/src/rooms/gallery/auction_hit.js"), fx = read("web/src/fx/hammer_3d.js");
  assert.ok(/import\("\.\.\/\.\.\/fx\/hammer_3d\.js"\)/.test(hit) && !/from "[^"]*(three|hammer_3d)/.test(hit), "three.js 有成交才載"); assert.ok(/!alive\(\)\) \{ whole = false; S\.end\(\)/.test(fx), "離開拍賣頁就收"); assert.ok(+fx.match(/SEC = ([\d.]+)/)[1] <= 3, "不超過 3 秒");
  // 信裡的「去看拍賣」：伺服器寄的每壹種信，信箱都要認得。編號拿寄信的函式真的做出來的去對（12-25：多了兩種信，信箱認不得）
  const kinds = Object.keys(G.CAS_AUC_MAIL), sent = kinds.map(k => G.casAucMails("h~1", { title: "晨" }, { u1: ["壹句"] }, DAY, 30, CAS_AUC.mailTitle, k)[0].mail.id);
  assert.deepEqual(kinds, ["done", "out", "sell", "soon"], "收標、被超過、有人喊價、快收標"); assert.equal(new Set(sent).size, 4, "四種不會互相蓋掉"); assert.ok(sent.every(G.casAucIsMail), "每壹種都有這顆鈕：" + sent.join("、"));
  for (const id of ["advisor-first", "gift-1", "visit-u1", "auction", "", null]) assert.equal(G.casAucIsMail(id), false, "別的信沒有這顆鈕：" + id);
  assert.throws(() => G.casAucMailId("new", "h~1"), /沒有這種/, "沒有登記的種類寄不出去，才不會漏掉信箱");
  console.log("auction_hit ok");
})().catch(e => { console.error(e); process.exit(1); });
