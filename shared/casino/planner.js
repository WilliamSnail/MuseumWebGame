// ================================================================
//  理財專員「阿利」說話用的純函式（台詞在 planner_text.js；不碰畫面、不碰錢、不用亂數：同一天同一個種子就是同一句）
//  不排名：介紹的順序是「名字排好之後，照日期輪」，不看績效、不看人數（規劃 docs/規劃/NPC/理專規劃.md）。
// ================================================================
import { PLANNER_LINES } from "./planner_text.js";

// 早 5～11、午 11～17、晚 17～23、深夜 23～5（跟交代人的作息壹樣）。hour：台灣時間幾點（0～23）
export function plannerSlot(hour) {
  const h = ((Math.floor(+hour) % 24) + 24) % 24;
  return h >= 5 && h < 11 ? "morning" : h >= 11 && h < 17 ? "noon" : h >= 17 && h < 23 ? "evening" : "night";
}
// 字串變成固定的整數（挑句子用，不是亂數）
export function plannerHash(s) {
  let x = 2166136261;
  for (const ch of String(s)) { x ^= ch.codePointAt(0); x = Math.imul(x, 16777619) >>> 0; }
  return x >>> 0;
}
export function plannerPick(list, seed) {
  const a = Array.isArray(list) ? list : [];
  return a.length ? a[plannerHash(seed) % a.length] : "";
}
// 填空格：只認 {nick}、{fund}；沒給的用預設，不會留下大括號在畫面上
export function plannerFill(line, vars) {
  const v = vars || {};
  return String(line).replace(/\{(\w+)\}/g, (m, k) => (v[k] != null && String(v[k]) !== "" ? String(v[k]) : k === "nick" ? "館友" : k === "fund" ? "這壹檔" : ""));
}
// 說壹句：kind 是 PLANNER_LINES 的鍵（greet 要給 hour）
export function plannerSay(kind, seed, vars, hour) {
  const L = PLANNER_LINES[kind];
  const list = kind === "greet" ? (L && L[plannerSlot(hour)]) : L;
  return plannerFill(plannerPick(list, `${kind}|${seed}`), vars);
}
// 介紹的順序：名字用字元碼排（每個瀏覽器、伺服器結果壹樣），沒有人的名次、沒有績效
export function plannerOrder(funds) {
  return (Array.isArray(funds) ? funds : []).filter(f => f && f.nick).slice().sort((a, b) => (a.nick < b.nick ? -1 : a.nick > b.nick ? 1 : 0));
}
// 今天先介紹哪壹檔：按日期輪；step 是「再介紹壹檔」按了幾次，往名單的下壹位走
export function plannerToday(funds, day, step) {
  const o = plannerOrder(funds);
  return o.length ? o[(plannerHash(day) + Math.max(0, Math.floor(+step) || 0)) % o.length] : null;
}
