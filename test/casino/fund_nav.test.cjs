// 基金每分鐘的淨值紀錄（shared/casino/fund_nav.js）：node test/casino/fund_nav.test.cjs（npm test 也會跑）
// 只有基金裡有別人的單位才記；一分鐘一格、沒碰過的是 0；只留今天和前一個遊戲日；價 ＝ 淨值 × 100。
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load(); G.NUM.casino.grants = []; G.NUM.casino.fxa.on = false; try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 4).join("\n    ")); } };
const D = "2026-11-30", D2 = "2026-12-01", D3 = "2026-12-02", A = "greeneye";
const at = (day, m) => Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10) - 1, 21, 0) + m * 60000; // 遊戲日 05:00 後第 m 分鐘
function world(G, ext) {
  const house = G.casHouseFix(G.casHouseNew(), D).house; G.casStockHouseFix(house);
  house.stk.px[A] = 10000; house.stk.us = { day: D, st: "open" };
  const mk = () => { const w = G.casWalletFix(G.casWalletNew(), D); w.chips = 100000000; w.bond = Object.assign(w.bond || {}, { born: "2026-11-01" }); G.casLevFix(w, D); return w; };
  const lead = mk(), h1 = mk();
  G.casCopyLeadPut(lead, 4000000, D, house); G.casCopyLeadSet(lead, true, house, D);
  const L = lead.cp.lead;
  assert.ok(G.casStockBuyAmt(L, house, A, 1600000, D, null, { pay: "twd" }).ok);
  if (ext) { const r = G.casFundSub(h1, "L1", G.casCopySnap(lead, house, "Y", D), { amt: 1000000, ack: true, stop: 0 }, D, 1000); assert.ok(r.ok, r.reason); G.casFundRun(h1, lead, "L1", house, D, null); assert.ok(L.ext > 0); }
  return { house, lead, L };
}

T("沒有別人的單位：不記，也不留舊的", G => {
  const s = world(G, false);
  assert.strictEqual(G.casFundNavMark(s.lead, s.house, D, at(D, 5)), -1);
  assert.ok(!s.L.nvs);
  s.L.nvs = { d: D, s: [1, 2] };
  assert.strictEqual(G.casFundNavMark(s.lead, s.house, D, at(D, 6)), -1);
  assert.ok(!s.L.nvs, "沒人持有了：舊的紀錄清掉");
});

T("有持有人：一分鐘一格，沒碰過的是 0，價 ＝ 淨值 × 100", G => {
  const s = world(G, true), nav = G.casCopyLvPx(s.L, s.house); // 紀錄的是做高用的價（扣掉申贖的跳動）
  assert.strictEqual(G.casFundNavMark(s.lead, s.house, D, at(D, 3)), 3);
  assert.strictEqual(JSON.stringify(s.L.nvs.s.slice(0, 3)), "[0,0,0]");
  assert.strictEqual(s.L.nvs.s[3], Math.round(nav * 10000));
  const last = G.casFundNavLast(s.L, D);
  assert.strictEqual(last.idx, 3);
  assert.ok(Math.abs(last.px - nav * 100) < 0.01, "價 " + last.px + " vs " + nav * 100);
  s.house.stk.px[A] = 11000;
  assert.strictEqual(G.casFundNavMark(s.lead, s.house, D, at(D, 7)), 7);
  assert.strictEqual(G.casFundNavPath(s.L, D, -1).length, 2, "只給有紀錄的格子");
  assert.strictEqual(G.casFundNavPath(s.L, D, 3).length, 1, "from 之後的");
  assert.ok(G.casFundNavLast(s.L, D).px > last.px, "股價漲了、淨值跟著漲");
  assert.strictEqual(G.casFundNavLag(s.L, D, at(D, 10)), 3, "落後 3 分鐘");
  assert.strictEqual(G.casFundNavLag(s.L, D2, at(D, 10)), null, "別天沒紀錄");
});

T("同一分鐘再記：蓋掉那一格；換日：今天變前一天，只留兩天", G => {
  const s = world(G, true);
  G.casFundNavMark(s.lead, s.house, D, at(D, 4));
  const v0 = s.L.nvs.s[4];
  s.house.stk.px[A] = 9000;
  G.casFundNavMark(s.lead, s.house, D, at(D, 4));
  assert.ok(s.L.nvs.s[4] < v0 && s.L.nvs.s.length === 5);
  G.casFundNavMark(s.lead, s.house, D2, at(D2, 1));
  assert.strictEqual(s.L.nvs.d, D2); assert.strictEqual(s.L.nvs.p.d, D);
  assert.strictEqual(G.casFundNavPath(s.L, D, -1).length, 1, "前一天還讀得到");
  G.casFundNavMark(s.lead, s.house, D3, at(D3, 1));
  assert.strictEqual(s.L.nvs.p.d, D2);
  assert.strictEqual(G.casFundNavPath(s.L, D, -1).length, 0, "更早的丟掉了");
});

T("日子倒退不動；壞資料整理掉；一天最多 1440 格（最後一格是 05:00 前一分鐘）", G => {
  const s = world(G, true);
  G.casFundNavMark(s.lead, s.house, D2, at(D2, 1));
  const before = JSON.stringify(s.L.nvs);
  assert.strictEqual(G.casFundNavMark(s.lead, s.house, D, at(D, 9)), -1);
  assert.strictEqual(JSON.stringify(s.L.nvs), before);
  s.L.nvs = { d: D2, s: [5, "x", -3, null, 7.4], p: { d: D3, s: [1] } };
  const N = G.casFundNavFix(s.L);
  assert.strictEqual(JSON.stringify(N.s), "[5,0,0,0,7]"); assert.ok(!N.p, "前一天的日子比今天晚：丟掉");
  G.casFundNavMark(s.lead, s.house, D2, at(D2, 1439)); // 一天最後一分鐘
  assert.strictEqual(s.L.nvs.s.length, 1440);
  s.L.nvs = { d: "壞", s: [1] };
  assert.strictEqual(G.casFundNavFix(s.L), null); assert.ok(!s.L.nvs);
});

T("公開快照有 fund 旗標（copyRun 看這個每分鐘碰一次）", G => {
  const a = world(G, false), b = world(G, true);
  assert.strictEqual(G.casCopySnap(a.lead, a.house, "Y", D).fund, 0);
  assert.strictEqual(G.casCopySnap(b.lead, b.house, "Y", D).fund, 1);
});
T("自己的基金：現在的淨值是數字，淨值線留在 navs（基金頁畫線用，12-22）", G => {
  const fs = require("fs"), path = require("path"), s = world(G, true);
  const src = fs.readFileSync(path.join(__dirname, "../../functions/casino/fund.js"), "utf8").replace(/^import .*$/gm, "").replace(/^export /gm, "");
  const fundView = new Function("G", `with (G) { ${src}; return fundView; }`)(G);
  s.L.hist = [[D, 1], [D2, 1.04]];
  const lead = fundView({ w: s.lead, house: s.house, day: D2 }, {}).lead;
  assert.strictEqual(typeof lead.nav, "number");
  assert.ok(Array.isArray(lead.navs) && lead.navs.length >= 2, JSON.stringify(lead.navs));
});
console.log(`casino_fund_nav.test：${pass} 過，${fail} 沒過`);
process.exit(fail ? 1 : 0);
