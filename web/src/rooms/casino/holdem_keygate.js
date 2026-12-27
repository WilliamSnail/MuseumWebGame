// 下注鍵剛從沒有變成有的那 0.6 秒，按了不算（跟注、加注、全下、蓋牌都算）：原本手指按著的地方（道具）突然換成下注鍵，按錯會花到籌碼。
// 鈕照常畫、不閃。只在「沒有 → 有」的那一下記時間，中途重畫不重算
export const KEY_HOLD_MS = 600;
export function keyGate(st, v, now = Date.now()) {
  if (!v.legal) { st.noKeys = true; return; }
  if (st.noKeys) { st.noKeys = false; st.keysAt = now; }
}
export const keyHeld = (st, now = Date.now()) => now - (st.keysAt || 0) < KEY_HOLD_MS;
// 擋在下注鍵那一排上（capture）：滑鼠、手指、鍵盤按鈕都走 click
export const guardKeys = (st, rail) => rail.forEach(n => { if (n && n.classList.contains("blackjack-acts")) n.addEventListener("click", e => { if (keyHeld(st)) e.stopPropagation(); }, true); });
