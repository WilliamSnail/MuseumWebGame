// 拍賣收標的木槌演出（web/src/rooms/gallery/auction_hit.js）：用真的收標函式產生的句子對得回哪幅畫；歡呼只叫一次；不能演就馬上歡呼
const fs = require("fs"), path = require("path"), assert = require("assert"), { load } = require("../load_shared.cjs");
const read = f => fs.readFileSync(path.join(__dirname, "..", "..", f), "utf8");
(async () => {
  global.innerWidth = 400; global.innerHeight = 700; global.location = { hash: "", search: "" }; global.matchMedia = () => ({ matches: true }); // 減少動態：不演
  global.document = { hidden: false, body: { append() {}, classList: { contains: () => false } }, documentElement: { classList: { contains: () => false }, dataset: {} }, createElement: () => ({ getContext: () => null, setAttribute() {}, remove() {} }), querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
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
  assert.ok(/label: "去看拍賣", run: \(\) => \{ closeBoards\(\); go\("gallery", \{ tab: "auction" \}\)/.test(read("web/src/rooms/ui_visit.js")), "被超過的提示卡：先把開著的框（信箱）關掉再去拍賣頁，不然蓋著看不到");
  // 提示卡上會換房間的鈕：信箱開著也按得到，按了要先關框（12-24 還款專員那顆漏了，人到了銀行，信箱還蓋著）
  const V = read("web/src/rooms/ui_visit.js"), runs = [...V.matchAll(/\blabel: "([^"]+)", run: \(\) => ([^\n]*?) \}\)/g)].map(m => [m[1], m[2]]);
  assert.ok(runs.length >= 5, "找得到提示卡的鈕"); for (const [label, run] of runs) if (/\bgo\(/.test(run)) assert.ok(/^\{ closeBoards\(\); go\(/.test(run), label + "：先關框再換房間"); assert.ok(/const visitFriend = f => \{ closeBoards\(\);/.test(V), "去看館友的展廳也一樣");
  const M = read("web/src/panels/ui_board.js"), idRe = new RegExp(M.match(/\/(\^auc[^/]+)\/\.test\(x\.id\)/)[1]), mails = G.casAucMails("h~1", { title: "晨" }, { u1: ["一句"] }, DAY, 30); // 信裡的「去看拍賣」：編號對得上伺服器寄的
  assert.ok(idRe.test(mails[0].mail.id) && idRe.test("aucx-h_1") && !idRe.test("advisor-first") && !idRe.test("gift-1"), "只有拍賣行的信有這顆鈕"); assert.ok(/mid = \("aucx-" \+ a\.id\)/.test(read("functions/casino/art.js")), "被超過的信，編號開頭沒改");
  console.log("auction_hit ok");
})().catch(e => { console.error(e); process.exit(1); });
