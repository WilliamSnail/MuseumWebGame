// 外匯（決定 0171，shared/stock/fx.js、shared/stock/fx_trade.js）：node test/stock/fx_trade.test.cjs（npm test 也會跑）
// 報價換遊戲價和 cv、下一分鐘成交、換算成籌碼、倍數照信用、強平、掛單成交和到期、週末休市、帳對得上、跟單跟外匯。
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load(); G.NUM.casino.grants = []; G.NUM.casino.fxm.closeOld = false; try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 4).join("\n    ")); } };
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
T("數值平衡 12-04 的洞：補上去的分鐘、報價時間沒前進的價不成交；排隊的開倉不能免費取消；掛單取消等下一分鐘", G => {
  const s = world(G, 2);
  assert.ok(G.casFxOpen(s.w, s.house, { id: "fx_usdtwd", side: "long", lev: 20, margin: 10000 }, D, s.t(2)).ok);
  let doc = G.fxDocTick(s.doc, null, s.t(3)); G.casFxApply(s.house, doc); G.casFxSweep(s.w, s.house, D, s.t(3));
  assert.strictEqual(s.w.lev.pos.length, 0, "沒抓到的分鐘不成交");
  const qAt = ms => G.fxFromQuotes(Q, { t: { USDTWD: ms, USDJPY: ms, EURUSD: ms } }), old = qAt(s.t(1)); // 報價時間用真的時間（12-07 起看離現在多久）
  doc = G.fxDocTick(doc, qAt(s.t(4) - 1000), s.t(4));
  doc = G.fxDocTick(doc, old, s.t(5)); G.casFxApply(s.house, doc);
  assert.ok(doc.days[D].gap.fx_usdtwd.includes(5), "報價時間倒退：標成不能成交");
  G.casFxSweep(s.w, s.house, D, s.t(5)); assert.strictEqual(s.w.lev.pos.length, 1, "第 4 分鐘是真的新價，成交");
  const no = s.w.lev.pos[0].no;
  doc = G.fxDocTick(doc, qAt(s.t(6) - 1000), s.t(6)); G.casFxApply(s.house, doc); // 有新價才能再下單（沒新價的那分鐘暫停）
  // 排隊開倉後馬上平：不是免費取消，會開了再平（付兩次價差）
  assert.ok(G.casFxOpen(s.w, s.house, { id: "fx_usdtwd", side: "long", lev: 20, margin: 10000 }, D, s.t(6)).ok);
  const q2 = s.w.fx.q[0].no; assert.ok(G.casFxClose(s.w, s.house, q2, D, s.t(6)).ok);
  assert.strictEqual(s.w.fx.q.length, 2, "開倉和平倉都排著");
  // 掛單取消：下一分鐘才生效
  assert.ok(G.casFxOrder(s.w, s.house, { id: "fx_usdtwd", side: "long", lev: 20, margin: 10000, px: 32990, days: 1 }, D, s.t(6)).ok);
  const o = s.w.fx.o[0]; assert.ok(G.casFxCancel(s.w, s.house, o.no, D, s.t(6)).ok); assert.strictEqual(s.w.fx.o.length, 1, "還在");
  doc = G.fxDocTick(doc, G.fxFromQuotes(Object.assign({}, Q, { USDTWD: 32.98 }), { t: { USDTWD: s.t(7) - 1000, USDJPY: s.t(7) - 1000, EURUSD: s.t(7) - 1000 } }), s.t(7));
  doc = G.fxDocTick(doc, qAt(s.t(8) - 1000), s.t(8)); G.casFxApply(s.house, doc);
  G.casFxSweep(s.w, s.house, D, s.t(8));
  assert.strictEqual(s.w.fx.o.length, 0); assert.ok(s.w.lev.pos.some(p => p.no === o.no), "取消那一分鐘的下一分鐘碰到了：照樣成交");
  assert.ok(no > 0);
});
const total = (G, s) => G.casBookTotal(G.casBookSnap([s.w], s.house, 0, null));

T("排隊的開倉成交時開不成：錢退回、寫一句提示（12-05：行尾註解把這句吃掉了）", G => {
  const s = world(G, 2);
  assert.ok(G.casFxOpen(s.w, s.house, { id: "fx_usdtwd", side: "long", lev: 20, margin: 10000 }, D, s.t(2)).ok);
  s.w.loan.list.push({ id: 1, amt: 1000, owe: 1100, day: "2026-11-01", due: "2026-11-08" }); // 排隊之後借款逾期了
  const doc = G.fxDocTick(s.doc, G.fxFromQuotes(Q), s.t(3)); G.casFxApply(s.house, doc); const c0 = s.w.chips;
  G.casFxSweep(s.w, s.house, D, s.t(3));
  assert.strictEqual(s.w.lev.pos.length, 0); assert.ok(s.w.chips > c0, "鎖住的錢退回");
  assert.ok(s.w.fx.notes.length === 1 && s.w.fx.notes[0].includes("美元／台幣"), JSON.stringify(s.w.fx.notes));
});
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
  assert.strictEqual(G.casLevMaxLev("fx", 0), 20); assert.strictEqual(G.casLevMaxLev("fx", 3), 50); assert.strictEqual(G.casLevMaxLev("fx", 4), 75); assert.strictEqual(G.casLevMaxLev("fx", 9), 125); assert.strictEqual(G.casLevMaxLev("fx", 10), 150);
  assert.ok(G.NUM.casino.fx.holdLev <= 10, "超過 50 倍只能當天平倉");
  assert.ok(!G.casFxOpen(s.w, s.house, { id: "fx_usdtwd", side: "long", lev: 21, margin: 10000 }, D, s.t(2)).ok);
  assert.ok(G.casFxOpen(s.w, s.house, { id: "fx_usdtwd", side: "long", lev: 20, margin: 10000 }, D, s.t(2)).ok);
});
T("50 倍、外匯強平線 30%：反向 1.4% 就強平，用碰到之後的下一個價成交", G => {
  const s = world(G, 2); s.w.lev = { cr: { pts: 100 } }; G.casLevFix(s.w);
  assert.ok(G.casFxOpen(s.w, s.house, { id: "fx_usdtwd", side: "long", lev: 50, margin: 100000 }, D, s.t(2)).ok, "信用夠高才開得了 50 倍");
  let doc = G.fxDocTick(s.doc, G.fxFromQuotes(Q), s.t(3)); G.casFxApply(s.house, doc); G.casFxSweep(s.w, s.house, D, s.t(3));
  assert.strictEqual(s.w.lev.pos.length, 1);
  assert.strictEqual(G.NUM.casino.fx.forcePct, 30);
  doc = G.fxDocTick(doc, G.fxFromQuotes(Object.assign({}, Q, { USDTWD: 33 * 0.985 })), s.t(4)); G.casFxApply(s.house, doc);
  G.casLevSweep(s.w, s.house, D, s.t(4));
  assert.strictEqual(s.w.lev.pos.length, 1, "碰到了，等下一個價");
  doc = G.fxDocTick(doc, G.fxFromQuotes(Object.assign({}, Q, { USDTWD: 33 * 0.99 })), s.t(5)); G.casFxApply(s.house, doc);
  G.casLevSweep(s.w, s.house, D, s.t(5));
  assert.strictEqual(s.w.lev.pos.length, 0, "下一個價強平"); assert.strictEqual(s.w.tl[s.w.tl.length - 1].p, Math.round(33 * 0.99 * 1000), "用下一個價（反彈的那個），不是碰到的那個");
});
T("掛單：碰到之後用下一個真的新價成交（不撿跳一下又回來的壞價）；到期沒成交取消、不收費", G => {
  const s = world(G, 2), c0 = s.w.chips;
  const r = G.casFxOrder(s.w, s.house, { id: "fx_usdtwd", side: "long", lev: 20, margin: 10000, px: 32900, days: 2 }, D, s.t(2));
  assert.ok(r.ok, r.reason);
  assert.ok(!G.casFxOrder(s.w, s.house, { id: "fx_usdtwd", side: "long", lev: 20, margin: 10000, px: 33100, days: 2 }, D, s.t(2)).ok, "做多掛單要比現價低");
  assert.ok(!G.casFxOrder(s.w, s.house, { id: "fx_usdtwd", side: "long", lev: 20, margin: 10000, px: 32900, days: 8 }, D, s.t(2)).ok, "最多 7 天");
  let doc = s.doc;
  for (const [m, v] of [[3, 32.95], [4, 32.88], [5, 32.95]]) doc = G.fxDocTick(doc, G.fxFromQuotes(Object.assign({}, Q, { USDTWD: v })), s.t(m));
  G.casFxApply(s.house, doc); G.casFxSweep(s.w, s.house, D, s.t(5));
  assert.strictEqual(s.w.lev.pos.length, 1); assert.strictEqual(s.w.lev.pos[0].entry, 32950, "第 4 分鐘碰到 32.88，用第 5 分鐘的 32.95");
  assert.strictEqual(s.w.fx.o.length, 0);
  const s2 = world(G, 2); G.casFxOrder(s2.w, s2.house, { id: "fx_usdtwd", side: "long", lev: 20, margin: 10000, px: 30000, days: 1 }, D, s2.t(2));
  const c1 = s2.w.chips + s2.w.fx.hold; G.casFxSweep(s2.w, s2.house, "2026-12-05", at("2026-12-05", 6));
  assert.strictEqual(s2.w.fx.o.length, 0, "到期取消"); assert.strictEqual(s2.w.chips, c1, "不收費，鎖的錢還回來"); assert.strictEqual(s2.w.fx.hold, 0);
  assert.ok(c0 > 0);
});
T("週末休市不能下單；休市前沒成交的排隊單等下一個開盤日", G => {
  const s = world(G, 2);
  assert.ok(!G.casFxOpen(s.w, s.house, { id: "fx_usdtwd", side: "long", lev: 20, margin: 10000 }, "2026-12-05", at("2026-12-05", 10)).ok);
  assert.ok(G.casFxOpen(s.w, s.house, { id: "fx_usdtwd", side: "long", lev: 20, margin: 10000 }, D, s.t(2)).ok);
  G.casFxSweep(s.w, s.house, "2026-12-05", at("2026-12-05", 10));
  assert.strictEqual(s.w.fx.q.length, 1, "還在等");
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
T("12-04 測試實測的洞：排隊平倉就是下一個新價平掉，之後才碰到的停利、強平不算（不看遊戲等好價不行，也不會被後面的崩盤多扣）", G => {
  for (const [after, later, entryTake] of [[32.9, [33.5, 33.6], 1], [33.1, [31.0, 31.0], null]]) {
    const s = world(G, 2);
    assert.ok(G.casFxOpen(s.w, s.house, { id: "fx_usdtwd", side: "long", lev: 20, margin: 100000, takePct: entryTake }, D, s.t(2)).ok);
    let doc = s.doc, i = 2;
    const push = usd => { i++; doc = G.fxDocTick(doc, G.fxFromQuotes(Object.assign({}, Q, { USDTWD: usd })), s.t(i)); G.casFxApply(s.house, doc); };
    push(33.0); G.casFxSweep(s.w, s.house, D, s.t(i)); assert.strictEqual(s.w.lev.pos.length, 1);
    assert.ok(G.casFxClose(s.w, s.house, s.w.lev.pos[0].no, D, s.t(i)).ok);
    push(after); later.forEach(push); // 玩家這段時間沒碰錢包
    const out = G.casLevSweep(s.w, s.house, D, s.t(i)); // 伺服器碰到錢包先掃槓桿、再掃外匯（playCore 的順序）
    G.casFxSweep(s.w, s.house, D, s.t(i));
    assert.strictEqual(out.length, 1); assert.strictEqual(out[0].why, "close"); assert.strictEqual(out[0].px, Math.round(after * 1000), "平在排隊後的第一個新價");
    assert.strictEqual(s.w.lev.pos.length, 0); assert.strictEqual(s.w.fx.q.length, 0);
  }
});
T("12-04 測試實測：帶單者外匯在賠（股票＋保證金占比超過 100%）時，跟單者排隊的外匯保證金不能被拿去買股票；小帳戶的提示轉給主人", G => {
  const s = world(G, 2), lead = s.w, fol = G.casWalletFix(G.casWalletNew(), D); fol.chips = 100000000;
  for (const w of [lead, fol]) w.bond = Object.assign(w.bond || {}, { born: "2026-11-01" });
  s.house.stk.px.greeneye = 10000;
  assert.ok(G.casCopyLeadPut(lead, 2000000, D, s.house).ok); assert.ok(G.casCopyLeadSet(lead, true, s.house, D).ok);
  const snap = G.casCopySnap(lead, s.house, "帶單者", D); assert.strictEqual(snap.fx, false);
  snap.spot = { greeneye: 0.9 }; snap.lev = [{ no: 1, id: "fx_usdtwd", side: "long", lev: 20, f: 0.22 }]; // 帶單者的外匯賠了：加起來超過 100%
  assert.ok(G.casCopyFollow(fol, "L1", snap, { amt: 500000, stop: 0 }, D).ok);
  const F = fol.cp.f.L1; G.casCopySync(F, snap, s.house, D, s.t(2), undefined, fol);
  assert.strictEqual(F.fx.q.length, 1, "外匯排隊了");
  assert.ok(F.chips >= G.casFxHeld(F), "要付的錢還在：現金 " + F.chips + "、要付 " + G.casFxHeld(F));
  const doc = G.fxDocTick(s.doc, G.fxFromQuotes(Q), s.t(3)); G.casFxApply(s.house, doc);
  G.casCopyTouch(fol, s.house, D, s.t(3));
  assert.strictEqual(F.lev.pos.length, 1, "成交了");
  // 換日平倉的提示轉給主人
  G.casCopyTouch(fol, s.house, "2026-12-07", null);
  assert.ok(G.casStockTakeNotes(fol).some(t => /^跟 帶單者 的單：.*換日/.test(t)), "跟單者看得到跟單帳戶裡發生的事");
});
T("12-04 測試實測的洞：排隊、掛單先鎖保證金＋價差，排了之後把籌碼搬走也躲不掉成交", G => {
  const s = world(G, 2), c0 = s.w.chips;
  assert.ok(G.casFxOpen(s.w, s.house, { id: "fx_usdtwd", side: "long", lev: 20, margin: 10000 }, D, s.t(2)).ok);
  const lock = 10000 + Math.ceil(10000 * 20 * G.NUM.casino.fx.spread.fx_usdtwd / 100);
  assert.strictEqual(s.w.chips, c0 - lock, "下單就鎖"); assert.strictEqual(s.w.fx.hold, lock);
  s.w.chips = 0; // 把剩下的籌碼都搬走（存銀行）
  const doc = G.fxDocTick(s.doc, G.fxFromQuotes(Q), s.t(3)); G.casFxApply(s.house, doc); G.casFxSweep(s.w, s.house, D, s.t(3));
  assert.strictEqual(s.w.lev.pos.length, 1, "照樣成交"); assert.strictEqual(s.w.fx.hold, 0); assert.ok(s.w.chips >= 0 && s.w.chips <= 1, "價差進位多鎖的零頭還回來");
  const s2 = world(G, 2); s2.w.chips = 10000;
  assert.ok(!G.casFxOpen(s2.w, s2.house, { id: "fx_usdtwd", side: "long", lev: 20, margin: 10000 }, D, s2.t(2)).ok, "保證金＋價差不夠就不能排");
});
T("12-04 翊文：掛單天數只算開盤日（週五掛 2 天到下週壹）；排隊的開倉、平倉成交了有提示", G => {
  const fri = "2026-12-04", house = G.casHouseFix(G.casHouseNew(), fri).house; G.casStockHouseFix(house);
  let doc = null; for (let i = 0; i <= 2; i++) doc = G.fxDocTick(doc, G.fxFromQuotes(Q), at(fri, 6, i)); G.casFxApply(house, doc);
  const w = G.casWalletFix(G.casWalletNew(), fri); w.chips = 100000000;
  assert.ok(G.casFxOrder(w, house, { id: "fx_usdtwd", side: "long", lev: 20, margin: 10000, px: 30000, days: 2 }, fri, at(fri, 6, 2)).ok);
  assert.strictEqual(w.fx.o[0].exp, "2026-12-07", "週五算第 1 個，下週壹第 2 個");
  assert.ok(G.casFxOpen(w, house, { id: "fx_usdtwd", side: "long", lev: 20, margin: 10000 }, fri, at(fri, 6, 2)).ok);
  doc = G.fxDocTick(doc, G.fxFromQuotes(Q), at(fri, 6, 3)); G.casFxApply(house, doc); G.casFxSweep(w, house, fri, at(fri, 6, 3));
  const n1 = G.casFxTakeNotes(w); assert.ok(n1.some(x => x.includes("匯率")), "開倉成交有壹句：" + n1.join("／"));
  const no = w.lev.pos[0].no; assert.ok(G.casFxClose(w, house, no, fri, at(fri, 6, 3)).ok);
  doc = G.fxDocTick(doc, G.fxFromQuotes(Q), at(fri, 6, 4)); G.casFxApply(house, doc); G.casFxSweep(w, house, fri, at(fri, 6, 4)); G.casLevSweep(w, house, fri, at(fri, 6, 4));
  assert.strictEqual(w.lev.pos.length, 0); const n2 = G.casLevTakeNotes(w); assert.ok(n2.some(x => x.includes("平倉成交")), "平倉成交有壹句：" + n2.join("／"));
});
T("留倉（12-04）：外匯留倉最多 holdLev 倍；排隊開的留倉單換日不平倉、週末收 3 晚", G => {
  const s = world(G, 2);
  assert.ok(!G.casFxOpen(s.w, s.house, { id: "fx_usdtwd", side: "long", lev: 20, margin: 10000, hold: true }, D, s.t(2)).ok, "20 倍不能留倉");
  const lv = G.NUM.casino.fx.holdLev;
  assert.ok(G.casFxOpen(s.w, s.house, { id: "fx_usdtwd", side: "long", lev: lv, margin: 100000, hold: true }, D, s.t(2)).ok);
  let doc = G.fxDocTick(s.doc, G.fxFromQuotes(Q), s.t(3)); G.casFxApply(s.house, doc); G.casFxSweep(s.w, s.house, D, s.t(3));
  assert.strictEqual(s.w.lev.pos[0].hold, true);
  const D2 = "2026-12-07", t2 = at(D2, 6, 0); doc = G.fxDocTick(doc, G.fxFromQuotes(Q), t2); G.casFxApply(s.house, doc);
  const c0 = s.w.chips; G.casLevSweep(s.w, s.house, D2, t2);
  assert.strictEqual(s.w.lev.pos.length, 1, "換日還在"); assert.strictEqual(s.w.lev.pos[0].nights, 3, "週五到週壹 3 晚"); assert.ok(c0 - s.w.chips > 0, "收了過夜費");
});
// 日 K 長期保存：每分鐘價只留 8 天，開高低收留 60 個開盤日；舊文件沒有 daily 的會補
T("日 K 長期保存", G => {
  let doc = null, n = 0, last = "";
  for (let i = 0; n < 70; i++) {
    const ms = Date.UTC(2026, 0, 5, 2, 0) + i * 86400000, day = G.fxGameDay(ms);
    if (!G.fxOpenDay(day)) continue;
    n++; last = day;
    doc = G.fxDocTick(doc, G.fxFromQuotes({ USDTWD: 32 + n / 100, USDJPY: 150, EURUSD: 1.08 }), ms);
    doc = G.fxDocTick(doc, G.fxFromQuotes({ USDTWD: 31, USDJPY: 150, EURUSD: 1.08 }), ms + 60000);
  }
  assert.strictEqual(Object.keys(doc.days).length, G.FX_KEEP_DAYS);
  assert.strictEqual(Object.keys(doc.daily).length, G.FX_KEEP_DAILY);
  const c = G.fxDailyCandles(doc, "fx_usdtwd", last);
  assert.strictEqual(c.length, G.FX_KEEP_DAILY);
  assert.strictEqual(JSON.stringify(c[0].slice(1)), "[32110,32110,31000,31000]"); // 第 11 天：已經沒有每分鐘價，開高低收還在
  const old = JSON.parse(JSON.stringify(doc)); delete old.daily;
  assert.strictEqual(G.fxDailyCandles(old, "fx_usdtwd", last).length, G.FX_KEEP_DAYS);
  assert.strictEqual(Object.keys(G.fxDocTick(old, null, Date.UTC(2026, 3, 10, 2, 5)).daily).length >= G.FX_KEEP_DAYS, true);
});
T("幾分鐘沒有新報價（12-07）：單一分鐘不算停，超過 staleMin 分鐘才算；太舊的報價也算沒新價；新價來了歸零", G => {
  const N = G.NUM.casino.fx.staleMin, t = m => at(D, 6, m), id = "fx_usdtwd";
  const q = m => G.fxFromQuotes(Q, { t: { USDTWD: t(m), USDJPY: t(m), EURUSD: t(m) } });
  let doc = G.fxDocTick(null, q(0), t(0));
  assert.ok(!doc.stale[id] && !G.fxStaleLong(doc, id)); assert.strictEqual(doc.ft[id], t(0)); assert.strictEqual(doc.lag[id], undefined);
  for (let m = 1; m <= N; m++) { // 來源一直給第 -1 分鐘的舊價（離現在兩分鐘以上）
    doc = G.fxDocTick(doc, q(-1), t(m));
    assert.strictEqual(doc.stale[id], true); assert.strictEqual(doc.lag[id], m);
    assert.strictEqual(G.fxStaleLong(doc, id), false, "第 " + m + " 分鐘還不算停");
    assert.ok(doc.days[D].gap[id].includes(G.fxIdx(t(m))), "照樣記在 gap：不拿來成交");
  }
  doc = G.fxDocTick(doc, null, t(N + 1));
  assert.strictEqual(doc.lag[id], N + 1); assert.strictEqual(G.fxStaleLong(doc, id), true, "超過 staleMin 分鐘才算停");
  assert.strictEqual(G.fxNextReal(doc, id, D, G.fxIdx(t(0))), null, "這幾分鐘都沒有可以成交的價");
  doc = G.fxDocTick(doc, q(N + 2), t(N + 2));
  assert.ok(!doc.stale[id] && !G.fxStaleLong(doc, id)); assert.strictEqual(doc.lag[id], undefined); assert.strictEqual(doc.ft[id], t(N + 2));
  assert.strictEqual(G.fxNextReal(doc, id, D, G.fxIdx(t(0))).idx, G.fxIdx(t(N + 2)), "成交用新價那一分鐘");
  assert.strictEqual(G.fxStaleLong({ stale: { [id]: true } }, id), true, "舊文件沒有 lag：保守當成停了");
  assert.strictEqual(G.fxStaleLong(null, id), false);
});
T("外匯下單：單一分鐘沒新價照樣排得進去，等新價才成交；超過 staleMin 分鐘才擋（12-07）", G => {
  const N = G.NUM.casino.fx.staleMin, s = world(G, 2), A = { id: "fx_usdtwd", side: "long", lev: 20, margin: 10000 };
  let doc = s.doc; const miss = m => { doc = G.fxDocTick(doc, null, s.t(m)); G.casFxApply(s.house, doc); };
  miss(3);
  const r = G.casFxOpen(s.w, s.house, A, D, s.t(3)); assert.ok(r.ok, r.reason);
  G.casFxSweep(s.w, s.house, D, s.t(3)); assert.strictEqual(s.w.lev.pos.length, 0, "沒新價的那一分鐘不成交");
  for (let m = 4; m <= 3 + N; m++) miss(m);
  assert.strictEqual(G.casFxOpen(s.w, s.house, A, D, s.t(3 + N)).reason, G.CAS_FX.stale);
});
T("算不算新報價（決定 0185）：看報價時間離現在多久，不看有沒有比上一次新；倒退的不算；設 0 退回舊規則", G => {
  const MAX = G.NUM.casino.fx.quoteMaxAgeSec * 1000, t = m => at(D, 6, m), id = "fx_usdtwd", idx = m => G.fxIdx(t(m));
  const q = (ms, usd) => G.fxFromQuotes(Object.assign({}, Q, { USDTWD: usd || Q.USDTWD }), { t: { USDTWD: ms, USDJPY: ms, EURUSD: ms } });
  assert.ok(MAX >= 70000 && MAX < 120000, "正常的報價離現在 1～64 秒，兩分鐘前的是 121 秒以上：上限要夾在中間");
  let doc = G.fxDocTick(null, q(t(0) - 61000), t(0) + 1000); // 第 0 分鐘 +1 秒抓到「上一分鐘」的時間：新
  assert.ok(!doc.stale[id]);
  doc = G.fxDocTick(doc, q(t(1), 33.01), t(1) + 4000); // 第 1 分鐘晚一點抓，拿到「這一分鐘」的時間：新
  assert.ok(!doc.stale[id]); assert.strictEqual(doc.px[id], 33010);
  doc = G.fxDocTick(doc, q(t(1), 33.02), t(2) + 1000); // 第 2 分鐘早抓，又拿到同一個時間（61 秒前）、價是最新的：舊規則丟掉，新規則算新
  assert.ok(!doc.stale[id], "同一個報價時間、離現在 61 秒：算新"); assert.strictEqual(doc.px[id], 33020); assert.ok(!doc.days[D].gap[id].includes(idx(2)));
  doc = G.fxDocTick(doc, q(t(1), 33.03), t(3) + 1000); // 第 3 分鐘還是那個時間（121 秒前）：太舊
  assert.strictEqual(doc.stale[id], true, "兩分鐘前的價不算新"); assert.strictEqual(doc.px[id], 33020, "價不更新"); assert.ok(doc.days[D].gap[id].includes(idx(3)), "不拿來成交");
  doc = G.fxDocTick(doc, q(t(4)), t(4) + 1000); assert.ok(!doc.stale[id]);
  doc = G.fxDocTick(doc, q(t(4) - 30000), t(5) + 1000); // 倒退回比上一次用過的還舊的時間（離現在 91 秒，沒超過上限）：不算
  assert.strictEqual(doc.stale[id], true, "比上一次用過的舊：不算新");
  doc = G.fxDocTick(doc, G.fxFromQuotes(Q), t(6)); assert.ok(!doc.stale[id], "沒有報價時間（沒給 meta）：照舊算新");
  G.NUM.casino.fx.quoteMaxAgeSec = 0; // 退回舊規則：一定要比上一次新
  let d2 = G.fxDocTick(null, q(t(0)), t(0)); d2 = G.fxDocTick(d2, q(t(0)), t(1));
  assert.strictEqual(d2.stale[id], true, "舊規則：同一個報價時間不算新");
});
console.log(`${pass} passed, ${fail} failed（外匯）`);
process.exit(fail ? 1 : 0);
