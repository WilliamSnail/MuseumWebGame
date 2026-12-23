// 賭場重畫的時候，沒有變的那幾塊留著不動（翊文 12-23：「外部的平面介面好像會一直刷新，閃一下一下的」）。
// 以前每發壹張牌整個面板都拆掉重做：標題、頁籤、選遊戲、右欄的圖和動畫都從頭來，壹局閃七次。
//   keep(舊的, 新的, data)：長得壹樣、data 也壹樣就回舊的，不然回新的。data 放按鈕會用到、但畫面看不出來的資料（手上的錢、上限）。
//   swapKids(父, 清單)：只換不壹樣的那幾個。留著的不能拿下來再放回去，不然動畫會重跑、捲到的位置會掉。
// 比的是「剛做好的樣子」，之後別的程式往上面加 class 不影響。留著的按鈕要讀現在的狀態，不要記當時的值。
import { stamp } from "../../core/quiet_patch.js";

const looks = new WeakMap();
// 有的地方直接把整個面板的按鈕關掉（開禮包的時候），沒有重畫：留著舊的，就要照新做的那份把按鈕開回來，不然壹直按不動（12-23）
const btns = n => [...(n.matches("button") ? [n] : []), ...n.querySelectorAll("button")];
function sameOff(old, neu) { const a = btns(old), b = btns(neu); if (a.length === b.length) a.forEach((x, i) => { if (x.disabled !== b[i].disabled) x.disabled = b[i].disabled; }); }
export function keep(old, neu, data = "") {
  if (!neu) return null;
  const look = neu.outerHTML + stamp(data);
  if (old && looks.get(old) === look) { sameOff(old, neu); return old; }
  looks.set(neu, look); return neu;
}
export function swapKids(box, list) {
  const now = [...box.children], next = list.filter(Boolean);
  if (now.length !== next.length) { box.replaceChildren(...next); return; }
  next.forEach((n, i) => { if (now[i] !== n) now[i].replaceWith(n); });
}
// 整欄：照順序壹塊壹塊比
export const keepKids = (box, neu, data) => { const now = [...box.children]; swapKids(box, [...neu.children].map((n, i) => keep(now[i], n, data))); return box; };
