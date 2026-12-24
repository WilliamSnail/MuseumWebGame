// ================================================================
// 「再按壹次」才算：花大錢、收不回來的鈕用這個（12-24，手作坊解鎖、拍賣加價都用這壹份）。
//   const t = armTwice(鈕, { ms, on, off });  if (!t.press()) return;  // 第壹下：變成「再按壹次」；第二下才往下走
//   ms 沒按就變回來；同時只有壹顆在等，按了別顆，前壹顆會變回來。
//   on(鈕) 換成「再按壹次」的樣子，off(鈕) 變回來：只改這顆，不要整排重畫（按別顆時會先叫 off，重畫會把正在按的那顆換掉）。
//   鈕已經不在畫面上（重畫過）就不叫 off：新的那顆本來就是沒按過的。
// ================================================================
import { later } from "./ui_dom.js";

let now = null; // 正在等第二下的那壹顆
// 有壹顆在等就變回來（按了不用確認的鈕也叫壹次）
export function disarm() { if (!now) return; const t = now; now = null; clearTimeout(t.timer); if (t.el.isConnected) t.off(t.el); }
export function armTwice(el, { ms = 2000, on, off }) {
  const me = { el, off, timer: 0 };
  return {
    press() {
      if (now === me) { clearTimeout(me.timer); now = null; return true; }
      disarm(); now = me; on(el);
      me.timer = later(() => { if (now === me) disarm(); }, ms);
      return false;
    },
  };
}
