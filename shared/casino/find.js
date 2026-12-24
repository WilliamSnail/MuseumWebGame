// ================================================================
//  走地下探險時撿到籌碼（決定 0047）
//  翊文 11-09：「讓地下探險劇情也有機會可以拿到一點點籌碼」
//  客戶端只能說「我走完這個房間了」（房間的 id）；有沒有、給多少，全部在這裡由伺服器的亂數決定。
//  防刷：每個帳號每個遊戲日（台灣 05:00 換日）最多撿 perDay 次；同一個房間同一天只擲一次（沒撿到也算）；房間 id 要是 CELLAR 裡真的有的。
//  記帳跟大禮包一樣：錢包的籌碼加、莊家（大家共用的那份）減，兩邊守恆；錢包的統計 st.finds（撿到幾次）、st.findChips（共幾枚）、st.chipsMax 一起更新。
//  沒進過賭場的玩家：錢包不存在時 Functions 的 casWalletFix 會建一份新的（跟狀態列 peek 看到的開場數字一樣），所以第一次進賭場不會再多給一次，也不會少。
//  錢包的欄位 cellarFind：{ day, n 今天撿到幾次, rooms 今天擲過的房間 }；舊錢包沒有，這裡補。
//  12-14 以前叫 cf，跟 12-11 的收支紀錄（cashflow.js 的 w.cf）撞名：撿到就整個交易失敗，沒撿到就把收支紀錄洗掉。cf 現在只給收支紀錄用。
//  純函式：亂數用 RNG（測試可以換，也可以從參數 rnd 傳）；「今天」從參數來。籌碼不是錢，這裡沒有任何換成現實東西的路。
// ================================================================
import { NUM } from "../core/config.js";
import { casHouseMove, casPoolPay } from "./book.js";
import { casInUsed } from "../stock/in.js";
import { casFxPolicy } from "./gdp.js";
import { CAS_FIND_TEXT } from "./text.js";
import { CELLAR } from "../cellar/text.js";
import { RNG } from "../core/logic_base.js";

const cfBox = v => !!v && typeof v === "object" && !Array.isArray(v);
const cfNum = (v, d = 0) => (Number.isFinite(+v) ? +v : d);
export const casFindRoomOk = id => typeof id === "string" && id.length <= 40 && CELLAR.some(f => f.rooms.some(r => r.id === id));
// 補欄位、換日歸零（壞資料也不丟錯）
export function casFindFix(w, day) {
  if (!cfBox(w.cellarFind)) w.cellarFind = { day, n: 0, rooms: [] };
  const cf = w.cellarFind;
  if (cf.day !== day) { cf.day = day; cf.n = 0; cf.rooms = []; }
  cf.n = Math.max(0, Math.floor(cfNum(cf.n)));
  cf.rooms = Array.isArray(cf.rooms) ? cf.rooms.filter(x => typeof x === "string").slice(0, 100) : [];
  return cf;
}
// 今天還可以撿幾次
export function casFindLeft(w, day) {
  const C = NUM.casino.cellarFind;
  return Math.max(0, C.perDay - casFindFix(w, day).n);
}
// 走完一個房間：擲一次。
// 回傳 { ok: false, reason, dup?, capped? }（什麼都沒改）、{ ok: true, found: 0 }（擲了沒撿到，記下這個房間）、{ ok: true, found: 籌碼數, t: 第幾句 }
// boost：進行中的 cellarChips 限時活動（伺服器用自己的時間找，沒有就 null）：撿到的那次另外多 NUM.events.cellarChips 的 min～max，回傳裡的 bonus
export function casCellarFind(w, house, roomId, day, rnd = RNG, boost = null) {
  const C = NUM.casino.cellarFind;
  if (!C || typeof rnd !== "function") return { ok: false, reason: "沒有這個設定" };
  if (!casFindRoomOk(roomId)) return { ok: false, reason: "不認得這個房間" };
  const cf = casFindFix(w, day);
  if (cf.rooms.includes(roomId)) return { ok: false, dup: true, reason: "這個房間今天走過了" };
  if (cf.n >= C.perDay) return { ok: false, capped: true, reason: "今天撿夠了" };
  cf.rooms.push(roomId);
  casInUsed(w, house, "cellar", day); // 館內股票：今天有這個人走過地下
  const B = boost && boost.kind === "cellarChips" ? NUM.events.cellarChips : null;
  if (!(rnd() < (B && Number.isFinite(B.chance) ? B.chance : C.chance))) return { ok: true, found: 0 }; // 限時活動中機率另外算（翊文 11-12）
  const steps = Math.floor((C.max - C.min) / C.step) + 1;
  let found = Math.min(C.max, C.min + C.step * Math.min(steps - 1, Math.floor(rnd() * steps)));
  const t = Math.min(CAS_FIND_TEXT.lines.length - 1, Math.floor(rnd() * CAS_FIND_TEXT.lines.length));
  const bonus = B ? B.min + B.step * Math.floor(rnd() * (Math.floor((B.max - B.min) / B.step) + 1)) : 0;
  found += bonus;
  if (house) found = Math.floor(found * casFxPolicy(house, day, "find")); // 政策（整修地下）多一成
  cf.n++;
  w.chips += found;
  if (house) casHouseMove(house, "find", -found); // 莊家出，跟大禮包一樣
  if (!cfBox(w.st)) w.st = {};
  w.st.finds = Math.floor(cfNum(w.st.finds)) + 1;
  w.st.findChips = Math.floor(cfNum(w.st.findChips)) + found;
  w.st.chipsMax = Math.max(cfNum(w.st.chipsMax), w.chips);
  return { ok: true, found, t, bonus };
}
// 限時活動「壹起下去」的籌碼（決定 0235）：壹場活動壹個人壹次，莊家出。有沒有走完、是不是活動裡出發，叫的人先查好（functions/coop/gift.js），這裡只管給過了沒
//   ev：那場活動（events.js 整理過的，看 date）。錢包記 w.coopGift ＝ 最後拿過的是哪壹天的活動；活動壹天最多壹場，補領比較舊的不給
export function casCoopGift(w, house, ev) {
  const n = Math.floor(cfNum((NUM.events.coopBoost || {}).chips)); if (!(n > 0) || !ev || ev.kind !== "coopBoost" || !ev.date) return { ok: false, reason: "沒有這場活動" };
  if (typeof w.coopGift === "string" && w.coopGift >= ev.date) return { ok: false, dup: true, reason: "這場活動的籌碼拿過了" };
  w.coopGift = ev.date; w.chips += n; if (house) casHouseMove(house, "coopGift", -n);
  if (!cfBox(w.st)) w.st = {}; w.st.chipsMax = Math.max(cfNum(w.st.chipsMax), w.chips); return { ok: true, found: n };
}
// 海底打撈（新的地下收藏庫，翊文 12-22；規劃「玩法 5」）：過了壹場，從海底撈籌碼上來。錢從 house.sea 搬到錢包，總量不變。
// 畫面只說「我過了這壹場」；認不認得這壹場由叫的人先查（ok），有沒有、多少都在這裡。次數記在 w.cellarDive ＝ { day, n, ids }
// 回傳 { ok: false, reason }（什麼都沒改）、{ ok: true, found: 0 }、{ ok: true, found, t 第幾句, bonus }
export function casDiveFix(w, day) {
  if (!cfBox(w.cellarDive) || w.cellarDive.day !== day) w.cellarDive = { day, n: 0, ids: [] }; const d = w.cellarDive;
  d.n = Math.max(0, Math.floor(cfNum(d.n))); d.ids = Array.isArray(d.ids) ? d.ids.filter(x => typeof x === "string").slice(0, 40) : []; return d;
}
export function casCellarDive(w, house, scene, day, rnd = RNG, boost = null) {
  const C = NUM.casino.sea; if (!C || !house || typeof rnd !== "function") return { ok: false, reason: "沒有這個設定" };
  if (!cfBox(scene) || typeof scene.id !== "string" || !scene.id || scene.id.length > 80) return { ok: false, reason: "不認得這壹場" };
  const d = casDiveFix(w, day), sea = Math.floor(cfNum(house.sea)); if (d.ids.includes(scene.id)) return { ok: false, dup: true, reason: "這壹場今天撈過了" }; if (d.n >= C.perDay) return { ok: false, capped: true, reason: "今天撈夠了" };
  d.ids.push(scene.id); casInUsed(w, house, "cellar", day); // 館內股票：今天有這個人走過地下
  const B = boost && boost.kind === "cellarChips" ? NUM.events.cellarChips : null, chance = C.chance[Math.max(0, Math.min(C.chance.length, Math.floor(cfNum(scene.floor, 1))) - 1)] || 0;
  if (sea < C.low || !(rnd() < Math.max(chance, B && Number.isFinite(B.chance) ? B.chance : 0))) return { ok: true, found: 0 };
  const bonus = B ? B.min + B.step * Math.floor(rnd() * (Math.floor((B.max - B.min) / B.step) + 1)) : 0;
  const base = Math.max(C.min, Math.min(C.max, sea * C.pct / 100 * (0.5 + rnd()))), found = Math.min(sea, Math.floor((base + bonus) * casFxPolicy(house, day, "find") / C.step) * C.step), t = Math.min(CAS_FIND_TEXT.dive.length - 1, Math.floor(rnd() * CAS_FIND_TEXT.dive.length));
  if (found <= 0) return { ok: true, found: 0 };
  d.n++; casPoolPay(house, "sea", "dive", found); w.chips += found;
  if (!cfBox(w.st)) w.st = {}; w.st.finds = Math.floor(cfNum(w.st.finds)) + 1; w.st.findChips = Math.floor(cfNum(w.st.findChips)) + found; w.st.chipsMax = Math.max(cfNum(w.st.chipsMax), w.chips);
  return { ok: true, found, t, bonus: Math.min(bonus, found) };
}
