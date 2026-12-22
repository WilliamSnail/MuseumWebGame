// ================================================================
//  地下收藏庫：走進房間的那一段（翊文 12-22：「進去某個房間時候的動畫可以再增強一下嗎，現在只是放大」）
//    入口靠近那層（crate_view.js 的 enter）→ 這裡：提燈走下樓梯，也蓋住載入 → 場景亮起來（board_view.js 的 arrive）
//    walkDown(root, { floor, name, title, full, onSkip })  回傳 { covered 全黑了, open() 場景好了、拉開, end() 進場演完, skip(), gone() 馬上收掉 }
//      full：第一次進這間放完整的；再來壹次放短的。按壹下、按任何鍵就跳過
//  樓梯是壹條壹條的木板從遠處放大過來，只動 transform、opacity；場景好了就整個拿掉。
// ================================================================
import { h, snd } from "../../core/ui_dom.js";

const STEP = 460, N = 6; // 走一階幾毫秒、畫面上同時幾階
const wait = ms => new Promise(r => setTimeout(r, ms));
export function walkDown(root, o) {
  const t0 = performance.now(), least = o.full ? 1200 : 420; let skipped = false, wake = () => {}; const hurry = new Promise(r => { wake = r; });
  const steps = Array.from({ length: N }, () => h("i")), lamp = h("img", { class: "crate-walk-lamp", src: "/cellar/lantern.webp", alt: "" });
  const el = h("div", { class: "crate crate-walk", "aria-hidden": "true" }, h("div", { class: "crate-walk-wall" }), h("div", { class: "crate-walk-steps" }, steps), h("div", { class: "crate-walk-glow" }), lamp, h("div", { class: "crate-walk-t" }, h("small", null, `B${o.floor}　${o.name}`), h("b", null, o.title)));
  const go = (e, k, opt) => (e.animate ? e.animate(k, opt) : { cancel() {}, finished: Promise.resolve() });
  const anims = steps.map((e, i) => go(e, [{ transform: "translateY(0) scale(.16)", opacity: 0 }, { opacity: 1, offset: 0.25 }, { transform: "translateY(58vh) scale(1.9)", opacity: 1, offset: 0.92 }, { transform: "translateY(66vh) scale(2.1)", opacity: 0 }], { duration: STEP * N, delay: -STEP * i, iterations: 12, easing: "cubic-bezier(.55,.05,.85,.6)" }));
  anims.push(go(lamp, [{ transform: "translate(-50%,0) rotate(-7deg)" }, { transform: "translate(-50%,7px) rotate(0)" }, { transform: "translate(-50%,0) rotate(7deg)" }], { duration: STEP * 2, iterations: 18, direction: "alternate", easing: "ease-in-out" }));
  root.append(el); const covered = go(el, [{ opacity: 0 }, { opacity: 1 }], { duration: o.full ? 380 : 220, fill: "both", easing: "ease-in" }).finished.catch(() => {}); snd("steps"); const foot = o.full ? setTimeout(() => { if (!skipped) snd("steps"); }, STEP * 2) : 0;
  const skip = () => { if (skipped) return; skipped = true; clearTimeout(foot); wake(); if (o.onSkip) o.onSkip(); };
  const key = e => { if (e.key !== "Tab") skip(); }; el.addEventListener("pointerdown", skip); document.addEventListener("keydown", key, true);
  // end()：進場演完了，不用再聽「按壹下跳過」
  const end = () => { document.removeEventListener("keydown", key, true); document.removeEventListener("pointerdown", skip, true); };
  const gone = () => { clearTimeout(foot); end(); anims.forEach(a => { try { a.cancel(); } catch (e) { /* 已經停了 */ } }); el.remove(); };
  return { covered, skip, gone, end, get skipped() { return skipped; }, async open() { // 場景好了：最少走完該走的，再把黑暗拉開；拉開以後按壹下還是可以快轉
    const left = least - (performance.now() - t0); if (left > 0 && !skipped) await Promise.race([wait(left), hurry]);
    el.style.pointerEvents = "none"; document.addEventListener("pointerdown", skip, true); go(el, [{ opacity: 1 }, { opacity: 0 }], { duration: skipped ? 140 : 420, fill: "both", easing: "ease-out" }).finished.catch(() => {}).then(() => { anims.forEach(a => { try { a.cancel(); } catch (e) { /* 已經停了 */ } }); el.remove(); });
  } };
}
