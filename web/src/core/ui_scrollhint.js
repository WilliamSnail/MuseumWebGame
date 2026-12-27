// ================================================================
//  「往下／往右還有」的提示（11-16，翊文：「這個可以有提示讓玩家知道可以上下滑嗎」「財報可以上下滑但玩家不一定看的到」「左右滑也加」）
//  - 自動找畫面上可以捲、後面還有東西的框，不用每個廳各寫：
//      上下：整頁、或 overflow-y: auto／scroll 的框 → 底部淡出（.sy-more）、細滑桿、下緣小牌「⌄ 往下滑還有」
//      左右：overflow-x: auto／scroll 的列（頁籤、卡片、畫牆）→ 右邊淡出（.sx-more）、捲過後左邊也淡出（.sx-back）、右側小牌「往右滑還有 ›」
//  - 小牌：挑看得到的、最大的那個；捲了或 5 秒收起；同壹個框這次開網頁只提示壹次（整頁是每個廳各壹次）。有對話框（role=dialog）蓋著時只看對話框裡的。
//  - 只看 2140×1440 和手機直拿（翊文 11-16）。
// ================================================================
const MORE = 12, SHOW_MS = 3500, MIN_Y = 120, MIN_X = 160;
const told = new WeakSet(), toldPage = new Set();
const pills = { y: null, x: null }, pillFor = { y: null, x: null }, pillTimer = { y: 0, x: 0 };
let scanTimer = 0, follow = 0;

const isPage = el => el === document.scrollingElement;
const pageKey = () => "page:" + (document.body.dataset.screen || "");
const wasTold = el => (isPage(el) ? toldPage.has(pageKey()) : told.has(el));
const markTold = el => (isPage(el) ? toldPage.add(pageKey()) : told.add(el));
const moreY = el => el.scrollTop + el.clientHeight < el.scrollHeight - MORE;
const moreX = el => el.scrollLeft + el.clientWidth < el.scrollWidth - MORE;
const cssNum = k => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(k)) || 0;
const viewRect = el => (isPage(el) ? { left: 0, top: 0, width: innerWidth, height: innerHeight, right: innerWidth, bottom: innerHeight - cssNum("--status-real") - cssNum("--nav-h") } : el.getBoundingClientRect());
// 框被外面會捲的那層捲走了：下緣在它上面、或整個在它下面。不擋的話小牌會停在別的東西上（12-27：餐車黑板的提示疊到招牌）
const gone = el => { if (isPage(el)) return false; const r = el.getBoundingClientRect(); for (let p = el.parentElement; p && !isPage(p); p = p.parentElement) if (p.classList.contains("sy")) { const q = p.getBoundingClientRect(); if (r.bottom < q.top + MORE || r.top > q.bottom - MORE) return true; } return false; };
const topDialog = () => { const d = [...document.querySelectorAll("[role=dialog]")].filter(x => x.getClientRects().length); return d[d.length - 1] || null; };

function hidePill(ax) { const had = !!pillFor[ax]; clearInterval(follow); if (pills[ax]) pills[ax].classList.remove("on"); pillFor[ax] = null; clearTimeout(pillTimer[ax]); if (had) later(); } // 收起後再找壹次：上下的收了才輪到左右的
// 手機：「這裡有任務」那條（#rtk，ui_story.js）浮在框的下緣時，小牌放到它上面，不要蓋住它的字（翊文 12-12 的截圖）。那條被視窗蓋在後面時不算（12-25：小牌被推到小卡的字中間）
function hintTop(r) { const t = document.getElementById("rtk"), dlg = topDialog(), b = t && !t.hidden && (!dlg || dlg.contains(t)) ? t.getBoundingClientRect() : null; return b && b.height && b.top > r.top + r.height / 2 && b.top < r.bottom ? b.top : Infinity; }
// 這個位置下面有沒有能按的東西、要看的結果（小牌自己是 pointer-events: none，不會量到自己）
const PRESS = "button, a, input, select, summary, [role=button], [role=tab], [role=status]";
const onPress = (x, y, w, h) => [-1, 0, 1].some(k => [2, h - 2].some(d => { const t = document.elementFromPoint(x + k * (w / 2 - 2), y - d); return t && t.closest(PRESS); }));
// 放小牌：先放中間；壓到能按的就換左邊、右邊、框的下緣外面，都不行才放中間（12-23：壓在籌碼、下注金額上）
function place(ax) {
  const el = pillFor[ax], p = pills[ax]; if (!el || !el.isConnected) return;
  if (gone(el)) return hidePill(ax);
  const r = viewRect(el);
  if (ax === "x") { p.style.left = `${Math.min(r.right, innerWidth) - 8}px`; p.style.top = `${r.top + r.height / 2}px`; return; }
  const foot = isPage(el) ? 0 : parseFloat(getComputedStyle(el).scrollPaddingBottom) || 0; /* 框底下黏著按鈕的（css 有寫 scroll-padding-bottom），小牌放到按鈕上面 */
  const y = Math.min(r.bottom - foot, innerHeight, hintTop(r)) - 3, w = p.offsetWidth, h = p.offsetHeight, mid = r.left + r.width / 2;
  const spots = [[mid, y], [r.left + w / 2 + 12, y], [r.right - w / 2 - 16, y]];
  if (!isPage(el) && !foot && r.bottom + h + 4 < innerHeight) spots.push([mid, r.bottom + h + 2]);
  const [x0, y0] = spots.find(([x, t]) => !onPress(x, t, w, h)) || spots[0];
  p.style.left = `${x0}px`; p.style.top = `${y0}px`;
}
function showPill(ax, el) {
  if (!pills[ax]) { const p = document.createElement("div"); p.className = "sy-pill sy-pill-" + ax; p.setAttribute("aria-hidden", "true"); p.textContent = ax === "y" ? "⌄ 往下滑還有" : "往右滑還有 ›"; document.body.append(p); pills[ax] = p; }
  pillFor[ax] = el; place(ax); pills[ax].classList.add("on"); markTold(el);
  clearInterval(follow); follow = setInterval(() => place(ax), 250); // 視窗還在彈出來的時候框會動，只放壹次會停在錯的地方
  clearTimeout(pillTimer[ax]); pillTimer[ax] = setTimeout(() => hidePill(ax), SHOW_MS);
}
function mark(el) {
  if (el.classList.contains("sy")) el.classList.toggle("sy-more", moreY(el));
  if (el.classList.contains("sx")) { el.classList.toggle("sx-more", moreX(el)); el.classList.toggle("sx-back", el.scrollLeft > MORE); }
}
function onScroll(e) {
  const el = e.target === document ? document.scrollingElement : e.target;
  if (!el || !el.classList) return;
  mark(el);
  for (const ax of ["y", "x"]) if (el === pillFor[ax]) hidePill(ax);
}
const watch = el => { if (!el.dataset.sxw) { el.dataset.sxw = "1"; el.addEventListener("scroll", onScroll, { passive: true }); } };
function scan() {
  scanTimer = 0;
  if (document.hidden) return;
  // 進場動畫跑完再看：抽屜往上滑到一半時整頁比螢幕高，底下沒東西也會跳「往下滑還有」
  if (document.getAnimations().some(n => n.playState === "running" && n.effect?.target?.classList?.contains("enter") && n.effect.getComputedTiming().endTime !== Infinity)) return later();
  const page = document.scrollingElement, ys = [], xs = [];
  if (page && page.scrollHeight > innerHeight + MORE) ys.push(page);
  for (const el of document.body.querySelectorAll("*")) {
    const canY = el.clientHeight >= MIN_Y && el.scrollHeight > el.clientHeight + MORE, canX = el.clientWidth >= MIN_X && el.scrollWidth > el.clientWidth + MORE;
    if (!canY && !canX) continue;
    const cs = getComputedStyle(el), oy = cs.overflowY, ox = cs.overflowX;
    if (canY && (oy === "auto" || oy === "scroll")) { el.classList.add("sy"); watch(el); ys.push(el); }
    if (canX && (ox === "auto" || ox === "scroll")) { el.classList.add("sx"); watch(el); xs.push(el); }
    mark(el);
  }
  const dlg = topDialog();
  pick("y", ys, dlg, moreY, el => el.scrollTop > 4);
  pick("x", xs, dlg, moreX, el => el.scrollLeft > 4);
}
function pick(ax, list, dlg, more, moved) {
  const cur = pillFor[ax], under = el => !!dlg && (isPage(el) || !dlg.contains(el)); // 被視窗蓋住的：不提示，已經出來的也收掉（12-23：大廳的提示留在賭場上面）
  if (cur && (!cur.isConnected || !more(cur) || under(cur))) hidePill(ax);
  if (pillFor.x || pillFor.y) return; // 壹次只放壹個小牌
  let best = null, area = 0;
  for (const el of list) {
    if (under(el)) continue;
    if (wasTold(el) || !more(el) || moved(el) || gone(el)) continue;
    const r = viewRect(el);
    if (!isPage(el) && (r.bottom <= 0 || r.top >= innerHeight || r.width < 120 || r.right <= 0 || r.left >= innerWidth)) continue;
    const a = r.width * (isPage(el) ? innerHeight : r.height);
    if (a > area) { best = el; area = a; }
  }
  if (best) showPill(ax, best);
}
function later() { if (!scanTimer) scanTimer = setTimeout(scan, 600); }
new MutationObserver(later).observe(document.body, { childList: true, subtree: true });
addEventListener("resize", later);
document.addEventListener("scroll", onScroll, { passive: true });
later();
