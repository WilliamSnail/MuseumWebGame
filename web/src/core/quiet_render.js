// 背景資料回來的重畫（不是玩家按的）：不放進場動畫、留住框裡捲到的位置、短時間內好幾次併成壹次。
// 12-10 翊文：手機在銀行「好像會自己重整，而且幾秒內好幾次」、有人說手機會熱。
// 原因：銀行的資料（帳、基金、基金帳戶、外匯走勢、存檔變了的通知）每回來壹份就整頁重畫壹次，
// 每次都重播進場動畫（淡入、往上滑），銀行的內容又是在框裡捲的（.bank-stage），重畫就跳回最上面。
// 這支只放不碰 ui_core 的小工具，ui_core.js 的 refreshQuiet() 用它；測試在 test/web/quiet_render.test.cjs。

// 框的名字：標籤＋class（拿掉會跟著狀態變的 on、enter，和「往下滑還有」的提示 ui_scrollhint.js 事後加的 sy、sx…），同名的照出現順序編號
// 12-12：漏了 sy 這幾個，真的能捲的框重畫後名字就對不上，位置留不住（任務板領獎勵、銀行都跳回最上面）
const SKIP = new Set(["on", "enter", "sy", "sy-more", "sx", "sx-more", "sx-back"]);
const nameOf = el => String(el.tagName || "").toLowerCase() + "." + String(el.className && el.className.baseVal != null ? el.className.baseVal : el.className || "").split(/\s+/).filter(c => c && !SKIP.has(c)).sort().join(".");
function named(root) {
  const seen = new Map(), out = [];
  for (const el of root.querySelectorAll("*")) { const n = nameOf(el), i = seen.get(n) || 0; seen.set(n, i + 1); out.push([n + "#" + i, el]); }
  return out;
}
// 重畫前：記下捲過的框（上下或左右）
export function scrollMarks(root) {
  if (!root) return [];
  return named(root).filter(([, el]) => el.scrollTop > 0 || el.scrollLeft > 0).map(([k, el]) => [k, el.scrollTop, el.scrollLeft]);
}
// 重畫後：同名的框捲回原本的位置
export function scrollBack(root, marks) {
  if (!root || !marks || !marks.length) return 0;
  const want = new Map(marks.map(([k, y, x]) => [k, [y, x]]));
  let n = 0;
  for (const [k, el] of named(root)) { const m = want.get(k); if (!m) continue; el.scrollTop = m[0]; el.scrollLeft = m[1]; n++; }
  return n;
}
// 換底下那壹層：蓋在上面的小視窗（over）原封不動留著，不拿下來再放回去（拿下來會跳回最上面、打到壹半的字會掉）。視窗換大小、手機平板轉向時用（12-23）
export function swapUnder(host, base, over = []) { for (const c of [...host.children]) if (!over.includes(c)) c.remove(); host.prepend(base); }
// 重畫壹個框：swap 把裡面的東西換掉，捲動的位置留著（按「領」之後不跳回最上面；任務板、每週劇情、信箱用，12-12 翊文）
export function keepScroll(root, swap) {
  const marks = scrollMarks(root);
  swap();
  return scrollBack(root, marks);
}
// 手指（滑鼠）還按著：這時把按鈕換成新的，放開的那壹下就不算（瀏覽器規定按下和放開要在同壹個東西上）。背景重畫要等放開（12-23，玩家回報「點不太到」）。
// 放開後再等 80 毫秒，click 才走完；按超過 3 秒就不等了（怕漏收到放開）。now 給測試換
export function pressWatch(target, now = () => performance.now()) {
  let at = -1, up = -1e9;
  const off = () => { if (at >= 0) up = now(); at = -1; };
  target.addEventListener("pointerdown", () => { at = now(); }, { capture: true, passive: true });
  ["pointerup", "pointercancel"].forEach(ev => target.addEventListener(ev, off, { capture: true, passive: true }));
  return () => (at >= 0 && now() - at < 3000) || now() - up < 80;
}
// 併成壹次：wait 毫秒內叫好幾次，只跑最後壹次（setT 給測試換）
export function quietQueue(run, wait, setT = setTimeout) {
  if (!(wait > 0)) throw new Error("quietQueue 要寫等幾毫秒"); // 漏寫會變成來壹份畫壹次，看不出來（12-23）
  let t = null;
  return () => { if (t) return; t = setT(() => { t = null; run(); }, wait); };
}
