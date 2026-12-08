// 美股盤外時段（盤後、夜盤、盤前）的報價長什麼樣：CNBC、Nasdaq、Yahoo 各看幾支，印原始欄位（只讀公開報價，不碰遊戲、不寫任何東西）
// 用法：node tools/dev/us_quote_probe.cjs [代號,代號…]。改盤外時段的抓價（functions/stock/us.js 的 fetchPre、shared/stock/tw.js 的 usParseCnbcQuote、usParseNasdaq）之前，先在那個時段跑壹次看欄位（決定 0186、0187）
const SYMS = (process.argv[2] || "NVDA,AAPL,QQQ,TSLA,GME,TLRY,UEC").split(",");
const UA = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36", Accept: "application/json" };
const ny = ms => new Date(ms).toLocaleString("en-GB", { timeZone: "America/New_York", hour12: false });
const pick = (o, ks) => Object.fromEntries(ks.filter(k => o && o[k] != null).map(k => [k, o[k]]));
(async () => {
  console.log("現在（美東）", ny(Date.now()));
  try {
    const r = await fetch("https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?symbols=" + encodeURIComponent(SYMS.join("|")) + "&requestMethod=itv&noform=1&partnerId=2&fund=1&exthrs=1&output=json&events=1", { headers: UA, signal: AbortSignal.timeout(8000) });
    const list = (((await r.json()) || {}).FormattedQuoteResult || {}).FormattedQuote || [];
    console.log("== CNBC ==（" + r.status + "）");
    for (const q of list) {
      console.log(q.symbol, JSON.stringify(pick(q, ["last", "last_time", "previous_day_closing", "curmktstatus", "realTime", "exchange"])));
      if (q.ExtendedMktQuote) console.log("   延長：", JSON.stringify(q.ExtendedMktQuote).slice(0, 400));
      const others = Object.keys(q).filter(k => /ext|over|night|pre|post|session|status/i.test(k));
      console.log("   相關欄位：", others.join(" "));
    }
  } catch (e) { console.log("CNBC 失敗", e.message); }
  for (const s of SYMS.slice(0, 4)) {
    try {
      const r = await fetch(`https://api.nasdaq.com/api/quote/${s}/info?assetclass=${["QQQ", "SPY"].includes(s) ? "etf" : "stocks"}`, { headers: UA, signal: AbortSignal.timeout(8000) });
      const d = ((await r.json()) || {}).data || {};
      console.log("== Nasdaq " + s + " ==", JSON.stringify({ marketStatus: d.marketStatus, primaryData: d.primaryData, secondaryData: d.secondaryData }).slice(0, 700));
    } catch (e) { console.log("Nasdaq " + s + " 失敗", e.message); }
  }
  for (const s of SYMS.slice(0, 4)) {
    try {
      const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${s}?interval=1m&range=1d&includePrePost=true`, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(8000) });
      const j = await r.json(), res = j.chart && j.chart.result && j.chart.result[0], m = res && res.meta, ts = (res && res.timestamp) || [], cl = (res && res.indicators && res.indicators.quote[0].close) || [];
      let li = ts.length - 1; while (li >= 0 && cl[li] == null) li--;
      console.log("== Yahoo " + s + " ==（" + r.status + "）K 棒 " + ts.length + " 根；第一根 " + (ts[0] ? ny(ts[0] * 1000) : "—") + "；最後有價的 " + (li >= 0 ? ny(ts[li] * 1000) + " " + cl[li] : "—"));
      console.log("   meta：", JSON.stringify(pick(m, ["regularMarketPrice", "chartPreviousClose", "previousClose", "regularMarketTime", "hasPrePostMarketData"])), "時段：", JSON.stringify(m && m.currentTradingPeriod).slice(0, 500));
    } catch (e) { console.log("Yahoo " + s + " 失敗", e.message); }
  }
})();
