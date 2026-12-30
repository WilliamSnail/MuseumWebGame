// ================================================================
//  拆布包：整頁蓋壹層，布包掉到中間，按壹下拆開，東西跳出來，下面寫名字和壹句，再按壹下收起來（翊文 12-24）。
//    await playParcel({ id, name, line, event, pic, to })   收起來以後才繼續。壹定會回來，不丟錯：演不出來就用平面的圖和字
//      id 東西（fx/things_3d.js、things_chest.js）；event 活動時找到的（貼「活動」小牌）；pic 平面的圖（網址或元件），立體的沒有這樣、裝置開不了、減少動態時用；to 收去哪個元件（沒有就往下收）
//    parcelReady()   先載好立體的，按下去才不用等。確定有布包可以拆的時候叫
//  東西是誰、給不給，由叫的人先存好，這裡只演。演到壹半按壹下（或按鍵）就跳到演完。
// ================================================================
import { h, snd, sndFile, stillMotion } from "./ui_dom.js";
import { gpuOk } from "../fx/gl_ok.js";
import { HOLD_MS } from "../fx/gl_warm.js";

const load = id => import("../fx/bundle_3d.js").then(x => x.bundleReady(id).then(() => x));
const can3d = () => gpuOk() && !stillMotion();
export const parcelReady = () => { if (can3d()) load().catch(() => {}); };
// 放在哪、多大：手機看寬度，矮的螢幕看高度；下面要留給字和按鈕
export const bundlePlace = (W, H) => { const R = Math.round(Math.min(W * 0.27, H * 0.147, 150)), y = Math.round(H * 0.37); return { x: W / 2, y, R, foot: Math.round(y + R * 2.12) }; }; // foot：攤開的布最下面，字從這裡開始
const picOf = id => `/cellar_board/prop-${id}.webp`; // 地下的道具；別的要自己給 pic
const flatPic = (src, cls) => h("div", { class: "bdl-pic " + cls, "aria-hidden": "true" }, src && src.nodeType ? src : h("img", { src, alt: "", onError: e => e.target.remove() }));

export function playParcel({ id, name, line = "", event = false, pic = picOf(id), to = null }) {
  return new Promise(done => {
    const back = document.activeElement, stage = h("div", { class: "bdl-stage" }), go = h("button", { class: "btn primary bdl-go", type: "button" }, "拆開"), what = h("div", { class: "bdl-what", "aria-live": "polite" });
    const box = h("div", { class: "bdl", role: "dialog", tabindex: "-1", "aria-modal": "true", "aria-label": "布包" }, stage, h("div", { class: "bdl-foot" }, what, go)); let B = null, at = "load", drag = null;
    const place = () => { const p = bundlePlace(stage.clientWidth, stage.clientHeight); box.style.setProperty("--y", p.y + "px"); box.style.setProperty("--foot", p.foot + "px"); return p; };
    const show = () => { if (at === "shown") return; at = "shown"; what.replaceChildren(event ? h("span", { class: "bdl-tag" }, "活動") : null, h("h2", null, name), line ? h("p", null, line) : null); box.classList.add("is-shown"); go.textContent = "收起來"; go.disabled = false; go.focus({ preventScroll: true }); };
    const flat = () => { if (B) { B.end(); B = null; } if (at === "shown") { stage.replaceChildren(flatPic(pic, "is-thing")); return; } at = "wait"; box.classList.add("is-flat"); stage.replaceChildren(flatPic("/cellar_board/prop-bundle.webp", "is-pack")); };
    async function open() {
      if (at !== "wait") return; at = "open"; snd("flip"); go.disabled = true; box.classList.add("is-open");
      if (!B) { stage.replaceChildren(pic ? flatPic(pic, "is-thing") : ""); snd("got"); show(); return; }
      setTimeout(() => { if (at === "open" || at === "shown") snd("got"); }, 620); const b = B; if (b.sound || b.file) setTimeout(() => { if (B === b && at === "open") { if (b.file) sndFile(b.file, 0.4); else snd(b.sound); } }, b.actAt * 1000 + 90); await B.open().catch(() => {}); if (B && !B.alive()) { B = null; stage.replaceChildren(pic ? flatPic(pic, "is-thing") : ""); } show();
    }
    async function close() { if (at !== "shown") return; at = "gone"; snd("give"); box.classList.add("is-leaving"); const r = to && to.isConnected && to.getBoundingClientRect(); if (B) await B.leave(r && r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null).catch(() => {}); end(); }
    function end() { removeEventListener("resize", fit); if (B) B.end(); box.remove(); if (back && back.isConnected && back.focus) back.focus({ preventScroll: true }); done(); }
    const next = () => (at === "wait" ? open() : at === "open" ? B && B.skip() : at === "shown" ? close() : null);
    const fit = () => { place(); if (!B) return; const was = at; B.end(); B = null; if (was === "shown") begin(true); else if (was === "open") { stage.replaceChildren(pic ? flatPic(pic, "is-thing") : ""); show(); } else begin(); }; // 視窗大小變了：重擺壹次
    async function begin(shown) {
      const t = setTimeout(() => { if (at === "load") flat(); }, HOLD_MS), x = can3d() ? await load(id).catch(() => null) : null; clearTimeout(t); if (!box.isConnected || (at !== "load" && at !== "wait" && !shown)) return; if (at === "wait" && box.classList.contains("is-flat")) return;
      const p = place(); try { B = x && !document.querySelector(".gl-over") ? x.bundleStage(stage, id, p) : null; } catch (e) { B = null; } if (!B) { flat(); return; } if (import.meta.env.DEV) window.__bundle = B;
      if (shown) { B.open(); B.skip(); return; } at = "wait"; await B.drop();
    }
    go.addEventListener("click", e => { e.stopPropagation(); next(); });
    box.addEventListener("click", () => { if (at !== "shown") next(); }); // 東西出來以後，按旁邊不會收掉：要拖著轉
    stage.addEventListener("pointerdown", e => { if (at === "shown") { drag = e.clientX; stage.setPointerCapture(e.pointerId); } }); stage.addEventListener("pointermove", e => { if (drag != null && B) { B.turn(e.clientX - drag); drag = e.clientX; } }); ["pointerup", "pointercancel"].forEach(k => stage.addEventListener(k, () => { drag = null; }));
    box.addEventListener("keydown", e => { e.stopPropagation(); /* 底下的畫面不要跟著動 */ if (e.key === "Tab") { e.preventDefault(); go.focus(); } else if (e.key === "Escape") { e.preventDefault(); next(); } else if (B && at === "shown" && /^Arrow(Left|Right)$/.test(e.key)) { e.preventDefault(); B.turn(e.key === "ArrowLeft" ? -40 : 40); } else if (at === "open" && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); next(); } });
    document.body.append(box); go.focus({ preventScroll: true }); place(); addEventListener("resize", fit); begin();
  });
}
