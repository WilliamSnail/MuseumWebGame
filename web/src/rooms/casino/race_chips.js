// ================================================================
//  賽馬：贏的籌碼什麼時候寫到畫面上。
//  別人先幫大家結算的時候，自己只從 raceView/u 收到新的那份（沒有自己呼叫的回應），籌碼要照那份更新。
//  只用伺服器給的數字；跑道還沒演完（畫面還不是結算）不動，不然先知道輸贏。
// ================================================================
// 回伺服器給的籌碼，不該動就回 null。done＝跑道演完的時間（毫秒），done 之前不動
export function paidChips(mine, view, now, done) {
  if (!mine || !view || typeof mine.chips !== "number") return null;
  if (view.step !== "pay" || mine.race !== view.race || mine.net == null || now < done) return null; // net 有數字＝結算過了
  return mine.chips;
}
