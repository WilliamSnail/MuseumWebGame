// ================================================================
//  館友證的廳徽章（12-10 翊文：九枚風格貼紙做成「館友證的廳徽章」，條件「在那個廳做過壹件代表的事」，照草稿做）
//  壹次就有、不用每天回來、不發獎勵、不排行。九枚的順序照貼紙的 3×3 排（.claude 的交辦檔有對照）。
//  大部分從現有的紀錄算（舊玩家壹打開就有）；只有兩枚現有紀錄看不出來，要另外記日子在 P.roomBadges：
//    lobby 跟其他館友同時在館（在線名單只在瀏覽器）、board 點開讀過壹則公告（讀過的紀錄在 SAVE.notices，不在 P）。
//  賭場那枚看伺服器錢包的 w.st.hands（casPassView 已經送 st），畫面把它傳進來（o.casinoSt）。
//  純函式：不碰畫面、不碰 localStorage。文字在 systems_text.js 的 ROOM_BADGE_TEXT。
// ================================================================
import { ROOM_BADGE_TEXT } from "../core/systems_text.js";

export const ROOM_BADGES = ["lobby", "codex", "office", "hall", "board", "fusion", "cellar", "gallery", "casino"];
export const ROOM_BADGE_MARKED = ["lobby", "board"];
const rbBox = x => !!x && typeof x === "object" && !Array.isArray(x);
const rbDay = s => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const rbAny = x => rbBox(x) && Object.keys(x).length > 0;
const rbFirst = x => (rbBox(x) ? Object.values(x).filter(rbDay).sort()[0] || null : null); // 物件裡最早的日子

// 補欄位：只留認得的、日子格式對的
export function roomBadgesFix(P) {
  const R = rbBox(P.roomBadges) ? P.roomBadges : {}, out = {};
  for (const id of ROOM_BADGE_MARKED) if (rbDay(R[id])) out[id] = R[id];
  if (Object.keys(out).length) P.roomBadges = out; else delete P.roomBadges;
  return out;
}
// 記壹枚（只有要另外記的那兩枚）。回傳 true ＝ 這次新拿到
export function roomBadgeMark(P, id, day) {
  if (!P || !ROOM_BADGE_MARKED.includes(id) || !rbDay(day)) return false;
  const R = roomBadgesFix(P);
  if (R[id]) return false;
  P.roomBadges = Object.assign(R, { [id]: day });
  return true;
}
// 每枚拿到了沒：回傳拿到的日子、true（拿到了但不知道哪天）或 null
function rbGot(P, id, o) {
  const R = rbBox(P.roomBadges) ? P.roomBadges : {}, st = rbBox(P.stats) ? P.stats : {};
  if (ROOM_BADGE_MARKED.includes(id)) return rbDay(R[id]) ? R[id] : null;
  if (id === "codex") return rbAny(P.fullRows) ? rbFirst(P.fullRows) || true : null;
  if (id === "office") return rbAny(P.upgrades) && Object.values(P.upgrades).some(Boolean) ? true : null;
  if (id === "hall") return +P.hallVisitors > 0 ? true : null;
  if (id === "fusion") return +st.fused > 0 ? true : null;
  if (id === "cellar") return rbBox(P.cellar) && +P.cellar.best >= 1 ? rbFirst(P.cellar.floorsDone) || true : null;
  if (id === "gallery") {
    const A = rbBox(P.art) ? P.art : {}, days = Object.keys(rbBox(A.buys) ? A.buys : {}).concat(Object.keys(rbBox(A.sells) ? A.sells : {})).filter(rbDay).sort();
    return days.length ? days[0] : rbAny(A.own) ? true : null;
  }
  if (id === "casino") return o && rbBox(o.casinoSt) && +o.casinoSt.hands > 0 ? true : null;
  return null;
}
// 給館友證畫面：九枚、拿到幾枚。free（自由模式）不顯示（什麼都開好了，收集沒有意思）。
//  o.casinoSt：伺服器錢包的統計（casPassView 的 st）；沒有（還沒拿到、沒登入）時賭場那枚 known: false，畫面不要畫成「沒拿到」
export function roomBadgesView(P, o = {}, free = false) {
  if (free) return null;
  const list = ROOM_BADGES.map(id => {
    const t = ROOM_BADGE_TEXT[id] || {}, got = rbGot(P, id, o);
    return { id, name: t.name || id, need: t.need || "", got: got || null, known: id !== "casino" || rbBox(o.casinoSt) };
  });
  return { title: ROOM_BADGE_TEXT.title, hint: ROOM_BADGE_TEXT.hint, have: list.filter(x => x.got).length, total: list.length, list };
}
