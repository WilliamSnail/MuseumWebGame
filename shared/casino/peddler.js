// ================================================================
//  晚上到賭場兜售眼鏡的人（翊文 12-26；決定 0274）。純函式：只改傳進來的 w（錢包）和 house（莊家）。
//  開關 NUM.casino.peddler.on 和道具總開關都開著才有。哪一晚來由祕密種子決定，全館一樣；網頁算不出明天來不來。
//  「哪一晚」用遊戲的日子（05:00 換日），所以半夜兩點還算前一晚。
//  價錢一晚只定一次（house.ped），照當晚第一次有人看到時館裡的匯率；錢進莊家，來源記 peddler。
//  一人一晚最多一副。買到的次數加在 w.hdi 上，用法、冷卻跟其他眼鏡一樣（shared/casino/holdem_items.js）。
// ================================================================
import { NUM } from "../core/config.js";
import { mulberry32, secretSeed } from "../core/logic_base.js";
import { casHouseMove } from "./book.js";
import { hiFix, hiRoom } from "./holdem_items.js";
import { casFxaRates } from "../stock/fxa_wallet.js";

const pdC = () => NUM.casino.peddler;
const pdOn = () => !!(pdC().on && NUM.casino.holdem.items.on);
const pdHour = t => Math.floor(((t + 8 * 3600000) % 86400000) / 3600000); // 台北幾點

// 這一晚自己擲不擲得到
const pdRoll = (day, secret) => mulberry32(secretSeed(`${secret}:peddler:${day}`, day))() < pdC().p;
const pdBack = (day, n) => new Date(Date.parse(day + "T00:00:00Z") - n * 86400000).toISOString().slice(0, 10);
// 這一晚來不來：擲到就來；不然看離上次擲到的那一晚幾晚，每滿 pity 晚來一次。
// 只用祕密和日期算，不存東西，全館一樣，也沒有「還差幾晚」可以傳到網頁
function pdComes(day, secret) {
  if (pdRoll(day, secret)) return true;
  for (let n = 1; n <= 60; n++) if (pdRoll(pdBack(day, n), secret)) return n % pdC().pity === 0;
  return true;
}
// 今晚有沒有人來、現在是不是他在的時間
export function casPedHere(day, t, secret) {
  const C = pdC(), h = pdHour(t);
  return pdOn() && (h >= C.from || h < C.to) && pdComes(day, secret);
}
// 今晚的價錢（籌碼）。美金那樣算不出匯率時是 null
function pdPrice(house, day, k) {
  const g = pdC().goods[k];
  if (!g.usd) return g.chips;
  if (!house.ped || house.ped.day !== day) {
    const rate = casFxaRates(house).USD;
    if (!(rate > 0)) return null;
    house.ped = { day, rate };
  }
  return Math.ceil(Math.round(g.usd * house.ped.rate) / 100) * 100; // 進位到整百：牌子寫「幾.幾幾 萬」，實扣要跟牌子一樣
}
// 這一樣為什麼不能買（""＝可以）
function pdWhy(w, h, day, k, price) {
  if (h.ped === day) return "今天已經買過壹副了。";
  if (!h.gift) return "先去德州的賭神版坐下，領了開幕禮再來買。";
  if (h[k] + pdC().goods[k].n > hiRoom(h, k)) return `身上還有 ${h[k]} 次${k === "us" ? "（每天免費那次不算）" : ""}，放不下；用到剩 ${hiRoom(h, k) - pdC().goods[k].n} 次以下再來。`;
  if (price == null) return "今天的匯率還拿不到。";
  if (w.chips < price) return "籌碼不夠。";
  return "";
}
// 給畫面的：沒有人來回 null
export function casPedView(w, house, day, t, secret) {
  if (!casPedHere(day, t, secret)) return null;
  const h = hiFix(w);
  return { goods: Object.keys(pdC().goods).map(k => { const price = pdPrice(house, day, k); return { k, n: pdC().goods[k].n, price, why: pdWhy(w, h, day, k, price) }; }) };
}
// 買一副。重送（同一晚同一樣）回 again，不多扣
export function casPedBuy(w, house, k, day, t, secret) {
  // 重送已經買成的那一筆：他走了也照樣回「買過了」
  if (w.hdi && w.hdi.ped === day && w.hdi.pedK === k) return { ok: true, again: true, k };
  if (!casPedHere(day, t, secret)) return { ok: false, reason: "賣眼鏡的人不在。" };
  if (!Object.prototype.hasOwnProperty.call(pdC().goods, k)) return { ok: false, reason: "沒有這樣東西。" };
  const h = hiFix(w);
  const price = pdPrice(house, day, k), why = pdWhy(w, h, day, k, price);
  if (why) return { ok: false, reason: why };
  const n = pdC().goods[k].n;
  w.chips -= price;
  casHouseMove(house, "peddler", price);
  h[k] += n; h.ped = day; h.pedK = k;
  return { ok: true, k, n, price };
}
