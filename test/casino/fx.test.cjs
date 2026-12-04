// 外匯（決定 0171，shared/stock/fx.js、shared/casino/fx.js）：node test/casino/fx.test.cjs（npm test 也會跑）
// 報價換遊戲價和 cv、下一分鐘成交、換算成籌碼、倍數照信用、強平、掛單成交和到期、週末休市、帳對得上、跟單跟外匯。
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load(); G.NUM.casino.grants = []; try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 4).join("\n    ")); } };
const D = "2026-12-04"; // 週五
const at = (day, hh, mm = 0) => { const [y, m, d] = day.split("-").map(Number); return Date.UTC(y, m - 1, d, hh - 8, mm); }; // 台灣時間
const Q = { USDTWD: 33.0, USDJPY: 160.0, EURUSD: 1.08 };
// 從 06:00 起每分鐘一個報價，f(i) 回那一分鐘的報價
function world(G, minutes, f) {
  const house = G.casHouseFix(G.casHouseNew(), D).house; G.casStockHouseFix(house);
  let doc = null;
  for (let i = 0; i <= minutes; i++) doc = G.fxDocTick(doc, G.fxFromQuotes(f ? f(i) : Q), at(D, 6, i));
  G.casFxApply(house, doc);
  const w = G.casWalletFix(G.casWalletNew(), D); w.chips = 100000000;
  return { house, w, doc, t: m => at(D, 6, m) };
}
const total = (G, s) => G.casBookTotal(G.casBookSnap([s.w], s.house, 0, null));

T("報價 → 遊戲價、cv；日圓兌台幣用兩個匯率算", G => {
  const r = G.fxFromQuotes(Q);
  assert.strictEqual(r.px.fx_usdtwd, 33000); assert.strictEqual(r.px.fx_eurusd, 10800); assert.strictEqual(r.px.fx_usdjpy, 16000);
  assert.strictEqual(r.px.fx_jpytwd, Math.round(33 / 160 * 100000));
  assert.ok(Math.abs(r.cv.fx_eurusd - 33 / 10000) < 1e-12, "歐元兌美元：每點每歐元值 美元兌台幣 ÷ 10000 籌碼");
  assert.ok(Math.abs(r.cv.fx_usdjpy - 33 / 160 / 100) < 1e-12);
  assert.strictEqual(G.fxOpenDay("2026-12-05"), false, "週六休市"); assert.strictEqual(G.fxOpenDay("2026-12-07"), true);
});
T("開倉排隊、下一分鐘的價成交；賺賠用 cv 換成籌碼；錢總和不變", G => {
  const s = world(G, 10, i => (i <= 10 ? Q : Q)), t0 = total(G, s);
  const r = G.casFxOpen(s.w, s.house, { id: "fx_eurusd", side: "long", lev: 20, margin: 100000 }, D, s.t(10));
  assert.ok(r.ok, r.reason);
  assert.strictEqual(s.w.lev.pos.length, 0, "還沒成交");
  G.casFxSweep(s.w, s.house, D, s.t(10)); assert.strictEqual(s.w.lev.pos.length, 0, "下一分鐘的價還沒出來");
  // 下一分鐘歐元漲到 1.0810
  let doc = G.fxDocTick(s.doc, G.fxFromQuotes(Object.assign({}, Q, { EURUSD: 1.081 })), s.t(11)); G.casFxApply(s.house, doc);
  G.casFxSweep(s.w, s.house, D, s.t(11));
  assert.strictEqual(s.w.lev.pos.length, 1); const p = s.w.lev.pos[0];
  assert.strictEqual(p.entry, 10810, "用下一分鐘的價成交，不是下單時看到的 10800");
  // 部位：保證金 × 20 ＝ 200 萬籌碼 ≈ 200 萬 ÷ (1.081 × 33) 歐元
  assert.ok(Math.abs(p.qty - Math.floor(2000000 / (1.081 * 33))) <= 1, "單位 " + p.qty);
  // 再漲 10 點（0.0010）：賺 ＝ 10 點 × 單位 × 33/10000
  doc = G.fxDocTick(doc, G.fxFromQuotes(Object.assign({}, Q, { EURUSD: 1.082 })), s.t(12)); G.casFxApply(s.house, doc);
  G.casLevSweep(s.w, s.house, D, s.t(12));
  assert.ok(Math.abs(G.casLevPnl(p, 10820) - Math.round(10 * p.qty * 33 / 10000)) <= 1);
  assert.ok(G.casFxClose(s.w, s.house, p.no, D, s.t(12)).ok);
  doc = G.fxDocTick(doc, G.fxFromQuotes(Object.assign({}, Q, { EURUSD: 1.082 })), s.t(13)); G.casFxApply(s.house, doc);
  G.casFxSweep(s.w, s.house, D, s.t(13));
  assert.strictEqual(s.w.lev.pos.length, 0, "下一分鐘平倉了");
  assert.strictEqual(total(G, s), t0, "賺的從外面世界那池來、價差進博物館資金，總和不變");
});
T("倍數照信用分級：0 級 20 倍，超過擋", G => {
  const s = world(G, 2);
  assert.strictEqual(G.casLevMaxLev("fx", 0), 20); assert.strictEqual(G.casLevMaxLev("fx", 3), 50); assert.strictEqual(G.casLevMaxLev("fx", 9), 50);
  assert.ok(!G.casFxOpen(s.w, s.house, { id: "fx_usdtwd", side: "long", lev: 21, margin: 10000 }, D, s.t(2)).ok);
  assert.ok(G.casFxOpen(s.w, s.house, { id: "fx_usdtwd", side: "long", lev: 20, margin: 10000 }, D, s.t(2)).ok);
});
T("50 倍反向 1% 就強平（保證金剩一半）", G => {
  const s = world(G, 2); s.w.lev = { cr: { pts: 100 } }; G.casLevFix(s.w);
  assert.ok(G.casFxOpen(s.w, s.house, { id: "fx_usdtwd", side: "long", lev: 50, margin: 100000 }, D, s.t(2)).ok, "信用夠高才開得了 50 倍");
  let doc = G.fxDocTick(s.doc, G.fxFromQuotes(Q), s.t(3)); G.casFxApply(s.house, doc); G.casFxSweep(s.w, s.house, D, s.t(3));
  assert.strictEqual(s.w.lev.pos.length, 1);
  doc = G.fxDocTick(doc, G.fxFromQuotes(Object.assign({}, Q, { USDTWD: 33 * 0.99 })), s.t(4)); G.casFxApply(s.house, doc);
  G.casLevSweep(s.w, s.house, D, s.t(4));
  assert.strictEqual(s.w.lev.pos.length, 0, "跌 1% 強平");
});
T("掛單：碰到就用那一分鐘的價成交；到期沒成交取消、不收費", G => {
  const s = world(G, 2), c0 = s.w.chips;
  const r = G.casFxOrder(s.w, s.house, { id: "fx_usdtwd", side: "long", lev: 20, margin: 10000, px: 32900, days: 2 }, D, s.t(2));
  assert.ok(r.ok, r.reason);
  assert.ok(!G.casFxOrder(s.w, s.house, { id: "fx_usdtwd", side: "long", lev: 20, margin: 10000, px: 33100, days: 2 }, D, s.t(2)).ok, "做多掛單要比現價低");
  assert.ok(!G.casFxOrder(s.w, s.house, { id: "fx_usdtwd", side: "long", lev: 20, margin: 10000, px: 32900, days: 8 }, D, s.t(2)).ok, "最多 7 天");
  let doc = s.doc;
  for (const [m, v] of [[3, 32.95], [4, 32.88], [5, 32.95]]) doc = G.fxDocTick(doc, G.fxFromQuotes(Object.assign({}, Q, { USDTWD: v })), s.t(m));
  G.casFxApply(s.house, doc); G.casFxSweep(s.w, s.house, D, s.t(5));
  assert.strictEqual(s.w.lev.pos.length, 1); assert.strictEqual(s.w.lev.pos[0].entry, 32880, "第 4 分鐘碰到，用那分鐘的價");
  assert.strictEqual(s.w.fx.o.length, 0);
  const s2 = world(G, 2); G.casFxOrder(s2.w, s2.house, { id: "fx_usdtwd", side: "long", lev: 20, margin: 10000, px: 30000, days: 1 }, D, s2.t(2));
  const c1 = s2.w.chips; G.casFxSweep(s2.w, s2.house, "2026-12-05", at("2026-12-05", 6));
  assert.strictEqual(s2.w.fx.o.length, 0, "到期取消"); assert.strictEqual(s2.w.chips, c1, "不收費");
  assert.ok(c0 > 0);
});
T("週末休市不能下單；換日前沒成交的排隊單取消", G => {
  const s = world(G, 2);
  assert.ok(!G.casFxOpen(s.w, s.house, { id: "fx_usdtwd", side: "long", lev: 20, margin: 10000 }, "2026-12-05", at("2026-12-05", 10)).ok);
  assert.ok(G.casFxOpen(s.w, s.house, { id: "fx_usdtwd", side: "long", lev: 20, margin: 10000 }, D, s.t(2)).ok);
  G.casFxSweep(s.w, s.house, "2026-12-05", at("2026-12-05", 10));
  assert.strictEqual(s.w.fx.q.length, 0);
});
T("跟單也跟外匯：帶單者開外匯，跟單者排隊、下一分鐘成交、對上單號", G => {
  const s = world(G, 2), src = () => G.casLevSrc(s.house, D, s.t(3));
  const lead = s.w; lead.bond = Object.assign(lead.bond || {}, { born: "2026-11-01" });
  G.casCopyLeadPut(lead, 2000000, D, s.house); G.casCopyLeadSet(lead, true, s.house, D);
  assert.ok(G.casFxOpen(lead.cp.lead, s.house, { id: "fx_usdtwd", side: "short", lev: 20, margin: 500000 }, D, s.t(2)).ok);
  let doc = G.fxDocTick(s.doc, G.fxFromQuotes(Q), s.t(3)); G.casFxApply(s.house, doc); G.casFxSweep(lead.cp.lead, s.house, D, s.t(3));
  const snap = G.casCopySnap(lead, s.house, "帶單者", D);
  assert.strictEqual(snap.lev.length, 1, "快照有外匯部位");
  const fol = G.casWalletFix(G.casWalletNew(), D); fol.chips = 10000000; fol.bond = Object.assign(fol.bond || {}, { born: "2026-11-01" });
  G.casCopyFollow(fol, "L1", snap, { amt: 1000000 }, D);
  const F = fol.cp.f.L1; G.casCopySync(F, snap, s.house, D, s.t(3), src(), fol);
  assert.strictEqual(F.fx.q.length, 1, "跟單者排隊"); const no = F.fx.q[0].no; assert.strictEqual(F.map[snap.lev[0].no], no, "對上單號");
  doc = G.fxDocTick(doc, G.fxFromQuotes(Q), s.t(4)); G.casFxApply(s.house, doc); G.casFxSweep(F, s.house, D, s.t(4));
  assert.strictEqual(F.lev.pos.length, 1); assert.strictEqual(F.lev.pos[0].no, no);
});
T("走勢圖：今天的線、15 分 K、日 K", G => {
  const s = world(G, 40, i => Object.assign({}, Q, { USDTWD: 33 + i * 0.001 }));
  const L = G.casFxChart(s.house, "fx_usdtwd", "line", D); assert.ok(L.ok && L.line.length === 41 + 60, "從 05:00 補到 06:40：" + L.line.length);
  const K = G.casFxChart(s.house, "fx_usdtwd", "15", D); const last = K.candles[K.candles.length - 1];
  assert.strictEqual(last.length, 5); assert.ok(last[2] >= last[1] && last[3] <= last[4], "高 ≥ 開、低 ≤ 收");
  const Dk = G.casFxChart(s.house, "fx_usdtwd", "day", D); assert.strictEqual(Dk.candles.length, 1); assert.strictEqual(Dk.candles[0][4], 33040);
  assert.ok(!G.casFxChart(s.house, "nope", "line", D).ok);
});
T("12-04 美術統籌實測抓到的：外匯開倉帶停損停利 % 開得了、訊息寫匯率；跟單開不了的外匯記 0 不一直重試", G => {
  const s = world(G, 2);
  assert.ok(G.casFxOpen(s.w, s.house, { id: "fx_usdtwd", side: "long", lev: 20, margin: 100000, stopPct: 1, takePct: 1 }, D, s.t(2)).ok);
  const doc = G.fxDocTick(s.doc, G.fxFromQuotes(Q), s.t(3)); G.casFxApply(s.house, doc); G.casFxSweep(s.w, s.house, D, s.t(3));
  assert.strictEqual(s.w.lev.pos.length, 1, "停損停利不會被誤擋（probe 要帶 cv）：" + JSON.stringify(s.w.fx.notes));
  const p = s.w.lev.pos[0]; assert.ok(p.stop > 0 && p.take > 0);
  const r = G.casLevOpen(s.w, s.house, { id: "fx_usdtwd", side: "long", lev: 20, margin: 100000 }, D, s.t(3), G.casLevSrc(s.house, D, s.t(3)));
  assert.ok(r.ok && /匯率 33.000/.test(r.lines[0]) && !/股/.test(r.lines[0]), r.lines && r.lines[0]);
  // 跟單：開不了（保證金太小）記 0
  const F = { chips: 50, map: {} }; G.casStockFix(F); G.casLevFix(F); Object.assign(F, { nick: "x", put: 50, hwm: 50, stop: 0, owe: 0, end: false, tl: [] });
  G.casCopySync(F, { on: true, ver: 1, spot: {}, lev: [{ no: 7, id: "fx_usdtwd", side: "long", lev: 20, f: 0.9 }] }, s.house, D, s.t(3), G.casLevSrc(s.house, D, s.t(3)), null);
  assert.strictEqual(F.map[7], 0, "開不了：記 0，之後不再試");
});
console.log(`${pass} passed, ${fail} failed（外匯）`);
process.exit(fail ? 1 : 0);
