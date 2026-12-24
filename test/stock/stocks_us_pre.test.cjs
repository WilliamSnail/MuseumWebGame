// 美股盤前（決定 0159）和夜盤（決定 0186）：node test/stock/stocks_us_pre.test.cjs（npm test 也會跑）
// 美東 04:00 起就交易（盤前），正常盤 09:30 起，16:00 收；用真的設定（NUM.casino.stock.us）跑，不像 stocks_us.test.cjs 固定成正常盤。
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load(); G.NUM.casino.grants = []; try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 4).join("\n    ")); } };
const W = "2026-11-16", S = "2026-07-15", US = "greeneye", EARLY = "2026-11-27"; // 這幾天都在加夜盤（since）以前：照舊的時段（04:00 起）
const NW = "2026-12-14", NS = "2027-07-14", US2 = "greenleafclinic"; // 夜盤的測試用的日子：星期壹冬令、星期三夏令（先用 era2 把設定固定成只有夜盤的那壹套）
const PW = "2026-12-15", PM = "2026-12-14", PS = "2027-07-14"; // 有盤後的日子（決定 0187）：星期二冬令、星期壹、星期三夏令
// 只有夜盤、沒有盤後的那壹套（決定 0186，只用在 2026-12-09 那壹天）：把設定固定成它，夜盤的測試照舊跑
const era2 = G => { const C = G.NUM.casino.stock.us; Object.assign(C, C.old[1], { since: null, night: 0, rest: null }); return C; };
const iso = ms => new Date(ms).toISOString();
const twHM = ms => new Date(ms + 8 * 3600000).toISOString().slice(11, 16);
const mkHouse = (G, day) => { const house = G.casHouseFix(G.casHouseNew(), day).house; G.casStockHouseFix(house); G.casStockRoll(house, day, {}); return house; };

T("時間（加夜盤以前的日子）：美東 04:00 開始（冬令台灣 17:00、夏令 16:00），09:30 正常盤是第 reg 分鐘，16:00 收盤（台灣 05:00／04:00，同壹個遊戲日）", G => {
  const C = G.usT(W); assert.strictEqual(C, G.NUM.casino.stock.us.old[0], "加夜盤以前的日子用 old 的第壹段"); assert.strictEqual(G.usT(S), C);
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
  assert.strictEqual(G.mkLen("us", W), 720, "舊日子不變"); assert.strictEqual(G.usT("2026-12-09"), G.NUM.casino.stock.us.old[1], "12-09 那天只有夜盤");
  const C = era2(G);
  assert.strictEqual(G.usT(NW), C);
  assert.strictEqual(C.open, -180); assert.strictEqual(C.pre, 420); assert.strictEqual(C.reg, 750); assert.strictEqual(C.len, 1140); assert.strictEqual(C.earlyLen, 960); assert.strictEqual(C.giveUp, 780);
  assert.strictEqual(iso(G.usOpenMs(NW)), "2026-12-14T02:00:00.000Z", "星期日美東 21:00"); assert.strictEqual(twHM(G.usOpenMs(NW)), "10:00");
  assert.strictEqual(iso(G.usOpenMs(NS)), "2027-07-14T01:00:00.000Z"); assert.strictEqual(twHM(G.usOpenMs(NS)), "09:00");
  assert.strictEqual(iso(G.usOpenMs(NW) + C.pre * 60000), "2026-12-14T09:00:00.000Z", "盤前 04:00 美東");
  assert.strictEqual(iso(G.usOpenMs(NW) + C.reg * 60000), "2026-12-14T14:30:00.000Z", "正常盤 09:30 美東");
  assert.strictEqual(twHM(G.usOpenMs(NW) + C.len * 60000), "05:00"); assert.strictEqual(twHM(G.usOpenMs(NS) + C.len * 60000), "04:00");
  for (const d of [NW, NS]) { assert.strictEqual(G.taipeiDay(G.usOpenMs(d)), d, "夜盤開始已經是這個遊戲日"); assert.strictEqual(G.taipeiDay(G.usOpenMs(d) + C.len * 60000 - 60000), d, "收盤前還是這個遊戲日"); }
  assert.strictEqual(G.mkLen("us", "2026-12-24"), 960, "提早收盤日（12-24 星期四）到 13:00 美東");
  assert.strictEqual(G.usIdx(G.usOpenMs(NW) + 5 * 60000, NW), 5);
});
T("交易日：隔天那壹場開始了就算隔天（只有夜盤 21:00、有盤後 16:05）；星期五收盤後算星期六（週末不開）；星期日 21:00 起是星期壹；加夜盤以前照美東的日期", G => {
  const td = s => G.usTradeDay(Date.parse(s));
  assert.strictEqual(td("2026-12-08T20:59:00-05:00"), "2026-12-08"); assert.strictEqual(td("2026-12-08T21:00:00-05:00"), "2026-12-09");
  assert.strictEqual(td("2026-12-09T03:00:00-05:00"), "2026-12-09"); assert.strictEqual(td("2026-12-09T15:59:00-05:00"), "2026-12-09");
  assert.strictEqual(td("2026-12-09T16:04:00-05:00"), "2026-12-09", "收盤後那 5 分鐘還是當天（補官方收盤價）"); assert.strictEqual(td("2026-12-09T16:05:00-05:00"), "2026-12-10", "第壹場盤後");
  assert.strictEqual(G.usIdx(Date.parse("2026-12-09T16:05:00-05:00"), "2026-12-10"), 0); assert.strictEqual(td("2026-12-10T16:04:00-05:00"), "2026-12-10");
  assert.strictEqual(td("2026-12-11T16:05:00-05:00"), "2026-12-12", "星期五收盤後算星期六"); assert.strictEqual(td("2026-12-13T16:05:00-05:00"), "2026-12-13", "星期日白天還是星期日（週末）"); assert.strictEqual(G.outStockWeekend("2026-12-13"), true);
  assert.strictEqual(td("2026-12-13T20:59:00-05:00"), "2026-12-13"); assert.strictEqual(td("2027-07-13T16:59:00-04:00"), "2027-07-13", "夏令：等遊戲日換日（台灣 05:00 ＝ 美東 17:00）"); assert.strictEqual(td("2027-07-13T17:00:00-04:00"), "2027-07-14");
  assert.ok(G.usIdx(Date.parse("2027-07-13T16:59:00-04:00"), "2027-07-13") > G.mkLen("us", "2027-07-13") + 2, "夏令那壹小時排程算出來不在盤中");
  assert.strictEqual(td("2026-12-07T22:00:00-05:00"), "2026-12-07", "隔天（12-08）還沒有夜盤：照美東的日期，排程算出來不在盤中");
  assert.ok(G.usIdx(Date.parse("2026-12-07T22:00:00-05:00"), "2026-12-07") > G.mkLen("us", "2026-12-07"));
  assert.strictEqual(td("2026-12-11T21:30:00-05:00"), "2026-12-12"); assert.strictEqual(G.outStockWeekend("2026-12-12"), true, "星期五晚上算星期六：週末不開");
  assert.strictEqual(td("2026-12-13T21:00:00-05:00"), "2026-12-14"); assert.strictEqual(G.outStockWeekend("2026-12-14"), false);
  assert.strictEqual(td("2027-03-14T21:00:00-04:00"), "2027-03-15", "換日光節約那個星期日"); assert.strictEqual(G.usIdx(Date.parse("2027-03-14T21:00:00-04:00"), "2027-03-15"), G.NUM.casino.stock.us.night, "星期壹從夜盤那壹分鐘開始");
  G.NUM.casino.stock.us.open = 240; assert.strictEqual(td("2026-12-08T21:00:00-05:00"), "2026-12-08", "沒有夜盤的設定：照美東的日期");
});
T("夜盤壹開始就抓第壹個價；美東 10:00（第 780 分鐘）還沒有才整天休市；舊日子照舊是第 360 分鐘", G => {
  assert.strictEqual(G.usNeed(G.usDocNew(W), 360).kind, "giveup"); era2(G);
  const doc = G.usDocNew(NW);
  assert.strictEqual(G.usNeed(doc, 0).kind, "open"); assert.strictEqual(G.usNeed(doc, 779).kind, "open"); assert.strictEqual(G.usNeed(doc, 780).kind, "giveup");
});
T("夜盤每支看自己的成交：還沒成交的那支標未更新、不能買賣，有成交的可以；成交了就開，幾分鐘沒成交又停（經濟系統的坑第三節）", G => {
  era2(G); const doc = G.usDocNew(NW), house = mkHouse(G, NW), ids = G.US_IDS, SM = G.NUM.casino.stock.staleMin;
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
  era2(G); const doc = G.usDocNew(NW), house = mkHouse(G, NW), ids = G.US_IDS;
  const rows = Object.fromEntries(ids.map(id => [id, { prev: 100, px: 100, tradeMs: null }]));
  for (let i = 0; i <= 5; i++) assert.ok(G.usApply(doc, G.usNeed(doc, i), i, G.usPreMerge(rows, G.usOpenMs(NW) + i * 60000), "祕密"));
  const t = G.usOpenMs(NW) + 5 * 60000 + 1000; G.casStockUsApply(house, doc, NW, t);
  for (const id of ids) assert.strictEqual(G.casStockIdHalt(house, id, NW, t), true, id);
});
T("美股整天休市的日子（紐約證交所公布的 2026～2028）；放假那天說「放假」和幾號再開，不說「新的價回來就恢復」（12-24）", G => {
  const want = { 2026: "01-01 01-19 02-16 04-03 05-25 06-19 07-03 09-07 11-26 12-25", 2027: "01-01 01-18 02-15 03-26 05-31 06-18 07-05 09-06 11-25 12-24", 2028: "01-17 02-21 04-14 05-29 06-19 07-04 09-04 11-23 12-25" };
  for (const y of Object.keys(want)) { const l = []; for (let t = Date.UTC(+y, 0, 1); t < Date.UTC(+y + 1, 0, 1); t += 86400000) { const d = new Date(t).toISOString().slice(0, 10); if (G.usHoliday(d)) l.push(d.slice(5)); } assert.strictEqual(l.join(" "), want[y], y); }
  assert.strictEqual(iso(G.usNextOpen("2026-12-25")), "2026-12-28T02:00:00.000Z", "星期五放假：下星期一的夜盤（台灣 10:00）"); assert.strictEqual(iso(G.usNextOpen("2027-01-18")), "2027-01-18T21:05:00.000Z", "星期一放假：隔天的盤後（台灣 05:05）");
  const day = "2026-12-25", doc = G.usDocNew(day), house = mkHouse(G, day), ids = G.US_IDS, t0 = G.usOpenMs(day), rows = Object.fromEntries(ids.map(id => [id, { prev: 100, px: 101, tradeMs: t0 - 3600000 }]));
  for (let i = 0; i <= 5; i++) assert.ok(G.usApply(doc, G.usNeed(doc, i), i, G.usPreMerge(rows, t0 + i * 60000, t0 - 5 * 60000), "祕密"));
  const t = t0 + 5 * 60000 + 1000; G.casStockUsApply(house, doc, day, t); const w = G.casWalletFix(G.casWalletNew(), day); w.chips = 1e6;
  const r = G.casStockBuy(w, house, ids[0], 1, day, t); assert.strictEqual(r.ok, false); assert.ok(/放假/.test(r.reason) && r.reason.includes("12/28 10:00"), r.reason);
  const v = G.casStockView(w, house, day, t, ids).list.find(x => x.id === ids[0]); assert.ok(/放假/.test(v.stale), v.stale);
});

// ---------- 盤後（決定 0187，翊文 12-08「把盤後補上、做成 23 小時」）----------
T("盤後的時間：前壹天美東 16:05 開始（冬令台灣 05:05），20:00～21:00 休息，21:00 夜盤、04:00 盤前、09:30 正常盤、16:00 收；夏令等遊戲日換日（05:00）、星期壹從夜盤開始", G => {
  const C = G.NUM.casino.stock.us, at = (d, i) => twHM(G.usOpenMs(d) + i * 60000);
  assert.strictEqual(G.usT(PW), C); assert.strictEqual(G.usT("2026-12-10"), C, "第壹個有盤後的交易日"); assert.strictEqual(G.usT("2026-12-09"), C.old[1]); assert.strictEqual(G.usT("2026-12-08"), C.old[0]);
  assert.deepStrictEqual([C.open, C.night, C.pre, C.reg, C.len, C.earlyLen, C.giveUp], [-475, 295, 715, 1045, 1435, 1255, 1075]); assert.deepStrictEqual([...C.rest], [235, 294]);
  assert.strictEqual(iso(G.usOpenMs(PW)), "2026-12-14T21:05:00.000Z", "前壹天美東 16:05");
  assert.deepStrictEqual([0, C.rest[0], C.night, C.pre, C.reg, C.len].map(i => at(PW, i)), ["05:05", "09:00", "10:00", "17:00", "22:30", "05:00"], "冬令的台灣時間");
  assert.deepStrictEqual([C.rest[0], C.night, C.pre, C.reg, C.len].map(i => at(PS, i)), ["08:00", "09:00", "16:00", "21:30", "04:00"], "夏令的台灣時間");
  assert.strictEqual(G.usStartIdx(PW), 0); assert.strictEqual(G.usStartIdx(PM), C.night, "星期壹沒有盤後"); assert.strictEqual(G.usStartIdx(PS), 55, "夏令：美東 16:05 是台灣 04:05，等到 05:00"); assert.strictEqual(at(PS, 55), "05:00");
  assert.strictEqual(G.usStartIdx("2026-12-09"), 0, "只有夜盤的那天照舊從第 0 分鐘"); assert.strictEqual(G.usStartIdx(W), 0);
  for (const d of [PW, PM, PS]) { assert.strictEqual(G.taipeiDay(G.usOpenMs(d) + G.usStartIdx(d) * 60000), d, "開始那壹分鐘已經是這個遊戲日"); assert.strictEqual(G.taipeiDay(G.usOpenMs(d) + C.len * 60000 - 60000), d, "收盤前還是這個遊戲日"); }
  assert.strictEqual(G.mkLen("us", "2026-12-24"), 1255, "提早收盤日到 13:00 美東"); assert.strictEqual(at("2026-12-24", 1255), "02:00");
  assert.strictEqual(G.usRestAt(PW, 234), false); assert.strictEqual(G.usRestAt(PW, 235), true); assert.strictEqual(G.usRestAt(PW, 294), true); assert.strictEqual(G.usRestAt(PW, 295), false); assert.strictEqual(G.usRestAt("2026-12-09", 240), false);
});
T("中間休息的那壹小時：不抓價、每壹支都不能買賣、價平的接上去；夜盤開始要等這支有新的成交才再開", G => {
  const doc = G.usDocNew(PW), house = mkHouse(G, PW), ids = G.US_IDS, C = G.NUM.casino.stock.us, R0 = C.rest[0], R1 = C.rest[1];
  const got = (i, lag) => Object.fromEntries(ids.map(id => [id, { open: 101 + i / 1000, prev: 100, px: 101 + i / 1000, lag }]));
  const at = i => G.usOpenMs(PW) + i * 60000 + 1000;
  assert.strictEqual(G.usNeed(G.usDocNew(PW), R0 + 3), null, "還沒有第壹個價：休息時間不抓");
  assert.ok(G.usApply(doc, G.usNeed(doc, 0), 0, got(0, 0.2), "祕密"));
  for (let i = 1; i < R0; i++) { const need = G.usNeed(doc, i); assert.strictEqual(need.kind, "min"); assert.ok(G.usApply(doc, need, i, got(i, 0.2), "祕密")); }
  G.casStockUsApply(house, doc, PW, at(R0 - 1));
  assert.strictEqual(G.casStockIdHalt(house, US, PW, at(R0 - 1)), false, "盤後可以買賣");
  const last = doc.ser[US][R0 - 1];
  for (let i = R0; i <= R1; i++) { const need = G.usNeed(doc, i); assert.strictEqual(need.kind, "rest", "休息：不抓價"); assert.ok(!need.fetch); assert.ok(G.usApply(doc, need, i, {}, "祕密")); }
  assert.strictEqual(doc.k, R1); assert.strictEqual(doc.ser[US].length, R1 + 1); assert.strictEqual(doc.ser[US][R1], last, "價平的接上去");
  for (const id of ids) assert.strictEqual(doc.stale[id], true, id);
  const T0 = G.casStockUsApply(house, doc, PW, at(R0 + 20));
  assert.strictEqual(T0.st, "open");
  for (const id of ids) assert.strictEqual(G.casStockIdHalt(house, id, PW, at(R0 + 20)), true, id + " 休息時不能買賣");
  const v = G.casStockView(G.casWalletFix(G.casWalletNew(), PW), house, PW, at(R0 + 20), []);
  assert.strictEqual(v.us.from, C.open); assert.strictEqual(v.us.len, C.len); assert.strictEqual(v.us.night, C.night); assert.deepStrictEqual(v.us.rest, C.rest); assert.strictEqual(v.us.start, 0); assert.strictEqual(v.us.pre, C.pre); assert.strictEqual(v.us.reg, C.reg);
  if (G.casFxaOn()) assert.ok(doc.halt && /(^|,)235-294$/.test(doc.halt[US]), "休息的分鐘記成停盤（排換匯的單要看）：" + (doc.halt && doc.halt[US]));
  // 夜盤第壹分鐘：報價還是盤後留下來的（很久沒成交）→ 還是不能買賣；有新的成交才開
  assert.strictEqual(G.usNeed(doc, C.night).kind, "min");
  assert.ok(G.usApply(doc, G.usNeed(doc, C.night), C.night, got(C.night, 61), "祕密")); G.casStockUsApply(house, doc, PW, at(C.night));
  assert.strictEqual(G.casStockIdHalt(house, US, PW, at(C.night)), true, "夜盤開了但這支還沒有新的成交");
  assert.ok(G.usApply(doc, G.usNeed(doc, C.night + 1), C.night + 1, got(C.night + 1, 0.3), "祕密")); G.casStockUsApply(house, doc, PW, at(C.night + 1));
  assert.strictEqual(G.casStockIdHalt(house, US, PW, at(C.night + 1)), false, "有新的成交：可以買賣");
});
T("星期壹、夏令：還沒到開始的那壹分鐘算還沒開盤（pre），不能買賣；view 帶 start 給畫面寫幾點開始", G => {
  for (const [d, start] of [[PM, G.NUM.casino.stock.us.night], [PS, 55]]) {
    const house = mkHouse(G, d), t = G.usOpenMs(d) + (start - 1) * 60000;
    assert.strictEqual(G.casStockUsApply(house, G.usDocNew(d), d, t).st, "pre", d); assert.strictEqual(G.casStockIdHalt(house, US, d, t), true);
    assert.strictEqual(G.casStockUsApply(house, G.usDocNew(d), d, t + 60000).st, "pending", d + " 開始了，等第壹個價");
    assert.strictEqual(G.casStockView(G.casWalletFix(G.casWalletNew(), d), house, d, t, []).us.start, start);
  }
});
T("盤後的報價：CNBC 的 POST_MKT 當盤後價（外層 last ＝ 今天收盤 ＝ 下壹個交易日的前收）；上壹個交易日留下來的成交不算；Nasdaq 盤後的前收用「Closed at」那壹筆", G => {
  const c = G.usParseCnbcQuote({ last: "190.00", ExtendedMktQuote: { type: "POST_MKT", last: "193.80", last_time: "2026-12-14T16:20:10.000-0500" } });
  assert.strictEqual(c.prev, 190); assert.strictEqual(c.px, 193.8); assert.strictEqual(iso(c.tradeMs), "2026-12-14T21:20:10.000Z");
  const stale = G.usParseCnbcQuote({ last: "50.00", ExtendedMktQuote: { type: "POST_MKT_PREV", last: "51.00", last_time: "7:52 PM EST" } });
  assert.strictEqual(stale.px, 50); assert.strictEqual(stale.tradeMs, null, "昨天盤後留下來的不算");
  // 這個交易日開始前的成交（星期五的盤後留到星期日晚上）：當成還沒成交，價用前收
  const open = G.usOpenMs(PW), now = open + 20 * 60000, old = { prev: 100, px: 104, tradeMs: open - 3 * 86400000 }, fresh = { prev: 100, px: 102, tradeMs: now - 60000 };
  const m = G.usPreMerge({ greeneye: fresh, bluefireyard: old }, now, open - 5 * 60000);
  assert.strictEqual(m.greeneye.px, 102); assert.ok(m.greeneye.lag <= 1.01);
  assert.strictEqual(m.bluefireyard.px, 100, "舊的成交價不拿來用"); assert.strictEqual(m.bluefireyard.lag, G.US_NO_TRADE);
  assert.strictEqual(G.usPreMerge({ bluefireyard: old }, now).bluefireyard.px, 104, "沒給 minMs 就不擋（照舊）");
  // Nasdaq：盤後 netChange 是跟前壹天的收盤比（12-08 實測），差超過 0.2% 就改用當天收盤
  const n1 = G.usParseNasdaq({ data: { primaryData: { lastSalePrice: "$5.67", netChange: "-0.26", lastTradeTimestamp: "Dec 14, 2026 4:20 PM ET" }, secondaryData: { lastSalePrice: "$5.64", lastTradeTimestamp: "Closed at Dec 14, 2026 4:00 PM ET" } } });
  assert.strictEqual(n1.px, 5.67); assert.strictEqual(n1.prev, 5.64, "前收用當天收盤"); assert.strictEqual(iso(n1.tradeMs), "2026-12-14T21:20:00.000Z");
  const n2 = G.usParseNasdaq({ data: { primaryData: { lastSalePrice: "$101.00", netChange: "+1.00", lastTradeTimestamp: "Dec 15, 2026 4:09 AM ET" }, secondaryData: { lastSalePrice: "$100.01", lastTradeTimestamp: "Closed at Dec 14, 2026 4:00 PM ET" } } });
  assert.strictEqual(n2.prev, 100, "差不到 0.2%：照舊用 現價 − netChange");
});
T("正常盤的 K 棒（Yahoo）：只算當天美東 04:00～16:00 的；前壹天的盤後、夜盤時段的不算", G => {
  const o = G.usOpenMs(PW), C = G.NUM.casino.stock.us, at = min => Math.floor((o + min * 60000) / 1000);
  const json = { chart: { result: [{ meta: { chartPreviousClose: 100 }, timestamp: [at(10), at(C.night + 5), at(C.pre + 5), at(C.reg + 1), at(C.len), at(C.len + 30)], indicators: { quote: [{ open: [90, 91, 101, 104, 150, 199], close: [90, 91, 102, 105, 150, 200] }] } }] } };
  const r = G.usParseChart(json, PW, o + (C.reg + 60) * 60000);
  assert.strictEqual(r.open, 101, "第壹根是盤前 04:00 以後的"); assert.strictEqual(r.px, 105); assert.strictEqual(r.prev, 100);
});
T("換日：收進 days 的那天記最後壹個新價在第幾分鐘（seg），晨間行情靠它知道那天有沒有走到正常盤", G => {
  let d = G.usDocNew(PM); d.openIdx = 300; d.ser = { [US]: [1, 1.01] }; d.R = { [US]: { px: 101, seg: 1435 }, [US2]: { px: 50, seg: 900 } }; d.prevReal = { [US]: 100, [US2]: 50 };
  d = G.usDocRoll(d, PW, 5);
  assert.strictEqual(d.days[PM].seg, 1435); assert.strictEqual(d.days[PM].close[US], 101); assert.strictEqual(d.days[PM].prev[US], 100);
});
console.log(`${pass} passed, ${fail} failed（美股盤前）`);
process.exit(fail ? 1 : 0);
