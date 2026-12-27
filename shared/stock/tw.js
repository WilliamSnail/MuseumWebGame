// 美股也用這一份（11-14，規劃 2.8i）：同樣的模型、同樣的錨點加橋，只是時間是美東 09:30～16:00（算日光節約，見 usOpenMs），
// 每個市場的設定各一份（NUM.casino.stock.tw／us），函式最後多一個參數 mk（"tw" 預設、"us"）。真實成分 X 兩邊共用 twX。
// 美股那一天的「日期」＝ 美東的日期＝ 遊戲日期（台灣 05:00 換日）：美東 09:30～16:00 換成台灣時間是 21:30～04:00（夏令）或 22:30～05:00（冬令），
// 都落在同一個遊戲日裡（冬令收盤剛好是隔天 05:00 換日那一刻）。
// 台股盤中價格（11-14，規劃 2.8d；翊文：「盤中也動」「每十五分鐘，但中間可以是隨機的」）。
// 只算數字，不碰時間（時間由呼叫的人傳進來）、不碰亂數函式（用「種子＋伺服器祕密」算，同樣的輸入同樣的輸出，方便驗算）。
//
// 怎麼動：台股 09:00～13:30（分鐘 0～270）。伺服器每 15 分鐘抓壹次真實價（functions/stock/tw.js），第 j 段 ＝ 09:00 起第 15j～15j+15 分鐘。
//   - 第 0 個價 ＝ 真實開盤價 ÷ 真實前壹收盤（開盤跳空），乘上遊戲昨天的收盤；沒有這個價台股今天不開。
//   - 第 j 段結束的錨點 A(j+1) ＝ A(j) × (1 ＋ X × 上壹段真實漲跌 ＋ 隨機)。
//     「上壹段真實漲跌」＝ 這次抓到的真實價 ÷ 上次（15 分鐘前）抓到的；抓不到，這壹段真實成分當 0，只剩隨機（不沿用上壹段的趨勢，不編資料）。
//     X 看資料落後多久（NUM.casino.stock.twX）：落後越久，看即時行情的人領先越多，真實成分壓越低。
//     隨機的幅度 ＝ 該股 15 分鐘標準差 × √(1 − X²)：整體波動跟真實差不多，只是只有 X 那一份是真的。
//   - 兩個錨點中間用「橋」：兩端固定、中間每分鐘隨機走（minSd）。所以知道兩端的人靠橋的抖動也賺不到手續費。
//   - 種子 ＝ 伺服器祕密 ＋ 日期 ＋ 哪支 ＋ 第幾段：玩家猜不到還沒發生的隨機。
// 存的是「相對前壹收盤的倍數」（rel，1.00532 ＝ 比昨天收盤高 0.532%），遊戲價 ＝ 莊家文件裡那天開盤價 × rel（shared/stock/out.js 的 casStockTwApply）。
// 這份資料的樣子（Firestore stocksTw/latest，只有 Functions 碰得到）：
//   { day, openIdx 第壹個價是第幾分鐘抓到的（null＝還沒）, closed 今天不開了, k 已經算到第幾段（橋已建好）,
//     prevReal { id: 真實前壹收盤 }, R { id: { px 上壹次抓到的真實價, seg 第幾段抓的 } }, A { id: 現在這壹段開頭的錨點 },
//     ser { id: [rel × 每分鐘] }, lag { id: 落後分鐘 }, stale { id: true＝這壹段沒抓到真實價 }, log [最近幾次], days { 日期: { openIdx, ser } } }
import { secretRng } from "../core/logic_base.js";
import { NUM } from "../core/config.js";
import { OUT_STOCKS } from "./text.js";

export const TW_IDS = OUT_STOCKS.filter(s => s.market === "tw").map(s => s.id);
export const stockIsTw = id => TW_IDS.includes(id);
export const US_IDS = OUT_STOCKS.filter(s => s.market === "us").map(s => s.id);
export const stockIsUs = id => US_IDS.includes(id);
// 兩個市場各自的名單和設定（設定每次現讀 NUM，測試改了數字馬上生效）
const MKS = { tw: { ids: TW_IDS, C: () => NUM.casino.stock.tw }, us: { ids: US_IDS, C: () => NUM.casino.stock.us } };

// ---------- 美股的時間（美東 America/New_York，日光節約由 Intl 算，不寫死 UTC 差） ----------
const US_TZ = "America/New_York";
let usFmtHour = null, usFmtDay = null;
const usOpenCache = {};
// 美東那天（日期 YYYY-MM-DD）開始交易的毫秒（NUM.casino.stock.us.open；決定 0159 起是盤前 04:00，正常盤 09:30 ＝ 再過 reg 分鐘）。用那天 17:00 UTC 時美東牆上的幾點判斷冬令（12 點）或夏令（13 點）；日光節約都在凌晨 2 點換，不影響 04:00
// 美股那天的時段（open、len、earlyLen、reg、pre、night、rest、giveUp）：since 以前的日子用 old（壹段壹段，before ＝ 這壹段用到哪天以前；決定 0186 加夜盤、0187 加盤後）。只讀這幾個時間欄位
export function usT(day) {
  const C = NUM.casino.stock.us;
  if (!C.since || !C.old || typeof day !== "string" || day >= C.since) return C;
  return (Array.isArray(C.old) ? C.old : [C.old]).find(o => !o.before || day < o.before) || C;
}
export function usOpenMs(day) {
  const T = usT(day), key = day + "|" + T.open;
  if (usOpenCache[key] != null) return usOpenCache[key];
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(day));
  if (!m) return null;
  const y = +m[1], mo = +m[2] - 1, d = +m[3];
  usFmtHour = usFmtHour || new Intl.DateTimeFormat("en-US", { timeZone: US_TZ, hourCycle: "h23", hour: "numeric" });
  const wallH = +usFmtHour.formatToParts(new Date(Date.UTC(y, mo, d, 17))).find(p => p.type === "hour").value;
  const off = (wallH - 17) * 60; // 冬令 −300、夏令 −240（分鐘）
  return (usOpenCache[key] = Date.UTC(y, mo, d, 0, T.open, 0) - off * 60000); // open 是負的 ＝ 前壹天晚上（夜盤 21:00 ＝ −180）；日光節約在週日凌晨換，週日 21:00 已經換好，偏移跟週壹壹樣
}
// 美股提早收盤日（NYSE：13:00 美東收）：感恩節（11 月第 4 個星期四）的隔天、12/24（星期一～四；星期五那年 12/25 是星期六，12/24 整天休市）、7/3（星期一～四；星期五那年 7/4 是星期六，7/3 整天休市）。
// day 是 YYYY-MM-DD（美東的日期）。整天休市的國定假日看下面的 usHoliday
export function usEarlyClose(day) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(day));
  if (!m) return false;
  const y = +m[1], mo = +m[2], d = +m[3], wd = new Date(Date.UTC(y, mo - 1, d)).getUTCDay(); // 0 日 … 6 六
  if (mo === 12 && d === 24) return wd >= 1 && wd <= 4;
  if (mo === 7 && d === 3) return wd >= 1 && wd <= 4;
  if (mo === 11 && wd === 5) { // 感恩節 ＝ 11 月第 4 個星期四；隔天（星期五）提早收盤
    const first = new Date(Date.UTC(y, 10, 1)).getUTCDay(), thanks = 1 + ((4 - first + 7) % 7) + 21;
    return d === thanks + 1;
  }
  return false;
}
// 美股整天休市的日子（紐約證交所的規則，12-24）。只拿來說清楚「今天放假」，不管買賣：
//   決定 0187，假日的前一晚照樣開盤後，之後整天沒有成交、每一支自己標未更新停住。
//   固定日期的（元旦、6/19、7/4、12/25）碰到星期日順延到星期一、碰到星期六提前到星期五；元旦碰到星期六不補（那個星期五照常開）
export function usHoliday(day) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(day));
  if (!m) return false;
  const y = +m[1], mo = +m[2], d = +m[3], wdOf = (a, b) => new Date(Date.UTC(y, a - 1, b)).getUTCDay(), wd = wdOf(mo, d);
  const fixed = (a, b, sat) => { const w = wdOf(a, b), t = new Date(Date.UTC(y, a - 1, b + (w === 0 ? 1 : w === 6 && sat ? -1 : 0))); return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d && !(w === 6 && !sat); };
  const nth = (a, w, n) => mo === a && wd === w && Math.ceil(d / 7) === n; // 那個月第 n 個星期 w
  if (fixed(1, 1, false) || fixed(6, 19, true) || fixed(7, 4, true) || fixed(12, 25, true)) return true;
  if (nth(1, 1, 3) || nth(2, 1, 3) || nth(9, 1, 1) || nth(11, 4, 4) || (mo === 5 && wd === 1 && d + 7 > 31)) return true; // 金恩日、總統日、勞動節、感恩節、陣亡將士紀念日（5 月最後一個星期一）
  // 耶穌受難日＝復活節前兩天（復活節：西曆的算法，Anonymous Gregorian）
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7, k = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * k + 114;
  return Date.UTC(y, mo - 1, d) === Date.UTC(y, Math.floor(n / 31) - 1, (n % 31) + 1) - 2 * 86400000;
}
// 這天之後，下一個美股開盤的交易日什麼時候開始（毫秒）
export function usNextOpen(day) {
  let d = String(day);
  for (let i = 0; i < 10; i++) {
    d = new Date(Date.parse(d + "T00:00:00Z") + 86400000).toISOString().slice(0, 10);
    const wd = new Date(d + "T00:00:00Z").getUTCDay();
    if (wd >= 1 && wd <= 5 && !usHoliday(d)) return usOpenMs(d) + usStartIdx(d) * 60000;
  }
  return null;
}
// 這個市場那天盤中有幾分鐘（台股 len；美股平常 len、提早收盤日 earlyLen）
export function mkLen(mk, day) {
  const C = mk === "us" ? usT(day) : NUM.casino.stock.tw;
  return mk === "us" && usEarlyClose(day) && C.earlyLen > 0 ? C.earlyLen : C.len;
}
// 美東現在是哪一天（YYYY-MM-DD）
export function usNyDay(ms) {
  usFmtDay = usFmtDay || new Intl.DateTimeFormat("en-CA", { timeZone: US_TZ, year: "numeric", month: "2-digit", day: "2-digit" });
  return usFmtDay.format(new Date(ms));
}
// 這個交易日從第幾分鐘開始交易（決定 0187）。有盤後的日子，時間軸從前壹天美東 16:05 起算（第 0 分鐘），但：
//   星期壹：前壹天是週末，星期五的盤後不算，從夜盤（night）開始；
//   其他天：不能比遊戲日早（台灣 05:00 換日 ＝ UTC 前壹天 21:00）。冬令美東 16:05 是台灣 05:05，從第 0 分鐘開始；夏令是台灣 04:05，要等到 05:00（第 55 分鐘）
// 沒有盤後的日子（night 沒設）壹律 0
export function usStartIdx(day) {
  const T = usT(day), m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(day));
  if (!(T.night > 0) || !m) return 0;
  const utc0 = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  if (new Date(utc0).getUTCDay() === 1) return T.night;
  return Math.max(0, Math.ceil((utc0 - 3 * 3600000 - usOpenMs(day)) / 60000));
}
// 這壹分鐘是不是中間休息（真實美股美東 20:00～21:00 不交易；rest ＝ [第幾分鐘, 到第幾分鐘]）
export function usRestAt(day, idx) {
  const R = usT(day).rest;
  return Array.isArray(R) && idx != null && idx >= R[0] && idx <= R[1];
}
// 現在是美股的哪個交易日（決定 0186、0187）：隔天那個交易日開始了（夜盤是前壹天美東 21:00；有盤後是 16:05）就算隔天；隔天沒有提早開始（since 以前）就照美東的日期
export function usTradeDay(ms) {
  const d0 = usNyDay(ms), C = NUM.casino.stock.us;
  if (!(C.open < 0)) return d0;
  const p = d0.split("-").map(Number), d1 = new Date(Date.UTC(p[0], p[1] - 1, p[2] + 1)).toISOString().slice(0, 10);
  return usT(d1).open < 0 && +ms >= usOpenMs(d1) + usStartIdx(d1) * 60000 ? d1 : d0;
}
// 距離美東 day 那天開始交易幾分鐘（決定 0159：04:00 ＝ 0，09:30 正常盤 ＝ 330，16:00 ＝ 720；開始前是負的）。沒給時間回 null
export function usIdx(t, day) {
  if (t == null || !Number.isFinite(+t)) return null;
  const o = usOpenMs(day);
  return o == null ? null : Math.floor((+t - o) / 60000);
}

// 台灣時間距離 09:00 幾分鐘（09:00 ＝ 0，13:30 ＝ 270；開盤前是負的）。沒給時間回 null
export function twIdx(t) {
  if (t == null || !Number.isFinite(+t)) return null;
  const mm = Math.floor(+t / 60000);
  return ((mm + 480) % 1440) - NUM.casino.stock.tw.from;
}

// 資料落後 lagMin 分鐘 → 真實成分 X（NUM.casino.stock.twX 由小到大找第壹個符合的）
export function twXOf(lagMin) {
  const L = typeof lagMin === "number" && isFinite(lagMin) ? Math.max(0, lagMin) : Infinity;
  const row = NUM.casino.stock.twX.find(r => L <= r.lag);
  return row ? row.x : NUM.casino.stock.twX[NUM.casino.stock.twX.length - 1].x;
}

// ---------- 亂數（一塊塊抽：shared/core/logic_base.js 的 secretRng） ----------
const twNorm = r => { const u = Math.max(1e-12, r()), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const twRound = x => Math.round(x * 100000) / 100000;
const twClamp = (x, C) => { const b = C.band / 100; return Math.max(1 - b, Math.min(1 + b, x)); };
const twMinSd = (C, id) => (typeof C.minSd === "object" ? C.minSd[id] : C.minSd) || 0.1; // 美股每支不一樣
const okPx = v => typeof v === "number" && isFinite(v) && v > 0;

// ---------- 這一天的資料 ----------
export function twDocNew(day) {
  return { day, openIdx: null, closed: false, k: -1, prevReal: {}, R: {}, A: {}, ser: {}, lag: {}, stale: {}, log: [], days: {}, fx: null, fxLast: null };
}
// 今天的資料：舊的不是今天，就把舊的收進 days（最多留 keep 天），開新的
// ---------- 股價比例對不上：先停那支 ----------
// 股票合併股數時照比例換；比例對不上之前那支先停。
//   doc.ref { id: [最後收下的真實價, 那天] } 跨日留著；doc.hold { id: 從哪天停的 }；info＝stocksDiv/latest。
//   要手動放行：NUM.casino.stock.unhold 寫 { id: 停的那天 }。
//   股數其實換過、只是資料太晚到（收盤紀錄清掉了，自己看不出來）：unholdSp 也寫同一天，放行時照除權資料補換一次；
//   沒有除權資料就寫 { id: { day: 停的那天, ex: 除權日, r: 倍數 } }（3 併 2 ＝ 2/3；只收合股和超過 50 倍的分割）
export function twHold(doc, id, prev, info, px) {
  const C = NUM.casino.stock, J = C.jump, K = C.jumpPx, near = x => x <= J && x >= 1 / J;
  if (doc.freed && doc.freed[id] === doc.day) return false;
  const held = doc.hold && doc.hold[id], ref = doc.ref && doc.ref[id];
  if (!doc.spFrom) doc.spFrom = doc.day; // 從哪天開始看「晚到的換股」：更早的除權日不回頭換
  const seen = x => { if (!doc.spx) doc.spx = {}; doc.spx[id] = (doc.spx[id] || []).concat(x).slice(-8); };
  if (held && C.unhold && C.unhold[id] === held) {
    const m = C.unholdSp && C.unholdSp[id], hand = m && m.day === held;
    if (m && m !== held && !hand) return true; // 補換寫了、日期對不上：不放行（放行了股數就不會再換）
    if (m === held || hand) {
      const list = hand ? [{ id, kind: "split", ex: m.ex, r: +m.r }] : (info && info.ev) || [];
      const e = list.filter(x => x.id === id && x.kind === "split" && x.r > 0 && (x.r < 1 || x.r > 50) && x.ex <= doc.day && (hand || x.ex >= doc.spFrom) && !(doc.spx && (doc.spx[id] || []).includes(x.ex))).pop();
      const now = okPx(prev) ? prev : px;
      if (hand && !e && !(doc.spx && (doc.spx[id] || []).includes(m.ex))) return true; // 寫錯（倍數不收、日期不對）：不放行
      if (e) { if (!okPx(now)) return true; if (!doc.sp) doc.sp = {}; doc.sp[id] = { day: doc.day, r: e.r, ex: e.ex, old: Math.round(now * e.r * 100) / 100, late: true }; }
    }
    if (hand) seen([m.ex]);
    delete doc.hold[id]; seen(((info && info.ev) || []).filter(e => e.id === id && e.ex <= doc.day).map(e => e.ex)); if (!doc.freed) doc.freed = {}; doc.freed[id] = doc.day; return false; }
  const ev = ((info && info.ev) || []).filter(e => e.id === id && e.kind === "split" && e.r > 0);
  const since = e => (ref ? e.ex > ref[1] && e.ex <= doc.day : e.ex === doc.day);
  // 股數合併、超過 50 倍的分割：除權資料跟價兩邊都對上了才收，收下時記 doc.sp，莊家照著換股數和舊價（shared/stock/out.js 的 stSplitApply）
  const big = e => e.r < 1 || e.r > 50;
  const done = doc.sp && doc.sp[id];
  if (done && done.day === doc.day) return false; // 今天收下過了（記的價還是換之前的，不能再比）
  const match = x => ref && ev.find(e => since(e) && near(x * e.r) && (!big(e) || Math.abs(x * e.r - 1) < Math.abs(x - 1)));
  const hit = ref && okPx(prev) && match(prev / ref[0]);
  let bad = !hit && ev.some(e => big(e) && since(e)); // 資料說股數換了、前收卻還沒換
  // 換股比例接近 1、資料又晚到：價早就收下了。拿除權日前後的收盤看那天有沒有換過：換過就補換，看不出來就停
  const late = !bad && ref && ev.find(e => big(e) && !since(e) && e.ex <= ref[1] && e.ex >= doc.spFrom && !(doc.spx && (doc.spx[id] || []).includes(e.ex)));
  if (late) {
    const days = doc.days || {}, b = Object.keys(days).filter(d => d < late.ex && days[d].close && okPx(days[d].close[id])).sort().pop();
    const X = late.ex === doc.day ? { prev: { [id]: prev }, close: { [id]: px } } : days[late.ex], c0 = b && days[b].close[id];
    const fits = v => Math.abs(v * late.r - 1) < Math.abs(v - 1) && near(v * late.r), at = k => X && X[k] && okPx(X[k][id]) ? X[k][id] / c0 : 0;
    if (c0 && at("prev") && fits(at("prev"))) {
      if (!doc.sp) doc.sp = {}; doc.sp[id] = { day: doc.day, r: late.r, ex: late.ex, old: c0, late: true }; seen([late.ex]);
    } else if (!c0 || !(at("close") || at("prev")) || fits(at("close"))) bad = true;
  }
  if (!bad && held && !(okPx(prev) && okPx(px))) return true; // 這分鐘沒有價可以比：照舊停著
  if (!bad && ref) {
    if (okPx(prev) && !near(prev / ref[0]) && !hit) bad = true;
    if (okPx(px) && (px / ref[0] >= K || px / ref[0] <= 1 / K) && !match(px / ref[0])) bad = true;
  }
  if (bad) { if (!doc.hold) doc.hold = {}; doc.hold[id] = held || doc.day; return true; }
  if (held) delete doc.hold[id];
  if (hit && big(hit)) {
    if (!doc.sp) doc.sp = {}; doc.sp[id] = { day: doc.day, r: hit.r, ex: hit.ex, old: ref[0] }; seen([hit.ex]);
    doc.ref[id] = [prev, doc.day]; if (doc.R) delete doc.R[id]; // 記的價馬上換成新的：之後一直沒有新價，隔天也不會再換一次
    if (doc.prevReal && okPx(doc.prevReal[id]) && !near(prev / doc.prevReal[id])) delete doc.prevReal[id]; // 盤中才換：今天的基準重記
  }
  return false;
}
// serKeep：前幾天只有最近 serKeep 天留每分鐘的價（ser），更早的只留收盤（close、prev）；沒給就全留（台股）
export function twDocRoll(old, day, keep, serKeep) {
  if (old && old.day === day) return old;
  const doc = twDocNew(day);
  if (old && typeof old === "object") {
    const fxOld = okPx(old.fx) ? old.fx : okPx(old.fxLast) ? old.fxLast : null; // 美股匯率：昨天用的，今天還沒抓到前先頂著
    doc.fxLast = fxOld;
    if (old.ohlcDay) doc.ohlcDay = old.ohlcDay; // 每天的開高低收收到哪壹天（shared/stock/daily.js）
    doc.days = Object.assign({}, old.days);
    if (old.hold) doc.hold = Object.assign({}, old.hold);
    if (old.sp) doc.sp = Object.assign({}, old.sp);
    if (old.spFrom) doc.spFrom = old.spFrom;
    if (old.spx) doc.spx = Object.assign({}, old.spx);
    doc.ref = Object.assign({}, old.ref);
    if (!old.ref) for (const d of Object.keys(doc.days).sort()) for (const id of Object.keys((doc.days[d] && doc.days[d].close) || {})) doc.ref[id] = [doc.days[d].close[id], d];
    // close：那天最後壹次抓到的真實價（遊戲價「已經算進去」的那個），prev：真實前壹收盤；2.8h 每天開盤拉回要用
    if (old.day && old.openIdx != null && old.ser) {
      const close = {}, prev = {};
      const held = old.hold || {}; // 停著的那支，今天收到的價不能當收盤
      for (const id of Object.keys(old.R || {})) if (!held[id] && old.R[id] && okPx(old.R[id].px)) close[id] = old.R[id].px;
      for (const id of Object.keys(old.prevReal || {})) if (!held[id] && okPx(old.prevReal[id])) prev[id] = old.prevReal[id];
      doc.days[old.day] = { openIdx: old.openIdx, ser: old.ser, close, prev };
      for (const id of Object.keys(close)) doc.ref[id] = [close[id], old.day];
      const segs = Object.keys(old.R || {}).map(id => (old.R[id] && +old.R[id].seg) || 0);
      if (segs.length) doc.days[old.day].seg = Math.max(...segs); // 那天最後壹個新價在第幾分鐘（晨間行情看那天有沒有走到正常盤，決定 0187）
      if (fxOld) doc.days[old.day].fx = fxOld;
      if (old.halt) doc.days[old.day].halt = old.halt; // 停盤的分鐘（美股改用美金後排換匯的單要看）
    }
    for (const d of Object.keys(doc.days).sort().slice(0, -(keep || 5))) delete doc.days[d];
    if (serKeep > 0) for (const d of Object.keys(doc.days).sort().slice(0, -serKeep)) if (doc.days[d] && doc.days[d].ser && Object.keys(doc.days[d].ser).length) doc.days[d] = Object.assign({}, doc.days[d], { ser: {} });
  }
  return doc;
}

// 這個分鐘（idx）要做什麼：null＝沒事；{ kind: "giveup" }；{ kind: "open", fetch: true }；{ kind: "seg", j, fetch: true|false }
//   fetch false ＝ 錨點時間過了 retry 分鐘還沒抓到：不抓了，這壹段真實成分當 0 直接算
export function twNeed(doc, idx, mk) {
  const C = MKS[mk || "tw"].C();
  const LEN = mkLen(mk || "tw", doc && doc.day);
  if (doc && !doc.closed && doc.openIdx != null && NUM.casino.stock.direct && idx != null && idx > LEN && idx <= LEN + 2 && !doc.fin) return { kind: "fin", fetch: true }; // 收盤後再抓壹次：官方收盤價（台股 13:30 集合競價撮合後；平倉用）
  if (!doc || doc.closed || idx == null || idx < 0 || idx > LEN) return null;
  const rest = mk === "us" && usRestAt(doc.day, idx); // 美股中間休息的那壹小時：不抓價（決定 0187）
  if (doc.openIdx == null) return rest ? null : idx >= (mk === "us" ? usT(doc.day) : C).giveUp ? { kind: "giveup" } : { kind: "open", fetch: true };
  if (NUM.casino.stock.direct) return idx > doc.k ? (rest ? { kind: "rest" } : { kind: "min", fetch: true }) : null; // 直接用真實價：開盤後每分鐘抓壹次（doc.k ＝ 已經做到第幾分鐘）
  const j = doc.k + 1;
  if (j >= LEN / C.seg) return null;
  if (idx < j * C.seg) return null;
  return { kind: "seg", j, fetch: idx - j * C.seg < C.retry };
}

// 把 ser 補到第 upto 分鐘（不夠的用目前錨點平的補上）
function twPad(arr, upto, a) { while (arr.length <= upto) arr.push(a); }

// 建第 j 段的橋，回傳下壹個錨點。ser 已經補到起點。
function twBuild(doc, id, j, secret, ret, x, hasReal, C, LEN) {
  const sd15 = (C.sd15[id] || 0.5) / 100;
  const r = secretRng(`${secret}|${doc.day}|${id}|${j}`);
  const amp = hasReal ? sd15 * Math.sqrt(1 - x * x) : sd15;
  const a = doc.A[id];
  const b = twRound(twClamp(a * (1 + (hasReal ? x * ret : 0) + amp * twNorm(r)), C));
  const arr = doc.ser[id];
  const s = arr.length - 1, e = Math.min(LEN, (j + 1) * C.seg);
  const n = e - s;
  if (n > 0) {
    // 布朗橋：W 是隨機走，橋 ＝ W(i) − (i/n)·W(n)，兩端回到 0
    const W = [0];
    for (let i = 1; i <= n; i++) W.push(W[i - 1] + twNorm(r) * twMinSd(C, id) / 100);
    const base = arr[s];
    for (let i = 1; i <= n; i++) {
      const u = i / n, line = base * Math.pow(b / base, u);
      arr.push(i === n ? b : twRound(twClamp(line * Math.exp(W[i] - u * W[n]), C)));
    }
  }
  doc.A[id] = b;
}

// 做完 need 該做的事。got：抓到的資料 { id: { open, prev, px, lag(分鐘) } } 或 null（沒抓到）。回傳新的 doc（會改傳進來的 doc）。
// open：got[id].open 是真實開盤價、prev 是真實前壹收盤；seg：got[id].px 是這次抓到的真實價。壞資料（非數字）當作這支沒抓到。
// 回傳 false＝沒做成（open 沒有任何壹支有資料，下壹分鐘再試）
export function twApply(doc, need, idx, got, secret, mk, info) {
  mk = mk || "tw";
  const C = MKS[mk].C(), IDS = MKS[mk].ids;
  if (!need) return true;
  if (need.kind === "giveup") { doc.closed = true; return true; }
  const g = got && typeof got === "object" ? got : {};
  if (need.kind === "open") {
    const okIds = IDS.filter(id => g[id] && okPx(g[id].open) && okPx(g[id].prev) && !twHold(doc, id, g[id].prev, info, g[id].open) && !(okPx(g[id].px) && twHold(doc, id, g[id].prev, info, g[id].px)));
    if (!okIds.length) return false;
    const j = Math.floor(idx / C.seg);
    doc.openIdx = idx; doc.k = j - 1; doc.stale = {};
    for (const id of IDS) {
      const ok = okIds.includes(id);
      doc.A[id] = ok ? twRound(twClamp(g[id].open / g[id].prev, C)) : 1;
      doc.prevReal[id] = ok ? g[id].prev : null;
      doc.R[id] = ok ? { px: g[id].open, seg: j } : null;
      doc.lag[id] = ok && Number.isFinite(+g[id].lag) ? +g[id].lag : null;
      if (!ok) doc.stale[id] = true;
      doc.ser[id] = [];
      twPad(doc.ser[id], idx, doc.A[id]);
    }
    if (NUM.casino.stock.direct) { // 直接用真實價：開盤那壹分鐘的價 ＝ 真實開盤價（沒有隨機、沒有橋）
      doc.k = idx; doc.last = {};
      for (const id of IDS) if (okIds.includes(id)) { if (!(mk === "us" && Number.isFinite(+g[id].lag) && +g[id].lag > NUM.casino.stock.staleMin)) doc.last[id] = idx; else doc.stale[id] = true; doc.R[id] = { px: okPx(g[id].px) ? g[id].px : g[id].open, seg: idx }; doc.ser[id] = []; twPad(doc.ser[id], idx, twRound(doc.R[id].px / g[id].prev)); }
      return true;
    }
    return twSegment(doc, j, idx, null, secret, true, mk);
  }
  if (need.kind === "min") return twMinute(doc, idx, g, mk, info);
  if (need.kind === "rest") return twRest(doc, idx, mk);
  if (need.kind === "fin") { // 把最後壹分鐘的價改成官方收盤價（抓到才改；抓不到下壹分鐘再試，最多兩次）
    const LEN = mkLen(mk, doc.day);
    for (const id of IDS) { const row = g[id], prev = doc.prevReal[id], arr = doc.ser[id]; if (!(doc.hold && doc.hold[id]) && Array.isArray(arr) && okPx(prev) && row && okPx(row.px) && row.px / prev >= NUM.casino.stock.sane[0] && row.px / prev <= NUM.casino.stock.sane[1]) { twPad(arr, LEN, arr[arr.length - 1]); arr[LEN] = twRound(row.px / prev); doc.R[id] = { px: row.px, seg: LEN }; } }
    if (Object.keys(g).length || idx >= LEN + 2) doc.fin = true;
    return true;
  }
  return twSegment(doc, need.j, idx, need.fetch ? g : null, secret, false, mk);
}

// 直接用真實價：這壹分鐘（idx）每支的 rel ＝ 真實價 ÷ 真實前壹收盤。抓不到（或資料落後超過 staleMin 分鐘）這壹分鐘價平的接上去；
// 超過 staleMin 分鐘沒有新價的那支標 stale（遊戲暫停那支的買賣）。lag 每分鐘更新
function twMinute(doc, idx, g, mk, info) {
  const IDS = MKS[mk].ids, S = NUM.casino.stock, sm = S.staleMin;
  if (!doc.last || typeof doc.last !== "object") doc.last = {};
  const stale = {};
  for (const id of IDS) {
    const held = twHold(doc, id, g[id] && okPx(g[id].prev) ? g[id].prev : doc.prevReal[id], info, g[id] && g[id].px), row = held ? null : g[id];
    if (held) stale[id] = true;
    // 開盤那壹分鐘沒拿到這支（09:00:00 常常只有幾支有開盤價，其他是 "-"）：之後抓到前壹收盤就補進來，不再整天停著（11-18：15 支整天「未更新」）
    if (!okPx(doc.prevReal[id]) && row && okPx(row.prev)) { doc.prevReal[id] = row.prev; doc.ser[id] = []; twPad(doc.ser[id], idx - 1, twRound(twClamp((okPx(row.open) ? row.open : row.prev) / row.prev, MKS[mk].C()))); }
    const arr = doc.ser[id], prev = doc.prevReal[id];
    if (!Array.isArray(arr) || !okPx(prev)) { stale[id] = true; continue; } // 還是沒有前壹收盤：先停著
    const rel = row && okPx(row.px) ? row.px / prev : null;
    const fresh = rel != null && rel >= S.sane[0] && rel <= S.sane[1] && !(Number.isFinite(+row.lag) && +row.lag > sm);
    if (row && Number.isFinite(+row.lag)) doc.lag[id] = +row.lag;
    const lastRel = arr.length ? arr[arr.length - 1] : 1;
    if (mk === "us" && NUM.casino.fxa && NUM.casino.fxa.on) for (let k = arr.length; k < idx; k++) if (doc.last[id] == null || k - doc.last[id] > sm) twHalt(doc, id, k); // 整段沒抓、平的補上的分鐘
    twPad(arr, idx - 1, lastRel);
    if (fresh) { arr[idx] = twRound(rel); doc.last[id] = idx; doc.R[id] = { px: row.px, seg: idx }; }
    else arr[idx] = lastRel;
    if (doc.last[id] == null || idx - doc.last[id] > sm) stale[id] = true;
  }
  doc.stale = stale; doc.k = idx;
  if (mk === "us" && NUM.casino.fxa && NUM.casino.fxa.on) for (const id of Object.keys(stale)) twHalt(doc, id, idx);
  doc.log = (doc.log || []).concat([{ j: idx, idx, lag: Math.max(0, ...IDS.map(id => Number.isFinite(+doc.lag[id]) ? +doc.lag[id] : 0)), stale: Object.keys(stale).length }]).slice(-40);
  return true;
}

// 中間休息的那壹分鐘（美股美東 20:00～21:00，決定 0187）：不抓價，價平的接上去，每壹支都標未更新（不能買賣）。
// doc.last 不動：休息完要等這支有新的成交才再開
function twRest(doc, idx, mk) {
  const stale = {}, fxa = mk === "us" && NUM.casino.fxa && NUM.casino.fxa.on;
  for (const id of MKS[mk].ids) {
    const arr = doc.ser[id];
    stale[id] = true;
    if (!Array.isArray(arr) || !arr.length) continue;
    if (fxa) for (let k = arr.length; k <= idx; k++) twHalt(doc, id, k);
    twPad(arr, idx, arr[arr.length - 1]);
  }
  doc.stale = stale; doc.k = idx;
  return true;
}

// 這一分鐘這支停盤：記成區間字串 "100-120,130-131"（shared/stock/fxa_us.js 的 fxaInRanges 讀）
function twHalt(doc, id, idx) {
  if (!doc.halt) doc.halt = {};
  const a = doc.halt[id] ? doc.halt[id].split(",") : [], last = a.length ? a[a.length - 1].split("-").map(Number) : null;
  if (last && idx <= last[1] + 1) a[a.length - 1] = last[0] + "-" + Math.max(idx, last[1]); else a.push(idx + "-" + idx);
  doc.halt[id] = a.join(",");
}

function twSegment(doc, j, idx, g, secret, opening, mk) {
  const C = MKS[mk].C(), IDS = MKS[mk].ids;
  const stale = opening ? Object.assign({}, doc.stale) : {};
  for (const id of IDS) {
    const row = g && g[id], arr = doc.ser[id];
    twPad(arr, Math.max(j * C.seg, Math.min(idx, j * C.seg + C.seg - 1)), doc.A[id]); // 錨點時間到了才抓到：先平的補到現在，這段時間玩家看到的就是平的
    let ret = 0, x = 0, hasReal = false;
    if (opening) {
      // 開盤那壹段：開盤價已經完整用在起點（跳空），這壹段沒有「上壹段漲跌」，真實成分 0
      hasReal = false;
    } else if (row && okPx(row.px)) {
      const prev = doc.R[id];
      if (prev && prev.seg === j - 1 && okPx(prev.px)) {
        ret = row.px / prev.px - 1; x = twXOf(row.lag); hasReal = true;
        doc.lag[id] = Number.isFinite(+row.lag) ? +row.lag : null;
      } else stale[id] = true; // 上壹段沒抓到，不能算「上壹段漲跌」
      doc.R[id] = { px: row.px, seg: j };
    } else stale[id] = true;
    if (opening && doc.stale[id]) stale[id] = true;
    twBuild(doc, id, j, secret, ret, x, hasReal, C, mkLen(mk, doc.day));
  }
  doc.stale = stale;
  doc.k = j;
  doc.log = (doc.log || []).concat([{ j, idx, lag: Math.max(0, ...IDS.map(id => Number.isFinite(+doc.lag[id]) ? +doc.lag[id] : 0)), stale: Object.keys(stale).length }]).slice(-40);
  return true;
}

// 補「最近壹次收盤」（11-14，規劃 2.8l：週末、假日、還沒開過盤的時候畫面也要有真實價）：d 那天的收盤價 close { id: 價 }、前壹收盤 prev { id: 價 } 寫進 doc.days[d]
// （跟 twDocRoll 收進去的同壹個樣子，只是沒有盤中的 ser）。今天的資料就是 d、或 days 已經有 d 的收盤，就不動。回傳有沒有寫
export function twBackfill(doc, d, close, prev) {
  if (!doc || !/^\d{4}-\d{2}-\d{2}$/.test(String(d)) || doc.day === d) return false;
  if (doc.days && doc.days[d] && doc.days[d].close && Object.keys(doc.days[d].close).length) return false;
  const c = {}, p = {};
  const J = NUM.casino.stock.jump, ref = doc.ref || {};
  for (const id of Object.keys(close || {})) {
    const x = ref[id] && prev && okPx(prev[id]) ? prev[id] / ref[id][0] : 1; // 停著的、比例對不上的不收（換日不能拿它當新價）
    if (okPx(close[id]) && !(doc.hold && doc.hold[id]) && x <= J && x >= 1 / J) { c[id] = close[id]; if (prev && okPx(prev[id])) p[id] = prev[id]; }
  }
  if (!Object.keys(c).length) return false;
  doc.days = Object.assign({}, doc.days);
  doc.days[d] = { openIdx: null, ser: {}, close: c, prev: p };
  doc.ref = Object.assign({}, ref);
  for (const id of Object.keys(c)) if (!doc.ref[id] || doc.ref[id][1] < d) doc.ref[id] = [c[id], d];
  return true;
}

// 把壹檔的圖表回應（Yahoo 的 v8 chart，1 分鐘 K 棒；格式的解析放這裡好測，不含股票代號，代號在 functions/stock/us.js）變成 { open, prev, px, lag }；day 是美東今天的日期，不是今天的 K 棒（假日、還沒開盤時介面回上壹個交易日）就當沒資料（回 null）。
//   open：今天第壹根 K 棒的開盤價；prev：前壹收盤（meta.chartPreviousClose）；px：最後壹根有價的 K 棒的收盤價；
//   lag：落後幾分鐘 ＝ 現在 − 最後壹根 K 棒的開始時間 − 1 分鐘（那壹根還在走的話，價就是現在的價，落後 0）。
export function usParseChart(json, day, nowMs) {
  const r = json && json.chart && json.chart.result && json.chart.result[0];
  const q = r && r.indicators && r.indicators.quote && r.indicators.quote[0];
  if (!r || !q || !Array.isArray(r.timestamp) || !Array.isArray(q.close)) return null;
  // 只看這個交易日美東 04:00（盤前）以後的 K 棒：Yahoo 壹次只回壹個日曆天（04:00～20:00），夜盤沒有；前壹天盤後的 K 棒它的前收（chartPreviousClose）是再前壹天的，不能用（決定 0187）
  const o0 = usOpenMs(day), from = o0 + Math.max(0, usT(day).pre || 0) * 60000, end = o0 + mkLen("us", day) * 60000;
  let open = null, px = null, last = null;
  r.timestamp.forEach((t, i) => {
    const ms = t * 1000;
    if (ms < from || ms >= end) return; // 盤後、別天的不算（盤前從 04:00 起算進來，決定 0159）；16:00 整那根是盤後第壹根（抓的時候帶了 includePrePost），也不算（也擋掉「今天還沒開盤，回的是昨天」）
    const c = q.close[i], o = q.open && q.open[i];
    if (open == null && typeof o === "number" && o > 0) open = o;
    if (typeof c === "number" && isFinite(c) && c > 0) { px = c; last = ms; }
  });
  const prev = r.meta && (r.meta.chartPreviousClose || r.meta.previousClose);
  if (open == null || px == null || !(prev > 0)) return null;
  return { open, prev, px, lag: Math.max(0, (nowMs - last) / 60000 - 1) };
}

// ---------- 盤前的價（決定 0159 之後，11-27）：Yahoo 的 1 分鐘 K 棒在盤前常常沒有今天的資料，盤前改讀 CNBC、Nasdaq 的報價 ----------
// 字串價 → 數字（"$1,234.50" → 1234.5）；不是正數回 null
export const usPxNum = v => { const n = Number(String(v == null ? "" : v).split(",").join("").split("$").join("")); return Number.isFinite(n) && n > 0 ? n : null; };
// CNBC 報價介面的壹支（FormattedQuote 的壹項）→ { prev, px, tradeMs }。盤前：last 是前壹個交易日的收盤，ExtendedMktQuote.type 是 PRE_MKT 時 last 是盤前最新價。
// 還沒有盤前成交（type 不是 PRE_MKT）：px ＝ 前收、tradeMs null（沒成交價就沒動）。壞資料回 null
// 盤後（決定 0187）：type 是 POST_MKT，last（外層）是今天的收盤，也就是下壹個交易日的前收；12-08 實測夜盤裡沒成交的那幾支 type 是 POST_MKT_PREV（昨天盤後留下來的，時間只有日期），不算
export function usParseCnbcQuote(q) {
  if (!q || typeof q !== "object") return null;
  const prev = usPxNum(q.last), e = q.ExtendedMktQuote;
  if (!prev) return null;
  const pre = e && (e.type === "PRE_MKT" || e.type === "POST_MKT") ? usPxNum(e.last) : null, t = pre && e.last_time ? Date.parse(e.last_time) : NaN;
  return { prev, px: pre || prev, tradeMs: pre && Number.isFinite(t) ? t : null };
}
// Nasdaq 報價介面（api.nasdaq.com/api/quote/代號/info）→ { prev, px, tradeMs }：primaryData.lastSalePrice 是現在的價（盤前就是盤前價），前收 ＝ 現價 − netChange
export function usParseNasdaq(json) {
  const d = json && json.data && json.data.primaryData;
  if (!d) return null;
  const px = usPxNum(d.lastSalePrice), ch = Number(String(d.netChange || "0").split(",").join("")), byCh = px && Number.isFinite(ch) ? Math.round((px - ch) * 10000) / 10000 : null;
  // 盤後、和這個時段還沒成交的那幾支，netChange 是跟「再前壹天」的收盤比（12-08 實測 PTON：現價 5.67、netChange −0.26，其實當天收 5.64）。
  // 這時改用 secondaryData「Closed at …」那壹筆（當天收盤）；兩個差不到 0.2% 就當同壹個收盤，照舊用 現價 − netChange（比較準）
  const s = json.data.secondaryData, close = s && /^Closed at /.test(String(s.lastTradeTimestamp || "")) ? usPxNum(s.lastSalePrice) : null;
  const prev = close && byCh > 0 && Math.abs(byCh / close - 1) > 0.002 ? close : byCh;
  if (!px || !(prev > 0)) return null;
  const m = /([A-Z][a-z]{2} \d{1,2}, \d{4}) (\d{1,2}):(\d{2}) (AM|PM) ET/.exec(String(d.lastTradeTimestamp || ""));
  return { prev, px, tradeMs: m ? usEtMs(m[1], +m[2] % 12 + (m[4] === "PM" ? 12 : 0), +m[3]) : null };
}
// 美東那天幾點幾分 → 毫秒（日光節約用 usOpenMs 算出來的偏移）
function usEtMs(dateText, h, mi) {
  const d = new Date(dateText + " 12:00 UTC"); if (!Number.isFinite(+d)) return null;
  const day = d.toISOString().slice(0, 10), o = usOpenMs(day); if (o == null) return null;
  return o + ((h * 60 + mi) - usT(day).open) * 60000;
}
export const US_NO_TRADE = 9999; // 這個時段還沒有成交：落後當成這麼多分鐘（文件裡存不了 Infinity）
// 很多支的報價 → 跟 Yahoo 那條壹樣的 { id: { open, prev, px, lag } }；lag 取所有有成交的裡面最新那筆（資料源本身的延遲，跟 Yahoo 壹樣套到每壹支）
// minMs（決定 0187）：這個交易日從什麼時候起的成交才算（伺服器給「這個交易日的第 0 分鐘再往前 5 分鐘」）。比它早的是上壹個交易日留下來的（例如星期五的盤後留到星期日晚上），
//   當成還沒成交：價 ＝ 前收、標未更新。沒給就不擋
export function usPreMerge(rows, nowMs, minMs) {
  const ids = Object.keys(rows).filter(id => rows[id] && rows[id].prev > 0);
  const traded = id => Number.isFinite(rows[id].tradeMs) && !(minMs > 0 && rows[id].tradeMs < minMs);
  const ts = ids.filter(traded).map(id => rows[id].tradeMs), lag = ts.length ? Math.max(0, (nowMs - Math.max(...ts)) / 60000) : 0;
  // ownLag（決定 0186）：每支用自己最後壹筆成交離現在多久；還沒成交（tradeMs 沒有）當 US_NO_TRADE 分鐘。整包最新那筆（lag）是資料源本身的延遲，自己的不會比它小
  const own = !!NUM.casino.stock.us.ownLag, out = {};
  for (const id of ids) {
    const ok = traded(id), px = ok || !(minMs > 0) ? rows[id].px : rows[id].prev;
    out[id] = { open: px, prev: rows[id].prev, px, lag: own ? (ok ? Math.round(Math.max(lag, (nowMs - rows[id].tradeMs) / 60000) * 100) / 100 : US_NO_TRADE) : lag };
  }
  return out;
}

// ---------- 美股（規劃 2.8i）：同樣的函式，換成美股的名單和設定 ----------
export const usDocNew = twDocNew;
export const usDocRoll = (old, day, keep) => twDocRoll(old, day, keep, NUM.casino.stock.us.serKeep);
export const usNeed = (doc, idx) => twNeed(doc, idx, "us");
export const usApply = (doc, need, idx, got, secret, info) => twApply(doc, need, idx, got, secret, "us", info);
