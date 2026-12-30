// 外匯（決定 0171、docs/規劃/經濟/外匯規劃.md）：四對貨幣、遊戲價怎麼算、每分鐘的價怎麼存。只放算術，不碰錢包（錢在 shared/stock/fx_trade.js、stock_lev.js）。
//  遊戲價 ＝ 真實匯率 × scale（整數點數）。賺賠先算成報價那個貨幣（quote），再用 cv 換成籌碼：cv ＝ 「報價貨幣兌台幣」÷ scale（每一點、每一單位外幣值多少籌碼）。
//  日圓兌台幣不用 CNBC 的 JPYTWD=（只到小數點後 3 位）：用美元兌台幣 ÷ 美元兌日圓。
//  時段：週一到週五 24 小時，照遊戲的日子（05:00 換日）：遊戲日是週一到週五就開，週六、週日休市。
//  每分鐘的價放在 stocksFx/latest（伺服器寫，functions/stock/fx.js）：{ days: { 遊戲日: { ser: { id: [每分鐘的價] } } }, daily: { 遊戲日: { id: [開, 高, 低, 收] } }, px, cv, real, t, stale }
//  ser 的位置 ＝ 遊戲日裡第幾分鐘（05:00 是 0）；抓不到的那幾分鐘照前一個價補（沒有變動），stale 標出來。
//  stale ＝ 這一分鐘沒有新報價；ft ＝ 每一對上一次有新報價是什麼時候（ms）；lag ＝ 沒新報價的那幾對已經幾分鐘了（12-07）。
import { NUM } from "../core/config.js";
import { CAS_FX } from "./fx_text.js";
export const FX_PAIRS = [
  { id: "fx_usdtwd", name: "美元／台幣", base: "USD", quote: "TWD", scale: 1000 },
  { id: "fx_jpytwd", name: "日圓／台幣", base: "JPY", quote: "TWD", scale: 100000 },
  { id: "fx_eurusd", name: "歐元／美元", base: "EUR", quote: "USD", scale: 10000 },
  { id: "fx_usdjpy", name: "美元／日圓", base: "USD", quote: "JPY", scale: 100 },
];
export const FX_IDS = FX_PAIRS.map(p => p.id);
export const fxPair = id => FX_PAIRS.find(p => p.id === id) || null;
export const FX_KEEP_DAYS = 8; // 留幾天的每分鐘價（掛單最多 7 天，往回看得到）
export const FX_KEEP_DAILY = 60; // 日 K 的開高低收留幾個開盤日（翊文 12-05：「最多留60天」）
const fxDay = s => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
// 遊戲日（05:00 換日）和那天的第幾分鐘
export const fxGameDay = t => new Date(+t + 3 * 3600000).toISOString().slice(0, 10); // 台北 = UTC+8，05:00 換日 → 往前 5 小時 → UTC+3
// 沒有新報價被擋時說的話：國外放假那幾天（NUM.casino.fx.holidays）改說放假。只換句子，能不能換不看這裡
export const fxStaleText = (day, normal, what) => ((NUM.casino.fx.holidays || []).includes(String(day).slice(5)) ? CAS_FX.holidayStale.replace("{what}", what || "") : normal);
export const fxIdx = t => { const ms = (+t + 3 * 3600000) % 86400000; return Math.floor(ms / 60000); };
// 這個遊戲日開不開（週一到週五）
export const fxOpenDay = day => { if (!fxDay(day)) return false; const [y, m, d] = day.split("-").map(Number), wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); return wd >= 1 && wd <= 5; };
// 報價（真實匯率）→ 四對的遊戲價、真實價、cv。q ＝ { USDTWD, USDJPY, EURUSD }（缺的那對回 null）
//  meta（可以不給）＝ { t: { USDTWD: 報價時間 ms, … }, src: { USDTWD: "cnbc"|"yahoo", … } }：成交只用「報價時間夠新（離現在不超過 NUM.casino.fx.quoteMaxAgeSec 秒、不比上一次用過的舊）、來源沒換」的價（數值平衡 12-04 找到的洞；12-07 決定 0185 從「比上一個新」改成看離現在多久）
export function fxFromQuotes(q, meta) {
  const ok = v => Number.isFinite(+v) && +v > 0, out = { px: {}, real: {}, cv: {}, qt: {}, src: {} }, M = meta || {}, MT = M.t || {}, MS = M.src || {};
  const dep = { fx_usdtwd: ["USDTWD"], fx_usdjpy: ["USDJPY"], fx_eurusd: ["EURUSD"], fx_jpytwd: ["USDTWD", "USDJPY"] };
  const rate = { fx_usdtwd: ok(q.USDTWD) ? +q.USDTWD : null, fx_usdjpy: ok(q.USDJPY) ? +q.USDJPY : null, fx_eurusd: ok(q.EURUSD) ? +q.EURUSD : null };
  rate.fx_jpytwd = rate.fx_usdtwd && rate.fx_usdjpy ? rate.fx_usdtwd / rate.fx_usdjpy : null;
  const toTwd = { TWD: 1, USD: rate.fx_usdtwd, JPY: rate.fx_jpytwd };
  for (const p of FX_PAIRS) {
    const r = rate[p.id], c = toTwd[p.quote];
    if (!r || !c) continue;
    out.real[p.id] = Math.round(r * p.scale) / p.scale;
    out.px[p.id] = Math.round(r * p.scale);
    out.cv[p.id] = c / p.scale;
    const ts = dep[p.id].map(k => +MT[k]).filter(x => x > 0); if (ts.length === dep[p.id].length) out.qt[p.id] = Math.min(...ts);
    const sr = dep[p.id].map(k => MS[k]).filter(Boolean); if (sr.length) out.src[p.id] = sr.join("+");
  }
  return out;
}
// 這一分鐘的報價接進文件（純函式，回傳新的文件）。got ＝ fxFromQuotes 的結果（抓不到傳 null）；沒抓到的對照前一個價補、標 stale
export function fxDocTick(doc, got, t) {
  const D = doc && typeof doc === "object" ? JSON.parse(JSON.stringify(doc)) : {};
  const day = fxGameDay(t), idx = fxIdx(t);
  D.days = D.days && typeof D.days === "object" ? D.days : {};
  D.px = D.px || {}; D.cv = D.cv || {}; D.real = D.real || {}; D.stale = {}; D.qt = D.qt || {}; D.src = D.src || {}; D.ft = D.ft || {}; D.lag = {};
  if (!fxOpenDay(day)) { D.t = +t; D.day = day; D.idx = idx; return D; }
  const today = D.days[day] || (D.days[day] = { ser: {} }), maxAge = (+NUM.casino.fx.quoteMaxAgeSec || 0) * 1000;
  if (!today.gap) today.gap = {};
  for (const p of FX_PAIRS) {
    const id = p.id;
    let fresh = !!(got && got.px[id] > 0);
    const qt = got && got.qt ? +got.qt[id] : 0, sr = got && got.src ? got.src[id] : null;
    // 算不算新報價（決定 0185）：要擋的是「兩分多鐘前的價被當成新價」（12-04 的洞）。來源的報價時間只到分鐘、每分鐘第 1～13 秒才換新，
    //  所以「要比上一次新」會把一半的好報價丟掉（同一個時間、其實是最新的價）。改成：離現在不超過 maxAge、而且不比上一次用過的舊。maxAge 設 0 ＝ 舊規則
    if (fresh && qt > 0 && (maxAge > 0 ? +t - qt > maxAge || (D.qt[id] > 0 && qt < D.qt[id]) : D.qt[id] > 0 && qt <= D.qt[id])) fresh = false;
    const switched = fresh && sr && D.src[id] && sr !== D.src[id]; // 換了來源（CNBC ↔ Yahoo 有固定價差）：這個價照記、不拿來成交
    if (fresh) { D.px[id] = got.px[id]; D.cv[id] = got.cv[id]; D.real[id] = got.real[id]; if (qt > 0) D.qt[id] = qt; if (sr) D.src[id] = sr; D.ft[id] = +t; } else { const ft = +D.ft[id] || +D.qt[id] || 0; D.stale[id] = true; D.lag[id] = ft > 0 ? Math.max(1, Math.round((+t - ft) / 60000)) : 999; }
    const last = D.px[id];
    if (!(last > 0)) continue;
    const a = today.ser[id] || (today.ser[id] = []), g = today.gap[id] || (today.gap[id] = []);
    while (a.length < idx) { g.push(a.length); a.push(a.length ? a[a.length - 1] : last); } // 缺的分鐘照前一個價補（今天第一個價之前就用這個價），記在 gap：不拿來成交
    a[idx] = last;
    a.length = idx + 1;
    if (!fresh || switched) g.push(idx);
    today.gap[id] = [...new Set(g.filter(i => i <= idx))];
  }
  fxDailyFix(D, day);
  const keep = Object.keys(D.days).filter(fxDay).sort().slice(-FX_KEEP_DAYS);
  for (const k of Object.keys(D.days)) if (!keep.includes(k)) delete D.days[k];
  D.t = +t; D.day = day; D.idx = idx;
  return D;
}
// 這一對超過 staleMin 分鐘沒有新報價了嗎：下單、排換匯用這個擋（12-07，翊文買美股被擋）。
//  單一分鐘沒有新報價（D.stale）不擋：來源偶爾給到兩分鐘前的價、或那一分鐘真的沒有報價，隔一分鐘就好。
//  成交本來就只用新價（fxNextReal），所以只是晚一分鐘成交，不會拿舊價成交。舊文件沒有 lag 就當成很久（保守）。
export const fxStaleLong = (D, id) => !!(D && D.stale && D.stale[id]) && !(D.lag && D.lag[id] > 0 && D.lag[id] <= (+NUM.casino.fx.staleMin || 0));
// 一天的開高低收（每一對）：[開, 高, 低, 收]
const fxCandle = a => { let h = a[0], l = a[0]; for (const v of a) { if (v > h) h = v; if (v < l) l = v; } return [a[0], h, l, a[a.length - 1]]; };
const fxDayCandles = T => { const out = {}; for (const id of FX_IDS) { const a = T && T.ser && T.ser[id]; if (Array.isArray(a) && a.length) out[id] = fxCandle(a); } return out; };
// 今天的日 K 每分鐘重算；還有每分鐘價、但日 K 還沒記的舊日子補上；只留最近 FX_KEEP_DAILY 個開盤日
function fxDailyFix(D, day) {
  D.daily = D.daily && typeof D.daily === "object" ? D.daily : {};
  for (const d of Object.keys(D.days).filter(fxDay)) if (d === day || !D.daily[d]) D.daily[d] = fxDayCandles(D.days[d]);
  const keep = Object.keys(D.daily).filter(fxDay).sort().slice(-FX_KEEP_DAILY);
  for (const k of Object.keys(D.daily)) if (!keep.includes(k)) delete D.daily[k];
}
// 某一對的日 K：[日子, 開, 高, 低, 收]，舊到新，到 day 為止
export function fxDailyCandles(doc, id, day) {
  const D = doc || {}, daily = D.daily || {}, days = D.days || {};
  const all = [...new Set(Object.keys(daily).concat(Object.keys(days)))].filter(d => fxDay(d) && d <= day).sort().slice(-FX_KEEP_DAILY);
  return all.map(d => { const c = days[d] ? fxDayCandles(days[d])[id] : daily[d] && daily[d][id]; return c ? [d].concat(c) : null; }).filter(Boolean);
}
// 前一個開盤日的最後一個價（今天的漲跌用）
export function fxPrevClose(doc, day, id) {
  if (!doc || !doc.days) return null;
  const ds = Object.keys(doc.days).filter(d => d < day).sort();
  for (let i = ds.length - 1; i >= 0; i--) { const a = doc.days[ds[i]].ser && doc.days[ds[i]].ser[id]; if (Array.isArray(a) && a.length) return a[a.length - 1]; }
  return null;
}
// 某一分鐘之後第一個「真的抓到的」價：{ idx, px }（gap 的分鐘跳過）；還沒有就 null。成交都用這個（數值平衡 12-04：只用真的新價成交）
// 台幣那兩對週壹台北 09:00 前不成交（翊文 12-04：週壹早上台幣還沒反映美元前壹晚的走勢，照方向做穩賺壹點；數值平衡量的）：從 09:00（遊戲日第 240 分鐘）的價起
export const FX_MON_TWD_IDX = 240;
const fxMonTwd = (id, day) => /twd$/.test(String(id)) && fxDay(day) && new Date(day + "T00:00:00Z").getUTCDay() === 1;
export function fxNextReal(doc, id, day, fromIdx) {
  const T = doc && doc.days && doc.days[day], a = T && T.ser && T.ser[id];
  if (!Array.isArray(a)) return null;
  if (fxMonTwd(id, day)) fromIdx = Math.max(fromIdx, FX_MON_TWD_IDX - 1);
  const gap = new Set((T.gap && T.gap[id]) || []);
  for (let i = Math.max(0, fromIdx + 1); i < a.length; i++) if (!gap.has(i) && a[i] > 0) return { idx: i, px: a[i] };
  return null;
}
