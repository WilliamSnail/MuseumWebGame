// ================================================================
//  賽馬催伺服器（「這壹步到了」「下壹段到了」）：什麼時候問、問幾次。ui_casino_race.js 用；只管時間，不碰畫面，才能用假的鐘測
//    makeAsk({ send 送壹次（回 promise）, now 現在, alive 畫面還在嗎, later })
//      .when(at, need, turn)  到 at 就問；need() 是 false（公開的畫面已經換了）就不用問。沒換的話隔 1.5、3、6、6、6 秒再問，最多 6 次
//      .go()                  現在問壹次；上壹個還在路上就不送，回 false
//    askTurn(who, 我)         我要晚幾毫秒問：照公開名單，第壹位館友準時，後面每位晚 0.6 秒，最多 4 秒
//  為什麼（12-26）：以前全館在 0.4 秒內壹起問，伺服器慢的時候每個畫面還會疊好幾個在路上，越疊越慢
// ================================================================
export const LOST_MS = 6000, ASK_MAX = 6; // 幾秒沒回來就當作掉了；同壹件事最多問幾次
const TURN_MS = 600, TURN_MAX = 4000, LATE_MS = 50, LOOK_MS = 300, waitOf = n => [1500, 3000][n] || 6000;

export function askTurn(who, me) {
  const i = (who || []).filter(w => !w.npc).findIndex(w => w.uid === me); return i < 0 ? TURN_MAX : Math.min(TURN_MAX, i * TURN_MS);
}

export function makeAsk({ send, now, alive, later = setTimeout }) {
  let id = 0, out = 0, sent = 0; // out：在路上的是第幾個，0 是沒有
  function go() {
    if (out && now() - sent < LOST_MS) return false;
    const me = out = ++id, back = () => { if (out === me) out = 0; }; sent = now(); Promise.resolve(send()).then(back, back); return true;
  }
  function when(at, need, turn = 0, n = 0) {
    later(() => {
      if (!alive() || !need()) return;
      if (!go()) { when(now() + LOOK_MS, need, 0, n); return; } // 前壹個還沒回來：等它，不算次數
      if (n + 1 < ASK_MAX) when(now() + waitOf(n), need, 0, n + 1);
    }, Math.max(0, at + turn + (n ? 0 : LATE_MS) - now()));
  }
  return { go, when };
}
