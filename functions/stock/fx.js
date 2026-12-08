// 外匯每分鐘的匯率（決定 0171、docs/規劃/經濟/外匯規劃.md）。規則在 shared/stock/fx.js、shared/stock/fx_trade.js。
//  不開新的排程（Cloud Scheduler 免費只有 3 個）：每分鐘、24 小時在跑的 copyTick（functions/casino/copy.js）順便叫 fxRun。
//  來源：CNBC 報價介面一次抓全部（12-04 試抓過：約 0.3 秒、每分鐘有新價、台北晚上台幣也有離岸價）；抓不到退回 Yahoo。兩個都不是官方保證的介面，抓不到就標 stale，不編。
//  真實代號只放這個檔。存在 stocksFx/latest（只有 Functions 碰得到，firestore.rules 沒開放）。週六、週日的遊戲日休市不抓。
import { getFirestore } from "firebase-admin/firestore";
import { fxDocTick, fxFromQuotes, fxGameDay, fxOpenDay } from "../shared/stock/fx.js";
import { keepFxDays } from "./archive.js";

const db = () => getFirestore();
const docRef = () => db().doc("stocksFx/latest");
const CNBC = { USDTWD: "TWD=", USDJPY: "JPY=", EURUSD: "EUR=" };
const YAHOO = { USDTWD: "TWD=X", USDJPY: "JPY=X", EURUSD: "EURUSD=X" };
const UA = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36", Accept: "application/json" };

async function fetchCnbc() {
  const syms = Object.values(CNBC);
  const r = await fetch("https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?symbols=" + encodeURIComponent(syms.join("|")) + "&requestMethod=itv&noform=1&partnerId=2&fund=1&exthrs=1&output=json", { headers: UA, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error("CNBC 回 " + r.status);
  const list = (((await r.json()) || {}).FormattedQuoteResult || {}).FormattedQuote || [], q = {}, t = {};
  for (const [k, sym] of Object.entries(CNBC)) { const x = list.find(v => v.symbol === sym), n = x ? parseFloat(String(x.last).replace(/,/g, "")) : NaN; if (n > 0) { q[k] = n; const ms = Date.parse(x.last_time || x.last_timedate || ""); if (ms > 0) t[k] = ms; } }
  return { q, t };
}
async function fetchYahoo(missing) {
  const q = {}, t = {};
  for (const k of missing) {
    try {
      const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(YAHOO[k])}?interval=1m&range=1d`, { headers: UA, signal: AbortSignal.timeout(8000) });
      if (!r.ok) continue;
      const m = (((await r.json()) || {}).chart || {}).result, px = m && m[0] && m[0].meta ? +m[0].meta.regularMarketPrice : NaN;
      if (px > 0) { q[k] = px; const ms = +m[0].meta.regularMarketTime * 1000; if (ms > 0) t[k] = ms; }
    } catch (e) { /* 抓不到就算了 */ }
  }
  return { q, t };
}
// 抓一次、接進文件。回傳一句給記錄看的
export async function fxRun(nowMs) {
  const day = fxGameDay(nowMs);
  if (!fxOpenDay(day)) return "外匯休市";
  let q = {}, t = {}, err = null;
  const src = {};
  try { const c = await fetchCnbc(); q = c.q; t = c.t; for (const k of Object.keys(q)) src[k] = "cnbc"; } catch (e) { err = e && e.message; }
  const miss = Object.keys(CNBC).filter(k => !(q[k] > 0));
  if (miss.length) { const y = await fetchYahoo(miss); Object.assign(q, y.q); Object.assign(t, y.t); for (const k of Object.keys(y.q)) src[k] = "yahoo"; }
  const got = Object.keys(q).length ? fxFromQuotes(q, { t, src }) : null; // 報價時間太舊（離現在超過 quoteMaxAgeSec）或倒退、換了來源的價：照記、不拿來成交（shared/stock/fx.js 的 fxDocTick）
  await db().runTransaction(async tx => {
    const s = await tx.get(docRef());
    const old = s.exists ? s.data() : null, doc = fxDocTick(old, got, nowMs);
    keepFxDays(tx, db(), old, doc); // 換日清掉的那天另存（外資帳戶開著時，決定 0177）
    tx.set(docRef(), doc);
  });
  const n = got ? Object.keys(got.px).length : 0;
  if (n < 4) console.warn("外匯：這分鐘只抓到 " + n + " 對" + (err ? "（CNBC：" + err + "）" : ""));
  return "外匯 " + n + " 對";
}
// 給 playCore 讀（有快取，每分鐘才變）
let fxCache = null, fxCacheAt = 0;
const FX_CACHE_MS = process.env.FUNCTIONS_EMULATOR === "true" ? 0 : 8 * 1000; // 模擬器裡不快取：實測改完假行情不用等
export async function stocksFx() {
  if (fxCache && Date.now() - fxCacheAt < FX_CACHE_MS) return fxCache;
  try { const s = await docRef().get(); fxCache = s.exists ? s.data() : null; } catch (e) { console.warn("stocksFx 讀不到", e && e.message); }
  fxCacheAt = Date.now();
  return fxCache;
}
