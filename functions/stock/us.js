import "../options.js"; // 地區、initializeApp：一定要最先（見 options.js）
// ================================================================
//  美股盤中（11-14，規劃 2.8i）：跟台股盤中（functions/stock/tw.js）同一套做法，只是時間是美東前壹天 16:05～16:00（16:05～20:00 盤後，決定 0187；20:00～21:00 休息；21:00～04:00 夜盤，決定 0186；04:00～09:30 盤前，決定 0159），資料來源換成美股行情。
//  交易日：盤後、夜盤算隔天的（美東週日 21:00 開的是週壹那壹天；週壹沒有盤後），用 shared/stock/tw.js 的 usTradeDay，不要直接用美東的日期。
//  資料來源：Yahoo Finance 的公開圖表介面（query1.finance.yahoo.com/v8/finance/chart，1 分鐘 K 棒，不用金鑰；跟 tools/content/stock/stocks_fetch.cjs 每日資料同一個介面，
//    不是官方保證的介面，可能被擋、改格式、限流；抓不到就標沒資料，不編）。真實代號只放在這個檔（不進 shared/，名字表不寫代號）。
//  「夜光科技指數」對應 QQQ（那斯達克 100 的 ETF，可以交易、盤中有即時價；指數本身 ^IXIC 盤中的資料比較不穩）。
//
//  怎麼跑：排程每分鐘叫一次 stockUsTick（美東週日到週五整天；不在盤中就馬上結束，決定 0186）；時區由 Cloud Scheduler 的 timeZone 處理，夏令冬令都不用改。
//    每次先算「美東現在是哪一天、開盤後第幾分鐘」（shared/stock/tw.js 的 usNyDay、usIdx，Intl 算，日光節約自動對），
//    再讀 stocksUs/latest，usNeed 說要不要抓：這個交易日壹開始（夜盤 21:00）就抓第壹個價（抓到才開盤，超過 10:00 還沒有就整天不開，美國國定假日就是這樣休市）；
//    之後每 15 分鐘壹個錨點，錨點時間過了 3 分鐘內每分鐘重抓；再抓不到，這壹段真實成分當 0，只剩隨機（資料標 stale）。
//  放哪裡（都只有 Functions 碰得到，firestore.rules 沒開放）：
//    stocksUs/latest        今天的錨點、每分鐘的價（相對前壹收盤的倍數）和最近幾天，格式跟 stocksTw/latest 壹樣（日期 ＝ 美東日期 ＝ 遊戲日期）
//    亂數種子用的伺服器祕密跟台股共用 stocksTwSecret/main（stock_tw.js 的 twSecret；種子字串裡有股票 id，兩邊不會撞）
//  行情的落後（lag）：這壹包最新的 K 棒時間離現在幾分鐘（所有股票取最新的），shared/stock/tw.js 的 twXOf 照落後多久決定真實成分 X。
// ================================================================
import { onSchedule } from "firebase-functions/v2/scheduler";
import { getFirestore } from "firebase-admin/firestore";
import { outStockWeekend } from "../shared/stock/core.js";
import { US_IDS, mkLen, twBackfill, usApply, usDocNew, usDocRoll, usIdx, usNeed, usNyDay, usOpenMs, usParseChart, usParseCnbcQuote, usParseNasdaq, usPreMerge, usStartIdx, usT, usTradeDay } from "../shared/stock/tw.js";
import { twSecret } from "./tw.js";
import { keepUsDay, ohlcPrep } from "./archive.js";

const db = () => getFirestore();
const docRef = () => db().doc("stocksUs/latest");

// 遊戲裡的 id → Yahoo 的代號（真實代號只放這裡）
export const US_SYMBOLS = { greeneye: "NVDA", redclaw: "AMD", nightindex: "QQQ", silverapple: "AAPL", flashcar: "TSLA", squarewin: "MSFT", bigshipport: "CCL", greenleafclinic: "TLRY", quantumfrog: "IONQ", smallcore: "OKLO", messengerlab: "MRNA", oldgamestore: "GME", fingerbank: "SOFI", betkingdom: "DKNG", droidhive: "KTOS", treadclub: "PTON", blockpark: "RBLX", popcornhall: "AMC", blackgoldwell: "APA", bluefireyard: "AR", greenglowmine: "UEC", raremountain: "MP", redcoppermine: "FCX", richsoilshop: "MOS", vaultbrick: "UGL", blackbarrel: "UCO", searchshop: "GOOGL", facehall: "META", boxyard: "AMZN", bigindex: "SPY", memoryvault: "MU", sandflash: "SNDK" };
export const US_NAMES = { greeneye: "輝達", redclaw: "超微", nightindex: "那斯達克 100 指數基金", silverapple: "蘋果", flashcar: "特斯拉", squarewin: "微軟", bigshipport: "嘉年華郵輪", greenleafclinic: "Tilray", quantumfrog: "IonQ", smallcore: "Oklo", messengerlab: "Moderna", oldgamestore: "GameStop", fingerbank: "SoFi", betkingdom: "DraftKings", droidhive: "Kratos", treadclub: "Peloton", blockpark: "Roblox", popcornhall: "AMC 院線", blackgoldwell: "APA", bluefireyard: "Antero Resources", greenglowmine: "Uranium Energy", raremountain: "MP Materials", redcoppermine: "Freeport-McMoRan", richsoilshop: "Mosaic", vaultbrick: "ProShares Ultra Gold", blackbarrel: "ProShares Ultra Bloomberg Crude Oil", searchshop: "Alphabet（Google）", facehall: "Meta", boxyard: "Amazon", bigindex: "S&P 500 指數基金", memoryvault: "美光", sandflash: "SanDisk" };
const HOSTS = ["query1.finance.yahoo.com", "query2.finance.yahoo.com"];

async function fetchOne(sym, day, nowMs) {
  let err = null;
  for (const host of HOSTS) {
    try {
      const r = await fetch(`https://${host}/v8/finance/chart/${encodeURIComponent(sym)}?interval=1m&range=1d&includePrePost=true`, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw new Error(host + " 回 " + r.status);
      return usParseChart(await r.json(), day, nowMs);
    } catch (e) { err = e; }
  }
  throw err;
}

// 六檔一起抓。回傳 { id: { open, prev, px, lag } }（抓得到的才有）；全部都抓失敗才丟錯。
// lag 取這壹包裡最小的（所有股票裡最新的那壹根代表資料源本身的延遲，跟台股的算法壹樣），套到每一支
export async function fetchYahoo(nowMs) {
  const day = usTradeDay(nowMs);
  const res = await Promise.allSettled(US_IDS.map(id => fetchOne(US_SYMBOLS[id], day, nowMs)));
  const out = {};
  let errs = [];
  res.forEach((x, i) => { if (x.status === "fulfilled" && x.value) out[US_IDS[i]] = x.value; else if (x.status === "rejected") errs.push(String((x.reason && x.reason.message) || x.reason)); });
  if (!Object.keys(out).length && errs.length) throw new Error(errs[0]);
  const lags = Object.values(out).map(v => v.lag).filter(Number.isFinite);
  const lag = lags.length ? Math.min(...lags) : null;
  for (const id of Object.keys(out)) out[id].lag = lag;
  return out;
}

// ---------- 盤後、夜盤、盤前（美東前壹天 16:05～09:30；盤後 12-08 還沒實測，CNBC 的 type 照 POST_MKT 讀；12-08 實測 CNBC、Nasdaq 夜盤都有即時成交價，Yahoo 沒有）：Yahoo 的 1 分鐘 K 棒在盤前常常還沒有今天的資料（11-27 實測：04:00～04:15 壹根都沒有），
// 改讀 CNBC 的報價介面（壹次抓全部，有盤前價和前收）；CNBC 缺的那幾支用 Nasdaq 的報價補（壹次壹支）；都抓不到才退回 Yahoo。
// 兩個都不是官方保證的介面（跟 Yahoo 壹樣），可能被擋、改格式；抓不到就當沒資料，不編。
const UA = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36", Accept: "application/json" };
const NASDAQ_ETF = new Set(["QQQ", "SPY", "UGL", "UCO"]); // Nasdaq 的報價介面 ETF 要用 assetclass=etf
async function fetchCnbcRows() {
  const syms = US_IDS.map(id => US_SYMBOLS[id]);
  const r = await fetch("https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?symbols=" + encodeURIComponent(syms.join("|")) + "&requestMethod=itv&noform=1&partnerId=2&fund=1&exthrs=1&output=json&events=1", { headers: UA, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error("CNBC 回 " + r.status);
  const list = (((await r.json()) || {}).FormattedQuoteResult || {}).FormattedQuote || [], rows = {};
  for (const q of list) { const id = US_IDS.find(i => US_SYMBOLS[i] === q.symbol), v = usParseCnbcQuote(q); if (id && v) rows[id] = v; }
  return rows;
}
async function fetchNasdaqRow(sym) {
  const r = await fetch(`https://api.nasdaq.com/api/quote/${encodeURIComponent(sym)}/info?assetclass=${NASDAQ_ETF.has(sym) ? "etf" : "stocks"}`, { headers: UA, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error("Nasdaq 回 " + r.status);
  return usParseNasdaq(await r.json());
}
export async function fetchPre(nowMs) {
  let rows = {}, err = null;
  try { rows = await fetchCnbcRows(); } catch (e) { err = e; }
  const miss = US_IDS.filter(id => !rows[id]);
  if (miss.length) {
    const got = await Promise.allSettled(miss.map(id => fetchNasdaqRow(US_SYMBOLS[id])));
    got.forEach((x, i) => { if (x.status === "fulfilled" && x.value) rows[miss[i]] = x.value; else if (!err) err = x.reason; });
  }
  if (!Object.keys(rows).length) { console.warn("盤前 CNBC、Nasdaq 都抓不到，退回 Yahoo：" + String((err && err.message) || err).slice(0, 200)); return fetchYahoo(nowMs); }
  return usPreMerge(rows, nowMs, usOpenMs(usTradeDay(nowMs)) - 5 * 60000); // 這個交易日開始前 5 分鐘以後的成交才算（上壹個交易日留下來的盤後價不算，決定 0187）
}

// 美元對台幣的匯率（11-16，翊文：「×32 可以照今日台幣匯率嗎」）：Yahoo 的 TWD=X，開盤時抓壹次、整天固定。抓不到回 null（遊戲價用昨天的匯率，再沒有就 ×32）。合理範圍 15～60
export function parseFx(json) {
  const m = json && json.chart && json.chart.result && json.chart.result[0] && json.chart.result[0].meta, v = m && m.regularMarketPrice;
  return typeof v === "number" && isFinite(v) && v >= 15 && v <= 60 ? Math.round(v * 10000) / 10000 : null;
}
export async function fetchFx() {
  for (const host of HOSTS) {
    try {
      const r = await fetch(`https://${host}/v8/finance/chart/TWD%3DX?interval=1d&range=1d`, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw new Error(host + " 回 " + r.status);
      const v = parseFx(await r.json());
      if (v) return v;
    } catch (e) { /* 換下壹個 host */ }
  }
  return null;
}
// 補最近壹次收盤（規劃 2.8l）：圖表介面 meta 有最後壹個交易日的收盤（regularMarketPrice）、前壹收盤（chartPreviousClose）、時間（regularMarketTime）。
// 回傳 { day: 美東日期, close: { id }, prev: { id } }；沒有就 null
export function parseYahooClose(json, id) {
  const m = json && json.chart && json.chart.result && json.chart.result[0] && json.chart.result[0].meta;
  if (!m || !(m.regularMarketPrice > 0) || !(m.chartPreviousClose > 0) || !(m.regularMarketTime > 0)) return null;
  return { day: usNyDay(m.regularMarketTime * 1000), id, px: m.regularMarketPrice, prev: m.chartPreviousClose };
}
export async function fetchYahooClose() {
  const rows = await Promise.allSettled(US_IDS.map(async id => {
    let err = null;
    for (const host of HOSTS) {
      try {
        const r = await fetch(`https://${host}/v8/finance/chart/${encodeURIComponent(US_SYMBOLS[id])}?interval=1d&range=5d`, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(8000) });
        if (!r.ok) throw new Error(host + " 回 " + r.status);
        return parseYahooClose(await r.json(), id);
      } catch (e) { err = e; }
    }
    throw err;
  }));
  const ok = rows.filter(x => x.status === "fulfilled" && x.value).map(x => x.value);
  if (!ok.length) return null;
  const day = ok.map(x => x.day).sort().pop(), close = {}, prev = {};
  for (const x of ok) if (x.day === day) { close[x.id] = x.px; prev[x.id] = x.prev; }
  return { day, close, prev };
}
export async function stockUsBackfill(nowMs, fetchFn, dbx) {
  const D = dbx || db(), ref = D.doc("stocksUs/latest");
  let got = null;
  try { got = await (fetchFn || fetchYahooClose)(nowMs); } catch (e) { console.error("美股最近壹次收盤抓不到：" + String((e && e.message) || e).slice(0, 200)); return "抓不到"; }
  if (!got) return "沒資料";
  const today = usTradeDay(nowMs);
  return await D.runTransaction(async tx => {
    const s = await tx.get(ref), old = s.exists ? s.data() : null;
    const doc = old ? usDocRoll(old, old.day && old.day < today ? today : old.day, 5) : usDocNew(today);
    if (got.day >= today || !twBackfill(doc, got.day, got.close, got.prev)) return "不用補";
    doc.updatedAt = nowMs;
    keepUsDay(tx, D, old, doc);
    tx.set(ref, doc);
    return "補了 " + got.day;
  });
}

// 做壹次（每分鐘壹次）。fetchFn、secretFn 可以換掉（測試用）。回傳做了什麼的字串（排程記錄用）
export async function stockUsRun(nowMs, fetchFn, secretFn, dbx, fxFn) {
  const D = dbx || db(), ref = D.doc("stocksUs/latest");
  const day = usTradeDay(nowMs), idx = usIdx(nowMs, day), C = usT(day);
  if (outStockWeekend(day) || idx == null || idx < usStartIdx(day) || idx > mkLen("us", day) + 2) return "不在盤中"; // usStartIdx：星期壹從夜盤才開始、夏令等遊戲日換日（決定 0187）
  const snap = await ref.get();
  const doc0 = usDocRoll(snap.exists ? snap.data() : null, day, 5);
  let need = usNeed(doc0, idx);
  if (!need) return "沒事做";
  let got = null, err = null;
  if (need.fetch) {
    try { got = await (fetchFn || (idx < (C.reg || 0) ? fetchPre : fetchYahoo))(nowMs); } catch (e) { err = String((e && e.message) || e).slice(0, 200); } // 夜盤、盤前讀 CNBC／Nasdaq（11-27、12-08）
  }
  // 匯率：開盤那一分鐘抓；沒抓到的話開盤後 10 分鐘內每分鐘再試（今天還沒有匯率才抓）
  let fx = null;
  if (need.kind === "open" || (doc0.openIdx != null && !(doc0.fx > 0) && idx - doc0.openIdx < 10)) { try { fx = await (fxFn || fetchFx)(); } catch (e) { fx = null; } }
  const secret = await (secretFn || twSecret)();
  const done = await D.runTransaction(async tx => {
    const s = await tx.get(ref);
    const old = s.exists ? s.data() : null, doc = usDocRoll(old, day, 5);
    const ohlc = await ohlcPrep(tx, D, "us", doc); // 換日後收前幾天的開高低收（12-15）
    const first = usNeed(doc, idx);
    if (JSON.stringify(first) !== JSON.stringify(need)) return "別的排程先做了";
    let did = [];
    for (let n = 0, nd = first; nd && n < 30; n++, nd = usNeed(doc, idx)) {
      const useGot = n === 0 ? got : null;
      if (nd.fetch && n > 0) break; // 還要抓的下壹分鐘再來
      if (!usApply(doc, nd, idx, useGot, secret)) { did.push(nd.kind + "沒做成"); break; }
      did.push(nd.kind + (nd.j != null ? nd.j : ""));
    }
    if (fx > 0 && doc.openIdx != null && !(doc.fx > 0)) doc.fx = fx; // 整天固定：今天已經有就不改
    doc.updatedAt = nowMs;
    doc.err = err;
    ohlc();
    keepUsDay(tx, D, old, doc); // 換日收起來的那天整天另存（外資帳戶開著時，決定 0177）
    tx.set(ref, doc);
    return did.join(",");
  });
  if (err) console.error("美股行情抓不到：" + err);
  else if (need.kind === "open" && done.includes("沒做成")) console.warn("美股開盤價還沒有（或格式不對），下一分鐘再試");
  if (need.kind === "giveup") console.warn("美股超過 10:00 還抓不到開盤價，今天美股休市（美國假日是正常的；若今天不是假日，看 Yahoo 介面有沒有改、有沒有擋）");
  return done;
}

// 決定 0186：夜盤從前壹天美東 21:00 開始（週日 21:00 開的是週壹）。cron 壹條寫不出「週日到週四 21～23 點、週壹到週五 0～16 點」，所以週日到週五整天每分鐘都叫，
//   不在盤中（收盤後那 5 分鐘、週日白天、週五收盤後）stockUsRun 第壹行就回去，不讀資料庫、不印紀錄。這樣不用多開壹個排程（Cloud Scheduler 每多壹個排程要錢）
export const stockUsTick = onSchedule({ schedule: "* * * * 0-5", timeZone: "America/New_York", retryCount: 0, timeoutSeconds: 30 }, async () => {
  const now = Date.now(), r = await stockUsRun(now);
  if (r === "不在盤中") return;
  const day = usTradeDay(now);
  if (usIdx(now, day) === usStartIdx(day)) console.log("stockUsBackfill", await stockUsBackfill(now)); // 補上壹個交易日的收盤：這個交易日開始的那壹分鐘做壹次（有盤後是美東 16:05，星期壹是夜盤 21:00）
  console.log("stockUsTick", r);
});

// ---------- 給 functions/casino/core.js 讀 ----------
// 今天的資料放在記憶體 US_CACHE_MS 毫秒（錨點每 15 分鐘才變，價是用時間算的，不必每次都讀）。讀不到就用舊的，沒有就當沒資料（美股不開）
let usCache = null, usCacheAt = 0;
const US_CACHE_MS = process.env.FUNCTIONS_EMULATOR === "true" ? 0 : 8 * 1000; // 模擬器裡不快取：實測改完假行情不用等 // 直接用真實價：價每分鐘變，快取壹下下就好
export async function stocksUs() {
  if (usCache && Date.now() - usCacheAt < US_CACHE_MS) return usCache;
  try { const s = await docRef().get(); usCache = s.exists ? s.data() : null; }
  catch (e) { // 讀失敗：一分鐘內讀到過的還能用；不然回 undefined，跟「還沒有這份」的 null 分開（core 這次不結算）
    console.warn("stocksUs 讀不到", e && e.message);
    return usCache && Date.now() - usCacheAt < 60000 ? usCache : undefined;
  }
  usCacheAt = Date.now();
  return usCache;
}
// 今天哪幾支美股「沒有新行情」（這壹段沒抓到真實價）：畫面標出來。還沒開盤、或今天不開的不算
export function usStale(us, day) {
  if (!us || us.day !== day || us.openIdx == null) return [];
  return US_IDS.filter(id => us.stale && us.stale[id]);
}
