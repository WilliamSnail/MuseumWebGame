// ================================================================
//  寶箱箱底的布包（翊文 12-24「照這張表做」；規劃 docs/規劃/玩法/寶箱開到更好的東西.md）。純函式：只改傳進來的 P
//    parcelSee(P, o)     打開寶箱的那壹刻叫。記開箱日、看有沒有布包。o：{ day 出發那天, floor, who 自己是誰（骰子用）, ev 這場算哪壹場活動 }。回 { found 這次找到, held 手上有沒有布包 }
//                        同壹天叫幾次都壹樣（結算的時候會再叫壹次，斷線的人才不會漏）
//    parcelSay(P, o)     同上，加上要接在寶箱那句後面的字（字在 board_text.js 的 parcel）。o 多：{ kind 哪種箱子, roam 走完再逛, again 這個箱子看過了 }。回 { say, found, held }；亮不亮金光、叮不叮看 found，不要比字
//    parcelTake(P, o)    牠安靜了：把手上的布包拆開，東西直接放進存檔。o：{ day 今天, who }。回 { id, kind, tone, event } 或 null
//    parcelMats(P, o)    牠安靜了：怪箱子的帽布、活動多給的帽布。o：{ day, chest, ev, today 那場活動是不是今天的 }。回 [{ id, n, why: "odd"｜"event" }]
//    parcelGlow(P, day)  今天打開壹定有布包：箱子縫裡透光
//    parcelNext(P, day, who)  再拆壹個會是哪壹樣；都有了回 "mats"
//  規則：
//    壹天骰壹個數（日期＋自己），越下面的樓層門檻越高：同壹天 B1 沒有、下到 B3 有，是對的。換隊長、關掉重進都不會多骰
//    壹起下去走到壹半斷線，過了早上五點才回來補算：照出發那天骰（o.day 就是那天）。今天已經開過箱子的話，開箱日、這週第壹次都不往回改，不然今天又變成沒開過
//    打開就算數：開箱日、找到布包。牠安靜了才給：拆布包、帽布。沒過就先收著，手上有壹個的時候不會再找到第二個
//    壹天最多找到壹個、拆壹個。拆的時候才決定是哪壹樣，沒有的才給
//  存檔 P.cellar.box（只加不刪）：{ dry 上次找到以後開過箱子的天數, day 最後壹個開箱日, wk 這週第壹次開箱是哪天, got 最後壹次找到是哪天, parcel { day, ev } 手上沒拆的, open 最後壹次拆是哪天, odd 最後壹次拿怪箱子帽布是哪天, ev 帽布給過的活動 }
//    地下的道具另外記在 P.cellar.finds { id: 日期 }（items.js 讀它）；展台和畫框照舊在 P.limited（signin.js），不重複記
// ================================================================
import { LIMITED_ITEMS, NUM } from "../core/config.js";
import { hashStr, isFree, mulberry32, weekIndex } from "../core/logic_base.js";
import { HAT_MATS } from "../social/hatcraft.js";
import { grantLimited, ownsLimited } from "../social/signin.js";
import { storyState } from "../story/state.js";
import { CELLAR_ITEMS } from "./items.js";
import { BD_TEXT } from "./board_text.js";
import { treatMat } from "./treat.js";

const pcBox = v => !!v && typeof v === "object" && !Array.isArray(v), pcNum = v => Math.max(0, Math.floor(+v) || 0);
const pcOf = P => { const c = P && P.cellar; return pcBox(c) && pcBox(c.box) ? c.box : {}; };
const pcRoll = s => mulberry32(hashStr(s))();
const pcDeco = id => LIMITED_ITEMS.find(x => x.id === id && x.kind === "deco");
export const parcelHeld = P => { const p = pcOf(P).parcel; return pcBox(p) ? p : null; };
export const parcelHas = (P, id) => (pcDeco(id) ? ownsLimited(P, id) : !!(P && P.cellar && pcBox(P.cellar.finds) && P.cellar.finds[id]));
// 這壹樣能不能放進布包：遊戲裡有、日期也到了
const pcOpen = (id, day) => !!(pcDeco(id) || CELLAR_ITEMS[id]) && day >= (NUM.cellarParcel.from[id] || "");
// 照順序：前面那壹組還有沒拿過的，就先給那壹組；同壹組裡隨便壹樣
export function parcelNext(P, day, who) {
  const l = NUM.cellarParcel.order.map(g => g.filter(id => pcOpen(id, day) && !parcelHas(P, id))).find(g => g.length);
  return l ? l[Math.floor(pcRoll(`parcelget:${day}:${who}`) * l.length)] : "mats";
}
const pcPast = (b, day) => !!b.day && day < b.day; // 那天以後已經開過別的箱子了（補算昨天的）
const pcFirstWeek = (b, day) => !b.wk || (weekIndex(b.wk) !== weekIndex(day) ? !pcPast(b, day) /* 上禮拜的：不知道那週開過沒有，不多給 */ : day <= b.wk); // 這週第壹次開箱的那壹整天
const pcDry = (b, day) => pcNum(b.dry) + (b.day === day || pcPast(b, day) ? 0 : 1); // 算上那天是第幾個開箱日
const pcLimit = b => (b.got ? NUM.cellarParcel.again : NUM.cellarParcel.first);
// 那天、那層找得到的機率（0～1）。保底滿了是 1
export function parcelOdds(P, day, floor, ev) {
  const C = NUM.cellarParcel, b = pcOf(P); if (pcDry(b, day) >= pcLimit(b)) return 1;
  const base = C.odds[Math.min(C.odds.length, Math.max(1, floor | 0)) - 1] / 100; return Math.min(1, base * Math.max(pcFirstWeek(b, day) ? C.week : 1, ev ? C.event : 1));
}
const pcCan = (P, day) => !!P && !isFree(P) && !parcelHeld(P) && !(pcOf(P).got >= day); // 日期是 2026-12-25 這種字，可以直接比先後
export const parcelGlow = (P, day) => { const b = pcOf(P); return pcCan(P, day) && pcDry(b, day) >= pcLimit(b); };
export function parcelSee(P, o) {
  if (!P || !pcBox(P.cellar) || isFree(P) || !o || !o.day) return { found: false, held: false };
  const hit = pcCan(P, o.day) && pcRoll(`parcel:${o.day}:${o.who || ""}`) < parcelOdds(P, o.day, o.floor, o.ev), b = pcBox(P.cellar.box) ? P.cellar.box : (P.cellar.box = {}), past = pcPast(b, o.day);
  if (!past && b.day !== o.day) { if (!b.wk || weekIndex(b.wk) !== weekIndex(o.day)) b.wk = o.day; b.day = o.day; b.dry = pcNum(b.dry) + 1; }
  if (hit) { b.dry = past ? 1 /* 找到以後，今天又開過壹天 */ : 0; b.got = o.day; b.parcel = Object.assign({ day: o.day }, o.ev ? { ev: o.ev } : null); }
  return { found: hit, held: !!parcelHeld(P) };
}
export function parcelSay(P, o) {
  const T = BD_TEXT.parcel, x = parcelSee(P, o), odd = o.kind === "odd" && !o.again && !parcelOdd(P, o.day) && !isFree(P), roam = !!o.roam;
  return Object.assign(x, { say: x.found ? (odd ? T.oddSee : T.roam) + (roam ? "" : T.tight) : odd ? T.odd + (roam ? "" : T.oddTight) : "" });
}
const pcMat = (P, id, n) => { const bag = storyState(P).bag; bag[id] = pcNum(bag[id]) + n; return { id, n }; };
// 手上那個還沒拆的，結果卡怎麼說（board_text.js 的 parcel）："" 沒有｜keep 這場沒過｜next 今天拆過了｜walk 今天的場景不拆，要到直接探索那場
export const parcelWait = (P, o) => (!parcelHeld(P) ? "" : !o.win ? "keep" : pcOf(P).open === o.day ? "next" : o.when === "today" ? "walk" : "next");
// 這場活動的帽布拿過了嗎（入口那句、沒過的時候那行）
export const parcelPaid = (P, ev) => !ev || pcOf(P).ev === ev.id;
// 那天怪箱子的帽布拿過了嗎（那天以後拿過的也算：補算昨天的，不會把今天的又打開）
export const parcelOdd = (P, day) => pcOf(P).odd >= day;
// 入口那句寫哪壹種："held" 手上有、過了就拆｜next 手上有、今天拆過了｜week 這週還沒開過箱｜found 今天找到過了｜first 這週第壹次就是今天（整天都是 3 倍）｜"" 平常。活動只有平常那種才真的多
export const parcelNote = (P, day) => { const b = pcOf(P); return parcelHeld(P) ? (b.open === day ? "next" : "held") : !b.wk || weekIndex(b.wk) !== weekIndex(day) ? "week" : b.got === day ? "found" : pcFirstWeek(b, day) ? "first" : ""; };
export function parcelTake(P, o) {
  const p = parcelHeld(P), b = pcOf(P); if (!p || isFree(P) || !o || !o.day || b.open === o.day) return null;
  const id = parcelNext(P, o.day, o.who || ""), it = pcDeco(id), out = { id, kind: it ? it.slot : id === "mats" ? "mats" : "tool", tone: it ? id.split("-").pop() : null, event: !!p.ev };
  b.open = o.day; delete b.parcel;
  if (it) grantLimited(P, id, o.day); else if (id === "mats") out.mats = [pcMat(P, treatMat(), NUM.cellarParcel.spare.cloth), pcMat(P, HAT_MATS.clasp, NUM.cellarParcel.spare.clasp)]; else (pcBox(P.cellar.finds) ? P.cellar.finds : (P.cellar.finds = {}))[id] = o.day;
  if (id !== "mats") out.nth = NUM.cellarParcel.order.flat().filter(k => parcelHas(P, k)).length; // 第幾樣（結果卡寫）
  return out;
}
export function parcelMats(P, o) {
  const C = NUM.cellarParcel, out = []; if (!P || !pcBox(P.cellar) || isFree(P) || !o || !o.chest) return out; const b = pcBox(P.cellar.box) ? P.cellar.box : (P.cellar.box = {});
  if (o.chest === "odd" && !parcelOdd(P, o.day)) { b.odd = o.day; out.push(Object.assign(pcMat(P, treatMat(), C.oddCloth), { why: "odd" })); }
  if (o.ev && o.today && b.ev !== o.ev) { b.ev = o.ev; out.push(Object.assign(pcMat(P, treatMat(), C.eventCloth), { why: "event" })); }
  return out;
}
