// ================================================================
//  九頂鴨舌帽怎麼拿（決定 0223、0226）：買賣股票，或在地下收藏庫拿到的，一次一頂，做一隻戴它的佩佩磨掉耐久度（決定 0231，看 NUM.hats）。規則全在這裡（純函式，只改傳進來的 P）。
//  數字在 config.js 的 NUM.caps 和 LIMITED_ITEMS（cap-*，deed 是哪一件事；股票的那三頂另有 stock、days）。
//  畫面（什麼時候叫、跳卡片）在 web/src/panels/ui_caps.js；館友證的九頂那一區在 ui_pass.js。測試 test/game/caps.test.cjs。
//
//  九件事（deed）
//    地下：talk 用說話過了幾種不同的牠｜rest 在燈下休息幾次（chest.js 的 restSit）｜sea 從海底撈到籌碼幾次（crate_ui.js，有沒有撈到伺服器說了算）
//          odd 打開怪的箱子｜bad 打開壞的箱子（pay.js；有沒有過都算，打開就算。怪箱子那塊帽布另外算，要走完才給，parcel.js）
//    股票：stock 買更多這支股票｜late 買了等它送到｜hold 抱著過幾個晚上
//    兩邊都行：loss 賣股票賠了錢（平倉、強平也算），或地下有一場沒過（pay.js）
//
//  有限的（翊文 12-23、12-24：用完就得再拿到才能繼續做）：
//    - 第一次做到 → 這頂帽子打開、給一份材料（P.limited.stock[帽子名]，跟星光絨同一格）。
//    - 用掉的地方是 core/logic_base.js 的 finishMake（做成失敗作不用掉）；沒有材料時 core/logic.js 的 canMake 會擋。融合不會遺傳這九頂（core/systems.js 的 fusionChild）。
//    - 還有能用的就不再給（hatcraft.js 的 hatAlive）。上次給完之後又做到一次，就再給一份：還有能用的話先等著，沒有了下次看的時候就給。
//      帽子要素材（決定 0231，NUM.hats.open）還沒打開：能用的＝手上的。打開以後：手上和佩佩頭上都算，全部 0%（或剩最後壹次）才再給：有 0% 的補回 100%，沒有就多壹頂；不能用素材造、不能修。
//    - 一天拿幾份沒有上限（翊文 12-24）：買一次、賠一次、走一場都各算一次。
//    - 買更多、抱著過夜看的是現在：手上那份用掉以前就把股票賣光，下一份要重新持有才算。等它送到的那頂，看到過持有就開始等，賣掉也照樣到。股票分割讓股數變多會當成又買了（很少發生，最多多一份）。
//    - 以前的限定帽子不是材料，不受影響。
//
//  存檔 P.caps：都是「上次給完之後」的，給一份就從頭算。是博物館的（不在 VISITOR_KEYS 裡，換參觀者不會跟著換）
//    talk: [用說話過的守門 id]   rest、sea、loss、odd、bad: 幾次   sold: 算過的最後一筆賠錢賣出是什麼時候（毫秒）
//    hold: { 股票 id: 第一次看到持有的日期 }   base: { 帽子 id: 上次給的時候有幾股 }
//    12-24 以前還有 early（早上簽到）、lost（搞砸那天）和看畫、餐車的 base：lost 算成 loss 1 次，其他不再用，讀檔時丟掉。已經拿到的帽子和材料都還在（那是 P.limited）
//  ctx ＝ { day: "YYYY-MM-DD", stocks: 現在持有的股票 { id: 股數 }, loss: 最近一次賣股票賠錢是什麼時候（毫秒，沒有是 0） }，還不知道的是 null
//    null ＝ 這次不判斷那一件，也不清掉記過的。
//  自由模式一律不給、不記，材料用不完。
//
//  capItems()                九頂的清單（LIMITED_ITEMS 裡 from "deed" 的）
//  newCaps()／fixCaps(c)     空的、讀檔整理（壞掉的格式丟掉）
//  capNote(P, kind)          記一筆：rest、sea、loss、odd、bad。地下那邊叫
//  capTalk(P, id)            記一筆：用說話過了這種牠
//  capStocks(bankHall)       銀行回應 → 現在持有的股票 { id: 股數 }（整股、零碎股、外資帳戶裡的美股都算；放空、槓桿、基金不算）。沒有股票資料回 null
//  capLoss(bankHall)         銀行回應 → 最近一次賣股票（平倉、強平）賠錢是什麼時候（毫秒）；沒有回 0，沒有成交紀錄的資料回 null。手續費和稅也算進賺賠；帶單子帳戶賣的沒有記賺賠，不算
//                            紀錄沒有時間的（不知道哪一刻平掉）用 day 那天的開頭；平倉紀錄的 day 是開倉那天，所以先看 t
//  capHow(id, again)         怎麼拿的一句話；again：再拿一份要做什麼（不加句號，接在別的字後面）
//  capLeft(P, id)            手上有幾頂（自由模式 Infinity）
//  capOut(P, opt)            這頂帽子現在不能拿來做的原因；可以做、不是九頂的回空字串
//  capProgress(P, id, ctx)   { have, left, alive（還能用幾頂）, n, need, ready, how, note }。有了以後 n、need、how 是下一份的；ready ＝手上還有，下一份也做到了。n 是 null ＝ 還不知道，或不告訴玩家（閃電車行那頂不寫幾天）；note 是閃電車行那頂等的時候那一句
//  capCheck(P, ctx)          記下看到的持股，做到的都給。回傳 [{ id, again（不是第一次）, events }]
// ================================================================
import { LIMITED_ITEMS, NUM } from "../core/config.js";
import { daysBetween, isFree } from "../core/logic_base.js";
import { hatAdd, hatAlive, hatCount, hatFor, hatHave, hatList, hatRefill } from "./hatcraft.js";
import { grantLimited, ownsLimited } from "./signin.js";
import { OUT_STOCKS } from "../stock/text.js";

const capIsDate = s => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const capIsBox = v => !!v && typeof v === "object" && !Array.isArray(v);
const capKeys = o => (capIsBox(o) ? Object.keys(o).filter(k => o[k]) : []);
const capUniq = (a, ok) => (Array.isArray(a) ? a.filter((d, i) => ok(d) && a.indexOf(d) === i) : []);

export const capItems = () => LIMITED_ITEMS.filter(x => x.from === "deed");
const capItem = id => capItems().find(x => x.id === id) || null;

const CAP_COUNTS = { rest: 0, sea: 0, loss: 1, odd: 1, bad: 1 }; // 要幾次：0 ＝看 NUM.caps
const capNeed = k => CAP_COUNTS[k] || NUM.caps[k];
const capInt = (n, max) => (Number.isFinite(n) ? Math.max(0, Math.min(max, Math.floor(n))) : 0);
export function newCaps() { return { talk: [], rest: 0, sea: 0, loss: 0, odd: 0, bad: 0, sold: 0, hold: {}, base: {} }; }
export function fixCaps(c) {
  const out = newCaps();
  if (!capIsBox(c)) return out;
  out.talk = capUniq(c.talk, s => typeof s === "string" && !!s);
  Object.keys(CAP_COUNTS).forEach(k => { out[k] = capInt(c[k], capNeed(k)); });
  if (Number.isFinite(c.sold) && c.sold > 0) out.sold = c.sold;
  if (capIsDate(c.lost)) out.loss = 1; // 12-24 以前記在 lost
  if (capIsBox(c.hold)) Object.entries(c.hold).forEach(([k, d]) => { if (capIsDate(d)) out.hold[k] = d; });
  if (capIsBox(c.base)) Object.entries(c.base).forEach(([k, n]) => { if ((capItem(k) || {}).deed === "stock" && Number.isFinite(n) && n >= 0) out.base[k] = n; });
  return out;
}
function capBox(P) {
  const c = P.caps;
  if (!capIsBox(c) || "lost" in c || !Array.isArray(c.talk) || !Number.isFinite(c.odd) || !capIsBox(c.hold) || !capIsBox(c.base)) P.caps = fixCaps(c);
  return P.caps;
}

export function capNote(P, kind) {
  if (!P || isFree(P)) return;
  const c = capBox(P);
  if (kind in CAP_COUNTS) c[kind] = capInt((c[kind] || 0) + 1, capNeed(kind)); // 滿了：手上那份用掉就給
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
  return list.filter(r => r && (r.kind === "sell" || r.kind === "close") && r.profit < 0).reduce((m, r) => Math.max(m, r.t > 0 ? r.t : capIsDate(r.day) ? Date.parse(r.day + "T00:00:00Z") : 0), 0);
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
    case "odd": return "在地下打開壹個怪怪的寶箱：不扣理智，你還會忽然看懂牠。";
    case "bad": return "沒有人知道。聽說是從地下的寶箱裡跟上來的。";
    case "stock": return `買進${name}（買壹點點就算）。`;
    case "late": return `買進${name}（買壹點點就算），等它送到。`;
    case "hold": return `買進${name}，抱著過 ${it.days} 個晚上。`;
    default: return "";
  }
}

export function capLeft(P, id) { const it = capItem(id); return !it || !P ? 0 : isFree(P) ? Infinity : hatCount(P, it.opt).hand; }
export function capOut(P, opt) {
  const it = capItems().find(x => x.opt === opt);
  if (!it || !P || isFree(P) || hatFor(P, opt)) return "";
  const all = NUM.hats.open ? hatList(P, opt) : [], hand = all.filter(x => x.on === null), once = hand.find(x => x.again), how = capHow(it.id, true);
  if (once) return `手上的「${opt}」只夠做最後壹隻，要帽布 ${once.again.cloth}，還差 ${once.again.cloth - hatHave(P).cloth}`;
  if (hatAlive(P, opt) > 0) return hand.some(x => x.d > 0 && !x.last) ? `手上的「${opt}」剩不到 ${NUM.hats.make}%，不夠再做壹隻` : `「${opt}」戴在佩佩頭上，先拿下來才能做`;
  if (hand.length) return `手上的「${opt}」${hand.some(x => x.last) ? "剩最後壹次，不能拿來做" : "壞了"}。要再拿壹頂：${how}`;
  if (NUM.hats.open) return `${all.length ? `戴在頭上的「${opt}」${all.some(x => x.last) ? "剩最後壹次" : "壞了"}` : `手上沒有「${opt}」了`}。要再拿壹頂：${how}`;
  return `「${opt}」的材料用完了：${how}`;
}

// 做到哪了：{ n, need, done }。n 是 null ＝ 這次不知道。拿過一次以後，算的是上次給完之後的
function capState(P, it, ctx) {
  const C = NUM.caps, c = capIsBox(P.caps) ? fixCaps(P.caps) : newCaps(), x = ctx || {}, again = ownsLimited(P, it.id), base = c.base[it.id] || 0;
  const count = (n, need) => ({ n: n === null ? null : Math.max(0, Math.min(n, need)), need, done: n !== null && n >= need });
  const since = () => (c.hold[it.stock] && capIsDate(x.day) ? Math.max(0, daysBetween(c.hold[it.stock], x.day)) : null);
  switch (it.deed) {
    case "talk": return again ? count(c.talk.length, C.talkAgain) : count(Object.values((P.cellar && P.cellar.how) || {}).filter(h => h && h.talk).length, C.talk);
    case "rest": case "sea": case "loss": case "odd": case "bad": return count(c[it.deed], capNeed(it.deed));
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
  const have = ownsLimited(P, id), left = capLeft(P, id), alive = hatAlive(P, it.opt), s = capState(P, it, ctx), idle = have && alive > 0;
  const waiting = !idle && it.deed === "late" && !!(P.caps && P.caps.hold && P.caps.hold[it.stock]);
  return { have, left, alive, n: it.deed === "late" ? null : s.n, need: s.need, ready: idle && s.done, how: capHow(id, have), note: waiting ? "運送中：明天壹定到。" : "" };
}

// 給一份，那件事從頭算
function capGive(P, it, x) {
  const c = capBox(P), again = ownsLimited(P, it.id);
  const events = again ? [] : grantLimited(P, it.id, capIsDate(x.day) ? x.day : null).events; // 已經有的不叫 grantLimited：它會換成靈感
  const hat = again ? hatRefill(P, it.opt) : hatAdd(P, it.opt); // 手上可能已經有別人送的：加上去，不要蓋掉
  if (it.deed === "talk") c.talk = [];
  if (it.deed in CAP_COUNTS) c[it.deed] = 0;
  if (it.deed === "late" || it.deed === "hold") delete c.hold[it.stock];
  delete c.base[it.id];
  if (it.deed === "stock") c.base[it.id] = capShares(x, it);
  return Object.assign({ id: it.id, again, events }, hat && hat.on ? { on: hat.on } : null); // on：補滿的是戴在頭上那頂（哪個長相），手上沒有多
}
export function capCheck(P, ctx) {
  if (!P || isFree(P)) return [];
  const x = ctx || {}, c = capBox(P);
  if (x.loss > (c.sold || 0)) { c.sold = x.loss; capNote(P, "loss"); } // 同一筆只算一次
  capItems().forEach(it => {
    if (!it.stock || !capIsDate(x.day) || !capIsBox(x.stocks)) return;
    const n = capShares(x, it);
    if (it.deed === "stock") { if (c.base[it.id] > n) c.base[it.id] = n; } // 賣掉過：比剩下的多就算又買了
    else if (n > 0) { if (!c.hold[it.stock]) c.hold[it.stock] = x.day; }
    else if (it.deed === "hold") delete c.hold[it.stock]; // 中間看到沒有持有：重算
  });
  return capItems().filter(it => !(ownsLimited(P, it.id) && hatAlive(P, it.opt) > 0) && capState(P, it, x).done).map(it => capGive(P, it, x));
}
