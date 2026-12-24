// 舊網頁壹定要重新整理：什麼時候蓋、寫什麼（12-24）。不碰畫面，測試在 test/web/need_gate.test.cjs；畫面在 ui_update.js，記號在 shared/core/need.js。
import { needOf } from "../../../shared/core/need.js";

// 存檔的記號比我大：先問館裡有沒有更新的網頁（askSite 回館裡的記號，沒問到是 null），有才蓋。
//   只看存檔會鎖死人：伺服器先換好、網頁還沒換好的那幾分鐘，或整支退回去以後，最新的網頁記號就是比較小，重新整理幾次都壹樣。
//   問不到也放行：之後每幾分鐘還會再問。
export async function saveTooNew(save, mine, askSite, wait = ms => new Promise(r => setTimeout(r, ms))) {
  if (needOf(save) <= mine) return false;
  for (const ms of [0, 1500, 4000]) { if (ms) await wait(ms); const n = await askSite(); if (n !== null) return n > mine; }
  return false;
}

// 在蓋住的畫面按過重新整理，拿到的還是舊的嗎。按的時候記下我的數字，下次打開比壹比。
// 瀏覽器不給記的時候當成按過：寧可多給壹顆「先進去」，也不要把人關在外面
const KEY = "pm-need-try";
export function reloadMemo(store, mine) {
  return {
    again() { try { const v = store().getItem(KEY); if (v === null) return false; if (+v < mine) { store().removeItem(KEY); return false; } return true; } catch (e) { return true; } },
    mark() { try { store().setItem(KEY, String(mine)); } catch (e) { /* again() 會當成按過 */ } },
  };
}

// 蓋住的那張卡寫什麼。again：重新整理過還是舊的；left：還有沒存上去的（"no" 都存好了、"yes" 還沒、"other" 別處先存了新的，這邊沒送出去的不算、"none" 沒有要存的，例如還沒登入）
export function needCard({ again = false, left = "none" } = {}) {
  return {
    title: again ? "館裡還在換新的" : "館裡換新的了",
    why: again ? "重新整理過了，拿到的還是舊的。\n等壹下再按。急著玩，可以先進去。" : "舊的不能接著玩，要重新整理壹次。",
    save: left === "yes" ? "剛剛的進度還沒存上去，正在再試。現在就重新整理，那壹小段會不見。" : left === "no" ? "進度都存好了。" : left === "other" ? "進度照館裡最新的那壹份。" : "存檔不會不見。",
    bad: left === "yes",
    go: again ? "再按壹次" : "重新整理",
    skip: again ? "先進去" : "",
  };
}
