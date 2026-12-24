// 閒置省電（11-17 玩家反應：手機跟電腦都很吃效能，會慢慢熱起來）。
// 量出來的原因（tools/dev/perf_idle.cjs）：只要畫面上有壹個「無限循環」的動畫在跑（光暈、跑馬燈、金流的小圓片），
// 瀏覽器就每秒畫 60 格；大廳放著不動 5 秒做了 7264 ms 的工作，全部停掉只剩 414 ms。停掉其中壹個沒用，要全部停。
// 兩種時候停，同壹份名單（held）記著，兩個理由都沒了才接著動：
//   1. 玩家 REST_MS 沒操作（點、按鍵、滾輪、移動滑鼠、摸螢幕）→ 整個畫面無限循環的動畫（CSS、Web Animations、SVG 的 animate）。
//   2. 房間被整片的框蓋住（body.nb-open：賭場、公佈欄、信箱…，Issue 1893）→ 底下房間（#room）的，連捲很久的跑馬燈也停。
//      框有背景模糊，底下壹動，整片就要重算。
// 會結束的短動畫（換畫面、提示卡進場）照跑，不會卡住等 animationend 的程式。
// 暫停期間多出新的動畫：蓋住時靠 animationstart 馬上停；省電時每 CHECK_MS 再掃壹次。
export const REST_MS = 45000, CHECK_MS = 3000, LONG_MS = 5000;
const WAKE = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart", "scroll"];

export function restLoop(doc = document, now = () => Date.now()) {
  let last = now(), resting = false, covered = false, held = new Set();
  const under = el => !!(el && el.closest && el.closest("#room"));
  const stopAnim = a => {
    const t = a.effect ? a.effect.getComputedTiming() : null; if (!t) return false;
    const endless = t.iterations === Infinity;
    return (resting && endless) || (covered && (endless || t.duration > LONG_MS) && under(a.effect.target));
  };
  const stopSvg = s => resting || (covered && under(s));
  const sync = () => {
    for (const x of held) {
      try {
        if (x.unpauseAnimations) { if (stopSvg(x)) continue; x.unpauseAnimations(); }
        else { if (stopAnim(x)) continue; const el = x.effect && x.effect.target; if (!el || el.isConnected) x.play(); }
      } catch (e) { /* 已經不在畫面上 */ }
      held.delete(x);
    }
    if (!resting && !covered) return;
    for (const a of doc.getAnimations ? doc.getAnimations() : []) try { if (a.playState === "running" && stopAnim(a)) { a.pause(); held.add(a); } } catch (e) { /* 已經不在畫面上 */ }
    for (const s of doc.querySelectorAll("svg")) if (s.pauseAnimations && !s.animationsPaused() && s.querySelector("animate, animateMotion, animateTransform") && stopSvg(s)) { s.pauseAnimations(); held.add(s); }
  };
  const wake = () => {
    last = now();
    if (!resting) return;
    resting = false; doc.body && doc.body.classList.remove("resting");
    sync();
  };
  const cover = () => { const on = !!doc.body && doc.body.classList.contains("nb-open"); if (on !== covered) { covered = on; sync(); } };
  const check = () => {
    cover();
    if (!resting && now() - last >= REST_MS) { resting = true; doc.body && doc.body.classList.add("resting"); }
    if (resting || covered) sync();
  };
  const fresh = e => { if (covered && under(e.target)) sync(); };
  WAKE.forEach(ev => doc.addEventListener(ev, wake, { passive: true, capture: true }));
  doc.addEventListener("animationstart", fresh, true);
  const watch = typeof MutationObserver === "function" && doc.body ? new MutationObserver(cover) : null;
  if (watch) watch.observe(doc.body, { attributes: true, attributeFilter: ["class"] });
  const timer = setInterval(check, CHECK_MS);
  return { check, wake, get resting() { return resting; }, get covered() { return covered; }, stop() { clearInterval(timer); if (watch) watch.disconnect(); doc.removeEventListener("animationstart", fresh, true); WAKE.forEach(ev => doc.removeEventListener(ev, wake, { capture: true })); } };
}
