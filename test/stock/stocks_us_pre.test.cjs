// 美股盤前（決定 0159）和夜盤（決定 0186）：node test/stock/stocks_us_pre.test.cjs（npm test 也會跑）
// 美東 04:00 起就交易（盤前），正常盤 09:30 起，16:00 收；用真的設定（NUM.casino.stock.us）跑，不像 stocks_us.test.cjs 固定成正常盤。
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load(); G.NUM.casino.grants = []; try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 4).join("\n    ")); } };
const W = "2026-11-16", S = "2026-07-15", US = "greeneye", EARLY = "2026-11-27"; // 這幾天都在加夜盤（since）以前：照舊的時段（04:00 起）
const NW = "2026-12-14", NS = "2027-07-14", US2 = "greenleafclinic"; // 有夜盤的日子：星期壹冬令、星期三夏令
const iso = ms => new Date(ms).toISOString();
const twHM = ms => new Date(ms + 8 * 3600000).toISOString().slice(11, 16);
const mkHouse = (G, day) => { const house = G.casHouseFix(G.casHouseNew(), day).house; G.casStockHouseFix(house); G.casStockRoll(house, day, {}); return house; };

T("時間（加夜盤以前的日子）：美東 04:00 開始（冬令台灣 17:00、夏令 16:00），09:30 正常盤是第 reg 分鐘，16:00 收盤（台灣 05:00／04:00，同壹個遊戲日）", G => {
  const C = G.usT(W); assert.strictEqual(C, G.NUM.casino.stock.us.old, "since 以前的日子用 old"); assert.strictEqual(G.usT(S), C);
  assert.strictEqual(C.open, 240); assert.strictEqual(C.reg, 330); assert.strictEqual(C.len, 720); assert.strictEqual(C.earlyLen, 540);
  assert.strictEqual(iso(G.usOpenMs(W)), "2026-11-16T09:00:00.000Z"); assert.strictEqual(twHM(G.usOpenMs(W)), "17:00");
  assert.strictEqual(iso(G.usOpenMs(S)), "2026-07-15T08:00:00.000Z"); assert.strictEqual(twHM(G.usOpenMs(S)), "16:00");
  assert.strictEqual(iso(G.usOpenMs(W) + C.reg * 60000), "2026-11-16T14:30:00.000Z", "正常盤 09:30 美東");
  assert.strictEqual(twHM(G.usOpenMs(W) + C.len * 60000), "05:00"); assert.strictEqual(twHM(G.usOpenMs(S) + C.len * 60000), "04:00");
  assert.strictEqual(G.taipeiDay(G.usOpenMs(W)), W, "盤前開始還是同壹個遊戲日"); assert.strictEqual(G.taipeiDay(G.usOpenMs(S) + C.len * 60000), S);
  assert.strictEqual(G.mkLen("us", EARLY), 540, "提早收盤日到 13:00 美東");
});
T("解析行情：盤前的 K 棒算進來（第壹根盤前的開盤價就是第壹個價），16:00 整那根起的盤後不算", G => {
  const o = G.usOpenMs(W), at = min => Math.floor((o + min * 60000) / 1000);
  const json = { chart: { result: [{ meta: { chartPreviousClose: 100 }, timestamp: [at(5), at(331), at(720), at(760)], indicators: { quote: [{ open: [101, 104, 150, 199], close: [102, 105, 150, 200] }] } }] } };
  const r = G.usParseChart(json, W, o + 400 * 60000);
  assert.strictEqual(r.open, 101); assert.strictEqual(r.px, 105); assert.strictEqual(r.prev, 100);
});
T("第壹個價：04:00 起每分鐘抓；美東 10:00（第 360 分鐘）還沒有才整天休市", G => {
  const doc = G.usDocNew(W);
  assert.strictEqual(G.usNeed(doc, 0).kind, "open"); assert.strictEqual(G.usNeed(doc, 359).kind, "open"); assert.strictEqual(G.usNeed(doc, 360).kind, "giveup");
});
T("盤前就能買賣：抓到第壹個價之後狀態 open、不停盤；view 帶 reg 給畫面標盤前", G => {
  const doc = G.usDocNew(W), house = mkHouse(G, W), ids = G.US_IDS;
  const got = px => Object.fromEntries(ids.map(id => [id, { open: px, prev: 100, px, lag: 0 }]));
  assert.ok(G.usApply(doc, G.usNeed(doc, 2), 2, got(101), "祕密"));
  for (let i = 3; i <= 20; i++) assert.ok(G.usApply(doc, G.usNeed(doc, i), i, got(101 + i / 100), "祕密"));
  const t = G.usOpenMs(W) + 20 * 60000 + 1000;
  const T0 = G.casStockUsApply(house, doc, W, t);
  assert.strictEqual(T0.st, "open"); assert.strictEqual(T0.from, 2);
  assert.strictEqual(G.casStockIdHalt(house, US, W, t), false, "盤前可以買賣");
  const v = G.casStockView(G.casWalletFix(G.casWalletNew(), W), house, W, t, []);
  assert.strictEqual(v.us.reg, 330); assert.strictEqual(v.us.len, 720);
  const h2 = mkHouse(G, W), t0 = G.usOpenMs(W) - 60000; assert.strictEqual(G.casStockUsApply(h2, G.usDocNew(W), W, t0).st, "pre"); assert.strictEqual(G.casStockIdHalt(h2, US, W, t0), true, "04:00 以前不能買賣");
});
T("文件大小：前幾天只有最近 serKeep 天留每分鐘的價，更早的只留收盤", G => {
  let d = G.usDocNew("2026-11-20");
  for (const x of ["2026-11-23", "2026-11-24", "2026-11-25", "2026-11-26", "2026-11-27", "2026-11-30"]) { d.openIdx = 0; d.ser = { [US]: [1, 1.01] }; d.R = { [US]: { px: 101 } }; d.prevReal = { [US]: 100 }; d = G.usDocRoll(d, x, 5); }
  const days = Object.keys(d.days).sort(), K = G.NUM.casino.stock.us.serKeep;
  assert.strictEqual(days.length, 5);
  days.forEach((x, i) => { assert.strictEqual(Object.keys(d.days[x].ser).length > 0, i >= days.length - K, x); assert.strictEqual(d.days[x].close[US], 101, x + " 收盤要留"); });
});

T("盤前報價（CNBC、Nasdaq，11-27）：盤前價、前收、成交時間；沒有盤前成交就用前收；合併成跟 Yahoo 壹樣的格式", G => {
  const c = G.usParseCnbcQuote({ last: "149.30", ExtendedMktQuote: { type: "PRE_MKT", last: "156.48", last_time: "2026-11-27T04:15:38.542-0500" } });
  assert.strictEqual(c.prev, 149.3); assert.strictEqual(c.px, 156.48); assert.strictEqual(new Date(c.tradeMs).toISOString(), "2026-11-27T09:15:38.542Z");
  const none = G.usParseCnbcQuote({ last: "37.13", ExtendedMktQuote: { type: "POST_MKT_PREV", last: "37.00" } });
  assert.strictEqual(none.px, 37.13, "還沒有盤前成交：用前收"); assert.strictEqual(none.tradeMs, null);
  assert.strictEqual(G.usParseCnbcQuote({ last: "壞" }), null); assert.strictEqual(G.usParseCnbcQuote(null), null);
  const n = G.usParseNasdaq({ data: { primaryData: { lastSalePrice: "$1,156.20", netChange: "+6.90", lastTradeTimestamp: "Nov 27, 2026 4:09 AM ET" } } });
  assert.strictEqual(n.px, 1156.2); assert.strictEqual(n.prev, 1149.3); assert.strictEqual(new Date(n.tradeMs).toISOString(), "2026-11-27T09:09:00.000Z");
  assert.strictEqual(G.usParseNasdaq({ data: {} }), null);
  const now = Date.parse("2026-11-27T09:17:38.542Z"), m = G.usPreMerge({ greeneye: c, bluefireyard: none, redclaw: null }, now);
  assert.deepStrictEqual(Object.keys(m).sort(), ["bluefireyard", "greeneye"]);
  assert.strictEqual(m.greeneye.open, 156.48); assert.strictEqual(m.greeneye.prev, 149.3);
  assert.ok(Math.abs(m.greeneye.lag - 2) < 1e-9, "有成交的：自己那筆離現在幾分鐘"); assert.strictEqual(m.bluefireyard.lag, G.US_NO_TRADE, "還沒成交的：當成很久（決定 0186）");
  G.NUM.casino.stock.us.ownLag = false; const m2 = G.usPreMerge({ greeneye: c, bluefireyard: none }, now);
  assert.ok(Math.abs(m2.greeneye.lag - 2) < 1e-9 && m2.bluefireyard.lag === m2.greeneye.lag, "ownLag 關掉：退回整包共用最新那筆");
});

// ---------- 夜盤（決定 0186，翊文 12-08「遊戲裡也跟上」）----------
T("夜盤的時間：前壹天美東 21:00 開始（冬令台灣 10:00、夏令 09:00），04:00 起盤前、09:30 起正常盤、16:00 收；整場在同壹個遊戲日", G => {
  const C = G.NUM.casino.stock.us;
  assert.strictEqual(G.usT(NW), C); assert.ok(NW >= C.since && W < C.since);
  assert.strictEqual(C.open, -180); assert.strictEqual(C.pre, 420); assert.strictEqual(C.reg, 750); assert.strictEqual(C.len, 1140); assert.strictEqual(C.earlyLen, 960); assert.strictEqual(C.giveUp, 780);
  assert.strictEqual(iso(G.usOpenMs(NW)), "2026-12-14T02:00:00.000Z", "星期日美東 21:00"); assert.strictEqual(twHM(G.usOpenMs(NW)), "10:00");
  assert.strictEqual(iso(G.usOpenMs(NS)), "2027-07-14T01:00:00.000Z"); assert.strictEqual(twHM(G.usOpenMs(NS)), "09:00");
  assert.strictEqual(iso(G.usOpenMs(NW) + C.pre * 60000), "2026-12-14T09:00:00.000Z", "盤前 04:00 美東");
  assert.strictEqual(iso(G.usOpenMs(NW) + C.reg * 60000), "2026-12-14T14:30:00.000Z", "正常盤 09:30 美東");
  assert.strictEqual(twHM(G.usOpenMs(NW) + C.len * 60000), "05:00"); assert.strictEqual(twHM(G.usOpenMs(NS) + C.len * 60000), "04:00");
  for (const d of [NW, NS]) { assert.strictEqual(G.taipeiDay(G.usOpenMs(d)), d, "夜盤開始已經是這個遊戲日"); assert.strictEqual(G.taipeiDay(G.usOpenMs(d) + C.len * 60000 - 60000), d, "收盤前還是這個遊戲日"); }
  assert.strictEqual(G.mkLen("us", "2026-12-24"), 960, "提早收盤日（12-24 星期四）到 13:00 美東"); assert.strictEqual(G.mkLen("us", W), 720, "舊日子不變");
  assert.strictEqual(G.usIdx(G.usOpenMs(NW) + 5 * 60000, NW), 5);
});
T("交易日：美東 21:00 以後算隔天；星期五晚上不開（隔天是週末）；星期日晚上是星期壹；since 以前照美東的日期", G => {
  const td = s => G.usTradeDay(Date.parse(s));
  assert.strictEqual(td("2026-12-08T20:59:00-05:00"), "2026-12-08"); assert.strictEqual(td("2026-12-08T21:00:00-05:00"), "2026-12-09");
  assert.strictEqual(td("2026-12-09T03:00:00-05:00"), "2026-12-09"); assert.strictEqual(td("2026-12-09T15:59:00-05:00"), "2026-12-09");
  assert.strictEqual(td("2026-12-07T22:00:00-05:00"), "2026-12-07", "隔天（12-08）還沒有夜盤：照美東的日期，排程算出來不在盤中");
  assert.ok(G.usIdx(Date.parse("2026-12-07T22:00:00-05:00"), "2026-12-07") > G.mkLen("us", "2026-12-07"));
  assert.strictEqual(td("2026-12-11T21:30:00-05:00"), "2026-12-12"); assert.strictEqual(G.outStockWeekend("2026-12-12"), true, "星期五晚上算星期六：週末不開");
  assert.strictEqual(td("2026-12-13T21:00:00-05:00"), "2026-12-14"); assert.strictEqual(G.outStockWeekend("2026-12-14"), false);
  assert.strictEqual(td("2027-03-14T21:00:00-04:00"), "2027-03-15", "換日光節約那個星期日"); assert.strictEqual(G.usIdx(Date.parse("2027-03-14T21:00:00-04:00"), "2027-03-15"), 0);
  G.NUM.casino.stock.us.open = 240; assert.strictEqual(td("2026-12-08T21:00:00-05:00"), "2026-12-08", "沒有夜盤的設定：照美東的日期");
});
T("夜盤壹開始就抓第壹個價；美東 10:00（第 780 分鐘）還沒有才整天休市；舊日子照舊是第 360 分鐘", G => {
  const doc = G.usDocNew(NW);
  assert.strictEqual(G.usNeed(doc, 0).kind, "open"); assert.strictEqual(G.usNeed(doc, 779).kind, "open"); assert.strictEqual(G.usNeed(doc, 780).kind, "giveup");
  assert.strictEqual(G.usNeed(G.usDocNew(W), 360).kind, "giveup");
});
T("夜盤每支看自己的成交：還沒成交的那支標未更新、不能買賣，有成交的可以；成交了就開，幾分鐘沒成交又停（經濟系統的坑第三節）", G => {
  const doc = G.usDocNew(NW), house = mkHouse(G, NW), ids = G.US_IDS, SM = G.NUM.casino.stock.staleMin;
  // US 每分鐘都有成交；US2 開盤時還沒成交（價 ＝ 前收，其實盤後已經漲了），第 10 分鐘才有第壹筆
  const got = (i, px2, lag2) => Object.fromEntries(ids.map(id => [id, id === US2 ? { open: px2, prev: 100, px: px2, lag: lag2 } : { open: 101 + i / 100, prev: 100, px: 101 + i / 100, lag: 0.2 }]));
  assert.ok(G.usApply(doc, G.usNeed(doc, 0), 0, got(0, 100, G.US_NO_TRADE), "祕密"));
  assert.strictEqual(doc.stale[US2], true, "開盤那壹分鐘就標未更新"); assert.ok(!doc.stale[US]);
  for (let i = 1; i <= 9; i++) assert.ok(G.usApply(doc, G.usNeed(doc, i), i, got(i, 100, G.US_NO_TRADE), "祕密"));
  const at = i => G.usOpenMs(NW) + i * 60000 + 1000;
  let T0 = G.casStockUsApply(house, doc, NW, at(9));
  assert.strictEqual(T0.st, "open"); assert.strictEqual(G.casStockIdHalt(house, US, NW, at(9)), false, "有成交的：夜盤可以買賣");
  assert.strictEqual(G.casStockIdHalt(house, US2, NW, at(9)), true, "還沒成交的：不能買賣"); assert.strictEqual(doc.ser[US2][9], 1, "價停在前收");
  assert.ok(G.usApply(doc, G.usNeed(doc, 10), 10, got(10, 108, 0.5), "祕密")); // 第壹筆夜盤成交：+8%
  G.casStockUsApply(house, doc, NW, at(10));
  assert.strictEqual(G.casStockIdHalt(house, US2, NW, at(10)), false, "有成交了：可以買賣"); assert.strictEqual(doc.ser[US2][10], 1.08, "用成交價");
  let k = 11; for (; k <= 10 + SM; k++) { assert.ok(G.usApply(doc, G.usNeed(doc, k), k, got(k, 108, 0.5 + (k - 10)), "祕密")); assert.ok(!doc.stale[US2], "剛成交完 " + SM + " 分鐘內還算新"); }
  for (; k <= 10 + 2 * SM + 1; k++) assert.ok(G.usApply(doc, G.usNeed(doc, k), k, got(k, 108, 0.5 + (k - 10)), "祕密"));
  G.casStockUsApply(house, doc, NW, at(k - 1));
  assert.strictEqual(doc.stale[US2], true, "太久沒成交：又標未更新"); assert.strictEqual(G.casStockIdHalt(house, US2, NW, at(k - 1)), true);
  assert.strictEqual(G.casStockIdHalt(house, US, NW, at(k - 1)), false, "別支不受影響");
  const v = G.casStockView(G.casWalletFix(G.casWalletNew(), NW), house, NW, at(k - 1), []);
  assert.strictEqual(v.us.pre, 420); assert.strictEqual(v.us.reg, 750); assert.strictEqual(v.us.len, 1140); assert.strictEqual(v.us.from, -180);
  const h2 = mkHouse(G, NW), t0 = G.usOpenMs(NW) - 60000; assert.strictEqual(G.casStockUsApply(h2, G.usDocNew(NW), NW, t0).st, "pre"); assert.strictEqual(G.casStockIdHalt(h2, US, NW, t0), true, "21:00 以前不能買賣");
});
T("美國假日（整包都沒有成交）：開了盤但每壹支都標未更新，不能用前收的價買賣", G => {
  const doc = G.usDocNew(NW), house = mkHouse(G, NW), ids = G.US_IDS;
  const rows = Object.fromEntries(ids.map(id => [id, { prev: 100, px: 100, tradeMs: null }]));
  for (let i = 0; i <= 5; i++) assert.ok(G.usApply(doc, G.usNeed(doc, i), i, G.usPreMerge(rows, G.usOpenMs(NW) + i * 60000), "祕密"));
  const t = G.usOpenMs(NW) + 5 * 60000 + 1000; G.casStockUsApply(house, doc, NW, t);
  for (const id of ids) assert.strictEqual(G.casStockIdHalt(house, id, NW, t), true, id);
});
console.log(`${pass} passed, ${fail} failed（美股盤前）`);
process.exit(fail ? 1 : 0);
