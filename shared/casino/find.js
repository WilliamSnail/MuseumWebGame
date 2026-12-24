// ================================================================
//  走地下收藏庫時從海底撈到籌碼（決定 0047 的「讓地下探險劇情也有機會可以拿到一點點籌碼」，12-22 起改成海底打撈）
//  以前是走完一個房間撿一次（casCellarFind，莊家出），12-24 收掉了。舊錢包的 cellarFind、st.finds、st.findChips 照樣留著，不刪、不改。
//  防刷：同壹場壹天只擲壹次、壹天最多 perDay 次；有沒有、給多少全部在這裡由伺服器的亂數決定。
//  純函式：亂數用 RNG（測試可以換，也可以從參數 rnd 傳）；「今天」從參數來。籌碼不是錢，這裡沒有任何換成現實東西的路。
// ================================================================
import { NUM } from "../core/config.js";
import { casHouseMove, casPoolPay } from "./book.js";
import { casInUsed } from "../stock/in.js";
import { casFxPolicy } from "./gdp.js";
import { CAS_FIND_TEXT } from "./text.js";
import { RNG } from "../core/logic_base.js";

const cfBox = v => !!v && typeof v === "object" && !Array.isArray(v);
const cfNum = (v, d = 0) => (Number.isFinite(+v) ? +v : d);
// 限時活動「壹起下去」的籌碼（決定 0236）：壹場活動壹個人壹次，莊家出。有沒有走完、是不是活動裡出發，叫的人先查好（functions/coop/gift.js），這裡只管給過了沒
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
