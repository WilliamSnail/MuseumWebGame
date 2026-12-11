// ================================================================
//  基金每分鐘的淨值紀錄（決定 0182 的做高前置，docs/規劃/經濟/帶單併帳基金規劃.md 15.2）
//  做高（單位槓桿）要有「基金的價」才能開倉、強平、停損：價 ＝ 每單位淨值（扣掉申贖的影響，casCopyLvPx）× 100（1.1372 → 113.72，兩位小數）。
//  紀錄放在帶單帳戶 w.cp.lead.nvs，只有基金裡有別人的單位（L.ext > 0）才記：
//    { d: 今天（遊戲日）, s: [每分鐘的淨值 × 10000，整數；0 ＝ 那分鐘沒人碰過、不知道], p: { d: 前一個遊戲日, s: [...] } | 沒有 }
//  第 i 格 ＝ 遊戲日 05:00 之後第 i 分鐘（跟外匯同一套編號，fxIdx）。只留今天和前一個遊戲日。
//  誰來記：帶單帳戶每次被碰到就記（playCore 在寫公開快照前叫 casFundNavMark）；有持有人的基金，copyRun 每分鐘都碰一次。
//  還沒接：開倉、平倉、強平、做高的限制（下一步）。這個檔只管「記」和「讀」，不動錢。
// ================================================================
import { casCopyLvPx } from "./copy.js";
import { fxIdx } from "../stock/fx.js";

const fnBox = x => !!x && typeof x === "object" && !Array.isArray(x);
const fnDay = s => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const fnLen = 1440;
const fnSer = a => (Array.isArray(a) ? a.slice(0, fnLen).map(v => (Number.isFinite(+v) && +v > 0 ? Math.round(+v) : 0)) : []);

// 補欄位：壞掉的丟掉，只留兩天。回傳整理好的 nvs（沒有就是 null）
export function casFundNavFix(L) {
  if (!fnBox(L) || !fnBox(L.nvs) || !fnDay(L.nvs.d)) { if (fnBox(L)) delete L.nvs; return null; }
  const N = L.nvs;
  N.s = fnSer(N.s);
  if (fnBox(N.p) && fnDay(N.p.d) && N.p.d < N.d) N.p = { d: N.p.d, s: fnSer(N.p.s) }; else delete N.p;
  return N;
}

// 記這一分鐘的淨值。回傳記在第幾格；沒記（不是基金、有人的單位為 0、日子或時間不對）回 -1
export function casFundNavMark(w, house, day, t) {
  const L = fnBox(w && w.cp) ? w.cp.lead : null;
  if (!L) return -1;
  if (!(L.units > 0) || !(L.ext > 0 || (L.lv && Object.keys(L.lv).length))) { delete L.nvs; return -1; } // 沒有別人的錢：不用記，也不留舊的
  if (!fnDay(day) || !Number.isFinite(+t)) return -1;
  let N = casFundNavFix(L);
  if (N && day < N.d) return -1; // 日子倒退：不動
  if (!N) N = L.nvs = { d: day, s: [] };
  else if (N.d !== day) { L.nvs = { d: day, s: [], p: { d: N.d, s: N.s } }; N = L.nvs; }
  const i = Math.min(fnLen - 1, Math.max(0, fxIdx(t))), v = Math.round(casCopyLvPx(L, house) * 10000);
  if (!(v > 0)) return -1;
  while (N.s.length < i) N.s.push(0);
  N.s[i] = v;
  return i;
}

// 淨值紀錄的值 → 基金的價（兩位小數）
export const casFundNavPx = v => Math.round(+v / 100 * 100) / 100;
const fnPick = (N, d) => (!N ? null : N.d === d ? N.s : N.p && N.p.d === d ? N.p.s : null);

// 那天最後一個價（沒有就 null）；now ＝ 最後一個價在第幾分鐘、價多少
export function casFundNavLast(L, day) {
  const N = casFundNavFix(L), s = fnPick(N, day);
  if (!s) return null;
  for (let i = s.length - 1; i >= 0; i--) if (s[i] > 0) return { idx: i, px: casFundNavPx(s[i]) };
  return null;
}
// day 那天第 from+1 格起的 [格子, 價]（只給有紀錄的，不給 0）；不知道給空陣列。from 跟 fxIdx 同一套編號，從 -1 起算整天
export function casFundNavPath(L, day, from) {
  const N = casFundNavFix(L), s = fnPick(N, day);
  if (!s) return [];
  const out = [];
  for (let i = Math.max(0, Math.floor(+from) + 1); i < s.length; i++) if (s[i] > 0) out.push([i, casFundNavPx(s[i])]);
  return out;
}
// 最後一次記到現在落後幾分鐘（今天沒記過回 null）：價太舊就不能開新單
export function casFundNavLag(L, day, t) {
  const last = casFundNavLast(L, day);
  return last && Number.isFinite(+t) ? Math.max(0, fxIdx(t) - last.idx) : null;
}
