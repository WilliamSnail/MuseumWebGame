// ================================================================
//  九頂鴨舌帽怎麼拿（決定 0223、0226）：買賣股票，或在地下收藏庫拿到的，一次一份材料，做一隻戴它的佩佩用掉一份。規則全在這裡（純函式，只改傳進來的 P）。
//  數字在 config.js 的 NUM.caps 和 LIMITED_ITEMS（cap-*，deed 是哪一件事；股票的那三頂另有 stock、days）。
//  畫面（什麼時候叫、跳卡片）在 web/src/panels/ui_caps.js；館友證的九頂那一區在 ui_pass.js。測試 test/game/caps.test.cjs。
//
//  九件事（deed）
//    地下：talk 用說話過了幾種不同的牠｜rest 在燈下休息幾次（chest.js 的 restSit）｜sea 從海底撈到籌碼幾次（crate_ui.js，有沒有撈到伺服器說了算）
//          odd 打開怪的箱子｜bad 打開壞的箱子（pay.js；有沒有過都算，因為那兩種箱子本來就沒有東西可以帶走）
//    股票：stock 買更多這支股票｜late 買了等它送到｜hold 抱著過幾個晚上
//    兩邊都行：loss 賣股票賠了錢（平倉、強平也算），或地下有一場沒過（pay.js）
//
//  有限的（翊文 12-23、12-24：用完就得再拿到才能繼續做）：
//    - 第一次做到 → 這頂帽子打開、給一份材料（P.limited.stock[帽子名]，跟星光絨同一格）。
//    - 用掉的地方是 core/logic_base.js 的 finishMake（做成失敗作不用掉）；沒有材料時 core/logic.js 的 canMake 會擋。融合不會遺傳這九頂（core/systems.js 的 fusionChild）。
//    - 手上最多放一份。上次給完之後又做到一次，就再給一份：手上還有的話先等著，用掉了下次看的時候就給。
//    - 每頂一天最多給一份（gave）：不然綠眼顯卡一天可以買很多次、拿很多份。今天又做到的，隔天看的時候補。
//    - loss、odd、bad 一天算一次：同一場重進，箱子是同一個。
//    - 買更多、抱著過夜看的是現在：手上那份用掉以前就把股票賣光，下一份要重新持有才算。等它送到的那頂，看到過持有就開始等，賣掉也照樣到。股票分割讓股數變多會當成又買了（很少發生，最多多一份）。
//    - 以前的限定帽子不是材料，不受影響。
//
//  存檔 P.caps：都是「上次給完之後」的，給一份就從頭算。是博物館的（不在 VISITOR_KEYS 裡，換參觀者不會跟著換）
//    talk: [用說話過的守門 id]   rest、sea: 幾次   day: { loss、odd、bad: 最近一次是哪天 }   used: { 同上: 上次給的那份算的是哪天 }
//    gave: { 帽子 id: 上次給是哪天 }
//    hold: { 股票 id: 第一次看到持有的日期 }   base: { 帽子 id: 上次給的時候有幾股 }
//    12-24 以前還有 early（早上簽到）、lost（搞砸那天）和看畫、餐車的 base：lost 讀進 day.loss，其他不再用，讀檔時丟掉。已經拿到的帽子和材料都還在（那是 P.limited）
//  ctx ＝ { day: "YYYY-MM-DD", stocks: 現在持有的股票 { id: 股數 }, loss: 最近一次賣股票賠錢是哪天（沒有是 ""） }，還不知道的是 null
//    null ＝ 這次不判斷那一件，也不清掉記過的。
//  自由模式一律不給、不記，材料用不完。
//
//  capItems()                九頂的清單（LIMITED_ITEMS 裡 from "deed" 的）
//  newCaps()／fixCaps(c)     空的、讀檔整理（壞掉的格式丟掉）
//  capNote(P, kind, day)     記一筆：rest、sea（幾次）、loss、odd、bad（哪天）。地下那邊叫
//  capTalk(P, id)            記一筆：用說話過了這種牠
//  capStocks(bankHall)       銀行回應 → 現在持有的股票 { id: 股數 }（整股、零碎股、外資帳戶裡的美股都算；放空、槓桿、基金不算）。沒有股票資料回 null
//  capLoss(bankHall)         銀行回應 → 最近一次賣股票（平倉、強平）賠錢是哪天；沒有回 ""，沒有成交紀錄的資料回 null。手續費和稅也算進賺賠；帶單子帳戶賣的沒有記賺賠，不算
//                            平倉紀錄的 day 是開倉那天，所以平倉看 t（真正平掉的時間）
//  capHow(id, again)         怎麼拿的一句話；again：再拿一份要做什麼（不加句號，接在別的字後面）
//  capLeft(P, id)            手上有幾份材料（自由模式 Infinity）
//  capOut(P, opt)            這頂帽子現在不能拿來做的原因；可以做、不是九頂的回空字串
//  capProgress(P, id, ctx)   { have, left, n, need, ready, soon, how, note }。有了以後 n、need、how 是下一份的；ready ＝手上還有，下一份也做到了。soon ＝下一份做到了，今天給過，明天才給。n 是 null ＝ 還不知道，或不告訴玩家（閃電車行那頂不寫幾天）；note 是閃電車行那頂等的時候那一句
//  capCheck(P, ctx)          記下看到的持股，做到的都給。回傳 [{ id, again（不是第一次）, events }]
// ================================================================
import { LIMITED_ITEMS, NUM } from "../core/config.js";
import { daysBetween, isFree, todayStr } from "../core/logic_base.js";
import { grantLimited, limitedBox, ownsLimited, stockOf } from "./signin.js";
import { OUT_STOCKS } from "../stock/text.js";

const capIsDate = s => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const capIsBox = v => !!v && typeof v === "object" && !Array.isArray(v);
const capKeys = o => (capIsBox(o) ? Object.keys(o).filter(k => o[k]) : []);
const capUniq = (a, ok) => (Array.isArray(a) ? a.filter((d, i) => ok(d) && a.indexOf(d) === i) : []);

export const capItems = () => LIMITED_ITEMS.filter(x => x.from === "deed");
const capItem = id => capItems().find(x => x.id === id) || null;

const CAP_DAYS = ["loss", "odd", "bad"]; // 一天算一次的
const capInt = (n, max) => (Number.isFinite(n) ? Math.max(0, Math.min(max, Math.floor(n))) : 0);
export function newCaps() { return { talk: [], rest: 0, sea: 0, day: {}, used: {}, gave: {}, hold: {}, base: {} }; }
export function fixCaps(c) {
  const out = newCaps();
  if (!capIsBox(c)) return out;
  out.talk = capUniq(c.talk, s => typeof s === "string" && !!s);
  out.rest = capInt(c.rest, NUM.caps.rest); out.sea = capInt(c.sea, NUM.caps.sea);
  CAP_DAYS.forEach(k => { if (capIsBox(c.day) && capIsDate(c.day[k])) out.day[k] = c.day[k]; if (capIsBox(c.used) && capIsDate(c.used[k])) out.used[k] = c.used[k]; });
  if (capIsDate(c.lost) && !(out.day.loss >= c.lost)) out.day.loss = c.lost; // 12-24 以前記在 lost
  if (capIsBox(c.gave)) Object.entries(c.gave).forEach(([k, d]) => { if (capItem(k) && capIsDate(d)) out.gave[k] = d; });
  if (capIsBox(c.hold)) Object.entries(c.hold).forEach(([k, d]) => { if (capIsDate(d)) out.hold[k] = d; });
  if (capIsBox(c.base)) Object.entries(c.base).forEach(([k, n]) => { if ((capItem(k) || {}).deed === "stock" && Number.isFinite(n) && n >= 0) out.base[k] = n; });
  return out;
}
function capBox(P) {
  const c = P.caps;
  if (!capIsBox(c) || "lost" in c || !Array.isArray(c.talk) || !capIsBox(c.day) || !capIsBox(c.used) || !capIsBox(c.gave) || !capIsBox(c.hold) || !capIsBox(c.base)) P.caps = fixCaps(c);
  return P.caps;
}

export function capNote(P, kind, day) {
  if (!P || isFree(P)) return;
  const c = capBox(P);
  if (CAP_DAYS.includes(kind)) { if (capIsDate(day) && !(c.day[kind] >= day)) c.day[kind] = day; }
  else if (kind === "rest" || kind === "sea") c[kind] = capInt((c[kind] || 0) + 1, NUM.caps[kind]); // 滿了：手上那份用掉就給
}
export function capTalk(P, id) {
  if (!P || isFree(P) || !id) return;
  const c = capBox(P); if (!c.talk.includes(id)) c.talk.push(id);
}

export function capStocks(bankHall) {
  const list = bankHall && bankHall.stocks && bankHall.stocks.list;
  if (!Array.isArray(list)) return null;
  const out = {};
  list.forEach(s => { const n = s ? Math.max(0, +s.mine || 0) + Math.max(0, +s.frac || 0) : 0; if (n > 0) out[s.id] = n; });
  return out;
}
const capShares = (x, it) => Math.max(0, +x.stocks[it.stock] || 0);
export function capLoss(bankHall) {
  const list = bankHall && bankHall.stocks && bankHall.stocks.trades;
  if (!Array.isArray(list)) return null;
  return list.filter(r => r && (r.kind === "sell" || r.kind === "close") && r.profit < 0).map(r => (r.kind === "close" && r.t > 0 ? todayStr(r.t) : r.day)).filter(capIsDate).sort().pop() || "";
}

const capStockName = id => (OUT_STOCKS.find(s => s.id === id) || {}).name || id;
export function capHow(id, again) {
  const it = capItem(id), C = NUM.caps;
  if (!it) return "";
  const name = it.stock ? capStockName(it.stock) : "";
  if (again) switch (it.deed) {
    case "talk": return `再靠說話過關，講過 ${C.talkAgain} 種不同的牠`;
    case "rest": return `掉了理智或有人受傷時，再到地下的燈下休息 ${C.rest} 次`;
    case "sea": return `再從海底撈到籌碼 ${C.sea} 次`;
    case "loss": return "再賣股票賠壹次，或地下再有壹場沒過";
    case "odd": return "再打開壹個怪怪的寶箱";
    case "bad": return "再打開壹個會扣理智的寶箱";
    case "stock": return `再多買壹點${name}`;
    case "late": return `抱著${name}，等它再送到`;
    case "hold": return `抱著${name}，再過 ${it.days} 個晚上`;
    default: return "";
  }
  switch (it.deed) {
    case "talk": return `在地下靠說話過關，講過 ${C.talk} 種不同的牠，牠們會送你壹頂。`;
    case "rest": return `地下過關以後，在燈下坐下來休息，累計 ${C.rest} 次。掉了理智或有人受傷才能坐。`;
    case "sea": return `地下過關以後，從海底撈到籌碼，累計 ${C.sea} 次。`;
    case "loss": return "賣股票賠了錢，或在地下有壹場沒過。";
    case "odd": return "在地下打開壹個怪怪的寶箱：裡面沒有東西可以拿，也不扣理智。";
    case "bad": return "沒有人知道。聽說是從地下的寶箱裡跟上來的。";
    case "stock": return `買進${name}（買壹點點就算）。`;
    case "late": return `買進${name}（買壹點點就算），等它送到。`;
    case "hold": return `買進${name}，抱著過 ${it.days} 個晚上。`;
    default: return "";
  }
}

export function capLeft(P, id) { const it = capItem(id); return it && P ? stockOf(P, it.opt) : 0; }
export function capOut(P, opt) {
  const it = capItems().find(x => x.opt === opt);
  if (!it || !P || stockOf(P, opt) > 0) return "";
  return `「${opt}」的材料用完了：${capHow(it.id, true)}`;
}

// 做到哪了：{ n, need, done }。n 是 null ＝ 這次不知道。拿過一次以後，算的是上次給完之後的
function capState(P, it, ctx) {
  const C = NUM.caps, c = capIsBox(P.caps) ? fixCaps(P.caps) : newCaps(), x = ctx || {}, again = ownsLimited(P, it.id), base = c.base[it.id] || 0;
  const count = (n, need) => ({ n: n === null ? null : Math.max(0, Math.min(n, need)), need, done: n !== null && n >= need });
  const since = () => (c.hold[it.stock] && capIsDate(x.day) ? Math.max(0, daysBetween(c.hold[it.stock], x.day)) : null);
  switch (it.deed) {
    case "talk": return again ? count(c.talk.length, C.talkAgain) : count(Object.values((P.cellar && P.cellar.how) || {}).filter(h => h && h.talk).length, C.talk);
    case "rest": case "sea": return count(c[it.deed], C[it.deed]);
    case "loss": case "odd": case "bad": return count(c.day[it.deed] > (c.used[it.deed] || "") ? 1 : 0, 1);
    case "stock": return count(capIsBox(x.stocks) ? (capShares(x, it) > (again ? base : 0) ? 1 : 0) : null, 1);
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
  const have = ownsLimited(P, id), left = capLeft(P, id), s = capState(P, it, ctx), idle = have && left > 0, today = have && capGaveToday(P, id, ctx || {});
  const waiting = !idle && it.deed === "late" && !!(P.caps && P.caps.hold && P.caps.hold[it.stock]);
  return { have, left, n: it.deed === "late" ? null : s.n, need: s.need, ready: idle && s.done, soon: today && s.done, how: capHow(id, have), note: waiting ? "運送中：明天壹定到。" : "" };
}

const capGaveToday = (P, id, x) => capIsDate(x.day) && capIsBox(P.caps) && capIsBox(P.caps.gave) && P.caps.gave[id] === x.day;
// 給一份，那件事從頭算
function capGive(P, it, x) {
  const c = capBox(P), again = ownsLimited(P, it.id);
  const events = again ? [] : grantLimited(P, it.id, capIsDate(x.day) ? x.day : null).events; // 已經有的不叫 grantLimited：它會換成靈感
  limitedBox(P).stock[it.opt] = 1;
  if (capIsDate(x.day)) c.gave[it.id] = x.day;
  if (it.deed === "talk") c.talk = [];
  if (it.deed === "rest" || it.deed === "sea") c[it.deed] = 0;
  if (CAP_DAYS.includes(it.deed)) c.used[it.deed] = c.day[it.deed];
  if (it.deed === "late" || it.deed === "hold") delete c.hold[it.stock];
  delete c.base[it.id];
  if (it.deed === "stock") c.base[it.id] = capShares(x, it);
  return { id: it.id, again, events };
}
export function capCheck(P, ctx) {
  if (!P || isFree(P)) return [];
  const x = ctx || {}, c = capBox(P);
  if (capIsDate(x.loss)) capNote(P, "loss", x.loss);
  capItems().forEach(it => {
    if (!it.stock || !capIsDate(x.day) || !capIsBox(x.stocks)) return;
    const n = capShares(x, it);
    if (it.deed === "stock") { if (c.base[it.id] > n) c.base[it.id] = n; } // 賣掉過：比剩下的多就算又買了
    else if (n > 0) { if (!c.hold[it.stock]) c.hold[it.stock] = x.day; }
    else if (it.deed === "hold") delete c.hold[it.stock]; // 中間看到沒有持有：重算
  });
  return capItems().filter(it => !(ownsLimited(P, it.id) && (capLeft(P, it.id) > 0 || capGaveToday(P, it.id, x))) && capState(P, it, x).done).map(it => capGive(P, it, x));
}
