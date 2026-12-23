// ================================================================
//  九頂鴨舌帽怎麼拿（決定 0223）：做到一件事就送一份材料，做一隻戴它的佩佩用掉一份。規則全在這裡（純函式，只改傳進來的 P）。
//  數字在 config.js 的 NUM.caps 和 LIMITED_ITEMS（cap-*，deed 是哪一件事；股票的那三頂另有 stock、days）。
//  畫面（什麼時候叫、跳卡片）在 web/src/panels/ui_caps.js；館友證的九頂那一區在 ui_pass.js。測試 test/game/caps.test.cjs。
//
//  有限的（翊文 12-23）：
//    - 第一次做到 → 這頂帽子打開、給一份材料（P.limited.stock[帽子名]，跟星光絨同一格）。
//    - 用掉的地方是 core/logic_base.js 的 finishMake（做成失敗作不用掉）；沒有材料時 core/logic.js 的 canMake 會擋。融合不會遺傳這九頂（core/systems.js 的 fusionChild）。
//    - 手上最多放一份。上次給完之後又做到一次，就再給一份：手上還有的話先等著，用掉了下次看的時候就給。
//    - 股票那三頂看的是現在：手上那份用掉以前就把股票賣光，下一份要重新持有才算。股票分割讓股數變多會當成又買了（很少發生，最多多一份）。
//    - 「關不掉帽」（deed 是 date）只給一次。以前的限定帽子不是材料，不受影響。
//
//  存檔 P.caps：都是「上次給完之後」的，給一份就從頭算。是博物館的（不在 VISITOR_KEYS 裡，換參觀者不會跟著換）
//    early: [早上簽到的日期]   talk: [用說話過的守門 id]（shared/cellar/pay.js 寫）   lost: 搞砸那天的日期或 null（pay.js 和 finishMake 寫）
//    hold: { 股票 id: 第一次看到持有的日期 }   base: { 帽子 id: 上次給的時候的數字（看過幾幅、吃過幾份、有幾股） }
//  ctx ＝ { day: "YYYY-MM-DD", meals: 餐車吃過幾種, ate: 餐車總共吃過幾份, stocks: 現在持有的股票 { id: 股數 } }，還不知道的是 null
//    null ＝ 這次不判斷那一件，也不清掉記過的。
//  自由模式一律不給、不記，材料用不完。
//
//  capItems()                九頂的清單（LIMITED_ITEMS 裡 from "deed" 的）
//  newCaps()／fixCaps(c)     空的、讀檔整理（壞掉的格式丟掉）
//  capHour(ms)               那一刻台灣時間幾點（0～23）
//  capStocks(bankHall)       銀行回應 → 現在持有的股票 { id: 股數 }（整股、零碎股、外資帳戶裡的美股都算；放空、槓桿、基金不算）。沒有股票資料回 null
//  capEarly(P, day, hour)    簽到時叫：早上的時段才記一天，同一天只記一次。回傳有沒有多記。補簽不要叫
//  capHow(id, again)         怎麼拿的一句話；again：再拿一份要做什麼（不加句號，接在別的字後面）
//  capLeft(P, id)            手上有幾份材料（自由模式 Infinity）
//  capOut(P, opt)            這頂帽子現在不能拿來做的原因；可以做、不是九頂的回空字串
//  capProgress(P, id, ctx)   { have, left, n, need, ready, how, note }。有了以後 n、need、how 是下一份的；ready ＝手上還有，下一份也做到了。n 是 null ＝ 還不知道，或不告訴玩家（閃電車行那頂不寫幾天）；note 是閃電車行那頂等的時候那一句
//  capCheck(P, ctx)          記下看到的持股，做到的都給。回傳 [{ id, again（不是第一次）, events }]
// ================================================================
import { LIMITED_ITEMS, NUM } from "../core/config.js";
import { TZ_HOURS, daysBetween, isFree } from "../core/logic_base.js";
import { grantLimited, limitedBox, ownsLimited, stockOf } from "./signin.js";
import { OUT_STOCKS } from "../stock/text.js";

const capIsDate = s => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const capIsBox = v => !!v && typeof v === "object" && !Array.isArray(v);
const capKeys = o => (capIsBox(o) ? Object.keys(o).filter(k => o[k]) : []);
const capUniq = (a, ok) => (Array.isArray(a) ? a.filter((d, i) => ok(d) && a.indexOf(d) === i) : []);

export const capItems = () => LIMITED_ITEMS.filter(x => x.from === "deed");
const capItem = id => capItems().find(x => x.id === id) || null;

export function newCaps() { return { early: [], talk: [], hold: {}, base: {}, lost: null }; }
export function fixCaps(c) {
  const out = newCaps();
  if (!capIsBox(c)) return out;
  out.early = capUniq(c.early, capIsDate);
  out.talk = capUniq(c.talk, s => typeof s === "string" && !!s);
  if (capIsBox(c.hold)) Object.entries(c.hold).forEach(([k, d]) => { if (capIsDate(d)) out.hold[k] = d; });
  if (capIsBox(c.base)) Object.entries(c.base).forEach(([k, n]) => { if (capItem(k) && Number.isFinite(n) && n >= 0) out.base[k] = n; });
  if (capIsDate(c.lost)) out.lost = c.lost;
  return out;
}
function capBox(P) {
  const c = P.caps;
  if (!capIsBox(c) || !Array.isArray(c.early) || !Array.isArray(c.talk) || !capIsBox(c.hold) || !capIsBox(c.base)) P.caps = fixCaps(c);
  return P.caps;
}

export const capHour = ms => new Date(ms + TZ_HOURS * 3600000).getUTCHours();

export function capStocks(bankHall) {
  const list = bankHall && bankHall.stocks && bankHall.stocks.list;
  if (!Array.isArray(list)) return null;
  const out = {};
  list.forEach(s => { const n = s ? Math.max(0, +s.mine || 0) + Math.max(0, +s.frac || 0) : 0; if (n > 0) out[s.id] = n; });
  return out;
}
const capShares = (x, it) => Math.max(0, +x.stocks[it.stock] || 0);

export function capEarly(P, day, hour) {
  if (!P || isFree(P) || !capIsDate(day) || !(hour >= NUM.caps.earlyFrom && hour < NUM.caps.earlyTo)) return false;
  const c = capBox(P);
  if (c.early.includes(day) || c.early.length >= NUM.caps.early) return false; // 滿了：手上那份用掉就給
  c.early.push(day);
  return true;
}

const capStockName = id => (OUT_STOCKS.find(s => s.id === id) || {}).name || id;
export function capHow(id, again) {
  const it = capItem(id), C = NUM.caps;
  if (!it) return "";
  if (again) switch (it.deed) {
    case "talk": return `再用說話過 ${C.talk} 種不同的牠`;
    case "early": return `早上再來簽到 ${C.early} 天`;
    case "fail": return "再搞砸壹次";
    case "art": return `再看 ${C.artAgain} 幅沒看過的畫`;
    case "meal": return `再到餐車吃 ${C.meal} 份`;
    case "stock": return `再多買壹點${capStockName(it.stock)}`;
    case "late": return `持有${capStockName(it.stock)}`;
    case "hold": return `${capStockName(it.stock)}再抱著過 ${it.days} 個晚上`;
    default: return "";
  }
  switch (it.deed) {
    case "talk": return `在地下收藏庫用說話過了 ${C.talk} 種不同的牠。`;
    case "early": return `早上 ${C.earlyFrom} 點到${C.earlyTo === 12 ? "中午" : ` ${C.earlyTo} 點`}來簽到，累計 ${C.early} 天（不用連續）。`;
    case "fail": return "搞砸壹次：做出壹隻失敗作，或地下有壹場沒過。";
    case "art": return `看過 ${C.art} 幅不同的畫（畫廊和今日特展）。`;
    case "meal": return `在餐車吃過 ${C.meal} 種不同的東西。`;
    case "date": return "沒有人知道。";
    case "stock": return `持有${capStockName(it.stock)}（買壹點點就算）。`;
    case "late": return `持有${capStockName(it.stock)}（買壹點點就算）。`;
    case "hold": return `持有${capStockName(it.stock)}，抱著過 ${it.days} 個晚上。`;
    default: return "";
  }
}

export function capLeft(P, id) { const it = capItem(id); return it && P ? stockOf(P, it.opt) : 0; }
export function capOut(P, opt) {
  const it = capItems().find(x => x.opt === opt);
  if (!it || !P || stockOf(P, opt) > 0) return "";
  return it.deed === "date" ? `「${opt}」只有壹頂，已經戴走了` : `「${opt}」的材料用完了：${capHow(it.id, true)}`;
}

const capArt = P => capKeys(P.seen).length + capKeys(P.story && P.story.works).length;
// 做到哪了：{ n, need, done }。n 是 null ＝ 這次不知道。拿過一次以後，算的是上次給完之後的
function capState(P, it, ctx) {
  const C = NUM.caps, c = capIsBox(P.caps) ? fixCaps(P.caps) : newCaps(), x = ctx || {}, again = ownsLimited(P, it.id), base = c.base[it.id];
  const count = (n, need) => ({ n: n === null ? null : Math.max(0, Math.min(n, need)), need, done: n !== null && n >= need });
  const since = () => (c.hold[it.stock] && capIsDate(x.day) ? Math.max(0, daysBetween(c.hold[it.stock], x.day)) : null);
  switch (it.deed) {
    case "talk": return count(again ? c.talk.length : Object.values((P.cellar && P.cellar.how) || {}).filter(h => h && h.talk).length, C.talk);
    case "early": return count(c.early.length, C.early);
    case "fail": return count(c.lost || (!again && (capKeys(P.failed).length || (P.badges && P.badges.failed))) ? 1 : 0, 1);
    case "art": return again ? count(capArt(P) - (base || 0), C.artAgain) : count(capArt(P), C.art);
    case "meal": return again ? count(Number.isFinite(x.ate) && Number.isFinite(base) ? x.ate - base : null, C.meal) : count(Number.isFinite(x.meals) ? x.meals : null, C.meal);
    case "date": return { n: 0, need: 0, done: !again && capIsDate(x.day) && x.day >= C.date };
    case "stock": return count(capIsBox(x.stocks) ? (capShares(x, it) > (again ? base || 0 : 0) ? 1 : 0) : null, 1);
    case "late": return count(since(), it.days); // 看到過就開始等，中間賣掉也照樣到
    case "hold": { // 要現在還看得到持有才給；不知道現在有沒有就先不判斷
      const s = since(), r = count(capIsBox(x.stocks) && !capShares(x, it) ? 0 : s === null ? 0 : s, it.days);
      r.done = r.done && capIsBox(x.stocks);
      return r;
    }
    default: return { n: 0, need: 0, done: false };
  }
}

export function capProgress(P, id, ctx) {
  const it = capItem(id);
  if (!it || !P) return null;
  const have = ownsLimited(P, id), left = capLeft(P, id), s = capState(P, it, ctx), idle = have && left > 0;
  const waiting = !idle && it.deed === "late" && !!(P.caps && P.caps.hold && P.caps.hold[it.stock]);
  return { have, left, n: it.deed === "late" ? null : s.n, need: s.need, ready: idle && s.done, how: capHow(id, have), note: waiting ? "運送中：明天壹定到。" : "" };
}

// 給一份，那件事從頭算
function capGive(P, it, x) {
  const c = capBox(P), again = ownsLimited(P, it.id);
  const events = again ? [] : grantLimited(P, it.id, capIsDate(x.day) ? x.day : null).events; // 已經有的不叫 grantLimited：它會換成靈感
  limitedBox(P).stock[it.opt] = 1;
  if (it.deed === "talk" || it.deed === "early") c[it.deed] = [];
  if (it.deed === "fail") c.lost = null;
  if (it.deed === "late" || it.deed === "hold") delete c.hold[it.stock];
  delete c.base[it.id];
  if (it.deed === "art") c.base[it.id] = capArt(P);
  if (it.deed === "meal" && Number.isFinite(x.ate)) c.base[it.id] = x.ate;
  if (it.deed === "stock") c.base[it.id] = capShares(x, it);
  return { id: it.id, again, events };
}
export function capCheck(P, ctx) {
  if (!P || isFree(P)) return [];
  const x = ctx || {}, c = capBox(P);
  capItems().forEach(it => {
    if (it.deed === "meal" && ownsLimited(P, it.id) && Number.isFinite(x.ate) && !Number.isFinite(c.base[it.id])) c.base[it.id] = x.ate; // 給的那時候不知道吃過幾份：從現在開始算
    if (!it.stock || !capIsDate(x.day) || !capIsBox(x.stocks)) return;
    const n = capShares(x, it);
    if (it.deed === "stock") { if (c.base[it.id] > n) c.base[it.id] = n; } // 賣掉過：比剩下的多就算又買了
    else if (n > 0) { if (!c.hold[it.stock]) c.hold[it.stock] = x.day; }
    else if (it.deed === "hold") delete c.hold[it.stock]; // 中間看到沒有持有：重算
  });
  return capItems().filter(it => !(ownsLimited(P, it.id) && capLeft(P, it.id) > 0) && capState(P, it, x).done).map(it => capGive(P, it, x));
}
