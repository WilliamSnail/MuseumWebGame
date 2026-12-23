// ================================================================
//  九頂鴨舌帽怎麼拿（決定 0223）：做到一件事就送。規則全在這裡（純函式，只改傳進來的 P）。
//  數字在 config.js 的 NUM.caps 和 LIMITED_ITEMS（cap-*，deed 是哪一件事；股票的那三頂另有 stock、days）。
//  畫面（什麼時候叫、跳卡片）在 web/src/panels/ui_caps.js；館友證的九頂那一區在 ui_pass.js。測試 test/game/caps.test.cjs。
//
//  存檔 P.caps ＝ { early: [早上簽到的日期], hold: { 股票 id: 第一次看到持有的日期 }, lost: 地下沒過的日期或 null }
//    是博物館的（不在 VISITOR_KEYS 裡，換參觀者不會跟著換）。lost 由 shared/cellar/pay.js 寫，這裡只讀。
//  ctx ＝ { day: "YYYY-MM-DD", meals: 餐車吃過幾種或 null（還不知道）, stocks: 現在持有的股票 id 陣列或 null（還不知道） }
//    null ＝ 這次不判斷那一件，也不清掉記過的。
//  自由模式一律不給、不記。
//
//  capItems()                九頂的清單（LIMITED_ITEMS 裡 from "deed" 的）
//  newCaps()／fixCaps(c)     空的、讀檔整理（壞掉的格式丟掉）
//  capHour(ms)               那一刻台灣時間幾點（0～23）
//  capStocks(bankHall)       銀行回應 → 現在持有的股票 id（整股、零碎股、外資帳戶裡的美股都算；放空、槓桿、基金不算）。沒有股票資料回 null
//  capEarly(P, day, hour)    簽到時叫：早上的時段才記一天，同一天只記一次。回傳有沒有多記。補簽不要叫
//  capHow(id)                怎麼拿的一句話
//  capProgress(P, id, ctx)   { have, n, need, how, note }。n 是 null ＝ 還不知道；note 是閃電車行那頂等的時候那一句
//  capCheck(P, ctx)          記下看到的持股，做到的都給（已經有的不再給）。回傳 [{ id, events }]
// ================================================================
import { LIMITED_ITEMS, NUM } from "../core/config.js";
import { TZ_HOURS, daysBetween, isFree } from "../core/logic_base.js";
import { grantLimited, ownsLimited } from "./signin.js";
import { OUT_STOCKS } from "../stock/text.js";

const capIsDate = s => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const capIsBox = v => !!v && typeof v === "object" && !Array.isArray(v);
const capKeys = o => (capIsBox(o) ? Object.keys(o).filter(k => o[k]) : []);

export const capItems = () => LIMITED_ITEMS.filter(x => x.from === "deed");
const capItem = id => capItems().find(x => x.id === id) || null;

export function newCaps() { return { early: [], hold: {}, lost: null }; }
export function fixCaps(c) {
  const out = newCaps();
  if (!capIsBox(c)) return out;
  if (Array.isArray(c.early)) out.early = c.early.filter((d, i) => capIsDate(d) && c.early.indexOf(d) === i);
  if (capIsBox(c.hold)) Object.entries(c.hold).forEach(([k, d]) => { if (capIsDate(d)) out.hold[k] = d; });
  if (capIsDate(c.lost)) out.lost = c.lost;
  return out;
}
function capBox(P) {
  const c = P.caps;
  if (!capIsBox(c) || !Array.isArray(c.early) || !capIsBox(c.hold)) P.caps = fixCaps(c);
  return P.caps;
}

export const capHour = ms => new Date(ms + TZ_HOURS * 3600000).getUTCHours();

export function capStocks(bankHall) {
  const list = bankHall && bankHall.stocks && bankHall.stocks.list;
  if (!Array.isArray(list)) return null;
  return list.filter(s => s && (+s.mine > 0 || +s.frac > 0)).map(s => s.id);
}

export function capEarly(P, day, hour) {
  if (!P || isFree(P) || !capIsDate(day) || !(hour >= NUM.caps.earlyFrom && hour < NUM.caps.earlyTo)) return false;
  const c = capBox(P);
  if (c.early.includes(day)) return false;
  c.early.push(day);
  return true;
}

const capStockName = id => (OUT_STOCKS.find(s => s.id === id) || {}).name || id;
export function capHow(id) {
  const it = capItem(id), C = NUM.caps;
  if (!it) return "";
  switch (it.deed) {
    case "talk": return `在地下收藏庫用說話過了 ${C.talk} 種不同的牠。`;
    case "early": return `早上 ${C.earlyFrom} 點到${C.earlyTo === 12 ? "中午" : ` ${C.earlyTo} 點`}來簽到，累計 ${C.early} 天（不用連續）。`;
    case "fail": return "搞砸壹次：做出壹隻失敗作，或地下有壹場沒過。";
    case "art": return `看過 ${C.art} 幅不同的畫（畫廊和今日特展）。`;
    case "meal": return `在餐車吃過 ${C.meal} 種不同的東西。`;
    case "date": return "沒有人知道。";
    case "stock": return `持有${capStockName(it.stock)}（買壹點點就算）。`;
    case "late": return `持有${capStockName(it.stock)}（買壹點點就算）。`;
    case "hold": return `持有${capStockName(it.stock)}，放過 ${it.days} 個晚上。`;
    default: return "";
  }
}

// 做到哪了：{ n, need, done }。n 是 null ＝ 這次不知道
function capState(P, it, ctx) {
  const C = NUM.caps, c = capIsBox(P.caps) ? fixCaps(P.caps) : newCaps(), x = ctx || {};
  const count = (n, need) => ({ n: n === null ? null : Math.min(n, need), need, done: n !== null && n >= need });
  const since = () => (c.hold[it.stock] && capIsDate(x.day) ? Math.max(0, daysBetween(c.hold[it.stock], x.day)) : null);
  switch (it.deed) {
    case "talk": return count(Object.values((P.cellar && P.cellar.how) || {}).filter(h => h && h.talk).length, C.talk);
    case "early": return count(c.early.length, C.early);
    case "fail": return count(capKeys(P.failed).length || c.lost || (P.badges && P.badges.failed) ? 1 : 0, 1);
    case "art": return count(capKeys(P.seen).length + capKeys(P.story && P.story.works).length, C.art);
    case "meal": return count(Number.isFinite(x.meals) ? x.meals : null, C.meal);
    case "date": return { n: 0, need: 0, done: capIsDate(x.day) && x.day >= C.date };
    case "stock": return count(Array.isArray(x.stocks) ? (x.stocks.includes(it.stock) ? 1 : 0) : null, 1);
    case "late": return count(since(), it.days); // 看到過就開始等，中間賣掉也照樣到
    case "hold": { // 要現在還看得到持有才給；不知道現在有沒有就先不判斷
      const s = since(), r = count(Array.isArray(x.stocks) && !x.stocks.includes(it.stock) ? 0 : s === null ? 0 : s, it.days);
      r.done = r.done && Array.isArray(x.stocks);
      return r;
    }
    default: return { n: 0, need: 0, done: false };
  }
}

export function capProgress(P, id, ctx) {
  const it = capItem(id);
  if (!it || !P) return null;
  const have = ownsLimited(P, id), s = capState(P, it, ctx);
  const waiting = !have && it.deed === "late" && !!(P.caps && P.caps.hold && P.caps.hold[it.stock]);
  return { have, n: have ? s.need : s.n, need: s.need, how: capHow(id), note: waiting ? "運送中：明天壹定到。" : "" };
}

export function capCheck(P, ctx) {
  if (!P || isFree(P)) return [];
  const x = ctx || {}, c = capBox(P), out = [];
  if (capIsDate(x.day) && Array.isArray(x.stocks)) capItems().forEach(it => {
    if ((it.deed !== "late" && it.deed !== "hold") || ownsLimited(P, it.id)) return;
    if (x.stocks.includes(it.stock)) { if (!c.hold[it.stock]) c.hold[it.stock] = x.day; }
    else if (it.deed === "hold") delete c.hold[it.stock]; // 中間看到沒有持有：重算
  });
  capItems().forEach(it => {
    if (ownsLimited(P, it.id) || !capState(P, it, x).done) return; // 已經有的不能再給：grantLimited 重複給會換成靈感
    out.push({ id: it.id, events: grantLimited(P, it.id, capIsDate(x.day) ? x.day : null).events });
  });
  return out;
}
