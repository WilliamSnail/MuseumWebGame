// 有沒有新版本：什麼時候去問（12-23，Yuga：「可能11點上，可是我的瀏覽器不會立刻出現重新整理提示」）。
// 以前只有每 10 分鐘、切回分頁時問。漏掉的三種：網頁剛打開（瀏覽器「還原上次的分頁」會用舊的網頁）、電腦睡醒、問的時候網路還沒好（失敗就等下壹個 10 分鐘）。
//   start()  網頁打開時叫壹次，馬上問
//   poke()   切回分頁、視窗拿到焦點、網路接上、上壹頁下壹頁回來：離上次問到超過 AGAIN 就問
//   tick()   每 TICK 叫壹次：離上次問到超過 EVERY 就問。用時鐘算，不是數次數，所以睡醒後第壹下就會問
// 沒問到（離線、伺服器沒回）不算問過，照 RETRY 再試；問到為止。
// 不碰畫面，時鐘和計時器都可以換掉；測試在 test/web/update_watch.test.cjs。畫面在 ui_update.js。
export const EVERY = 3 * 60 * 1000, AGAIN = 20 * 1000, TICK = 15 * 1000, RETRY = [2, 5, 15, 30, 60].map(s => s * 1000);

// ask：去問，回 true（有新版；也可以是別的字，會交給 found）、false（沒有）、null（沒問到）。found：有新版時叫
export function updateWatch({ ask, found, now = () => Date.now(), setT = (f, ms) => setTimeout(f, ms) }) {
  let last = -Infinity, busy = false, fails = 0, waiting = false;
  async function check() {
    if (busy) return;
    busy = true; let r = null;
    try { r = await ask(); } catch (e) { r = null; } finally { busy = false; }
    if (r === null) {
      if (waiting) return; // 已經排了下壹次，不要越排越多
      waiting = true; setT(() => { waiting = false; check(); }, RETRY[Math.min(fails++, RETRY.length - 1)]);
      return;
    }
    fails = 0; last = now();
    if (r) found(r);
  }
  const over = ms => now() - last > ms;
  return { start: check, poke: () => (over(AGAIN) ? check() : undefined), tick: () => (over(EVERY) && !waiting ? check() : undefined) };
}
