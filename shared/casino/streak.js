// ================================================================
//  Hamachi 賭場：單人 21 點連贏恢復心情（決定 0049、0301）
//  純函式：不碰資料庫。Functions 在結算的同一個交易裡叫 casSkStep，結果寫進錢包和存檔。
//  錢包的資料 w.sk：{ day, win 連贏幾把, mood 今天加了多少 }；舊錢包的 lose、san 欄位只為相容而保留。
//  贏（贏、黑傑克、五張過關）連贏 +1；輸會中斷連贏；平手不中斷也不累積。
//  連贏到門檻：心情增加 mood，連贏歸零重算。每天（台灣 05:00 換日）最多增加 moodDay；心情上限 99。
//  自由模式（isFree）、沒有存檔的人沒有心情效果，計數也不動。
// ================================================================
import { NUM } from "../core/config.js";
import { clampN, isFree } from "../core/logic_base.js";

const casSkNz = n => (Number.isFinite(+n) ? Math.max(0, Math.floor(+n)) : 0);
const CAS_SK_NUM = ["零", "壹", "兩", "三", "四", "五", "六", "七", "八", "九", "十"];
const casSkZh = n => (n >= 0 && n <= 10 ? CAS_SK_NUM[n] : String(n));
// 讀回來的錢包：補 sk，換日重算今天的份（連勝連敗的計數不跟著換日歸零）
export function casSkFix(w, day) {
  const s = w.sk && typeof w.sk === "object" && !Array.isArray(w.sk) ? w.sk : {};
  w.sk = { day: typeof s.day === "string" ? s.day : null, win: casSkNz(s.win), lose: casSkNz(s.lose), mood: casSkNz(s.mood), san: casSkNz(s.san) };
  if (day && w.sk.day !== day) { w.sk.day = day; w.sk.mood = 0; w.sk.san = 0; }
  return w.sk;
}
// 連贏達標時的提示（博物館和賭場的口吻，不提錢）
export function casSkLines(mood) {
  const C = NUM.casino.streak, out = [];
  if (mood > 0) out.push(`手氣順了${casSkZh(C.winN)}把，心情好了壹點（心情 +${mood}）`);
  return out;
}
// 打完壹手、錢算完之後叫：輸只中斷連贏，不影響理智；P 是挑戰模式的參觀者
// 只改 w.sk 和 P.mood。san 固定為 0，保留回傳欄位相容既有呼叫端。
export function casSkStep(w, P, kind, day) {
  const none = { mood: 0, san: 0, lines: [], changed: false };
  const sk = casSkFix(w, day);
  if (!P || isFree(P)) return none;
  const C = NUM.casino.streak;
  if (kind === "win" || kind === "blackjack" || kind === "charlie") { sk.win++; sk.lose = 0; }
  else if (kind === "lose") { sk.lose = 0; sk.win = 0; return none; }
  else return none; // 平手：不中斷也不累積
  let mood = 0;
  if (sk.win >= C.winN) {
    sk.win = 0;
    const room = Math.min(C.moodDay - sk.mood, 99 - casSkNz(P.mood));
    mood = Math.max(0, Math.min(C.mood, room));
    if (mood) { P.mood = clampN(casSkNz(P.mood) + mood, 0, 99); sk.mood += mood; }
  }
  return { mood, san: 0, lines: casSkLines(mood), changed: !!mood };
}
