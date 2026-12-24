// ================================================================
//  簽到、補簽蓋章的演出（12-24）：印章按下來，紅印才出現。這裡管能不能演，立體的部分在 fx/seal_3d.js。
//    sealSoon()  打開簽到卡、日曆的時候叫：先載好
//    sealDown(印子的元件, 按到的那壹下叫誰)  不能演（還沒載好、減少動態、看不到那個印子…）就馬上叫，跟以前壹樣
//  獎勵早就拿到、存好了，這裡只有樣子。蓋章聲放在按到的那壹下。
// ================================================================
import { stillMotion } from "../core/ui_dom.js";
import { gpuOk } from "../fx/gl_ok.js";
import { solid3d } from "../fx/gl_warm.js";

const box = solid3d("印章", () => import("../fx/seal_3d.js").then(async x => { await x.sealReady(); return x; }));
export const sealSoon = () => (!stillMotion() && gpuOk() ? box.ready() : Promise.resolve(null));
const inView = el => { const r = el.getBoundingClientRect(); return r.width > 4 && r.top > -r.height / 2 && r.bottom < innerHeight + r.height / 2; };
export function sealDown(el, hit) {
  const x = box.now();
  if (!x || !el || document.hidden || stillMotion() || !gpuOk() || document.querySelector(".gl-over, .crate-canvas")) { hit(false); return Promise.resolve(); }
  // 先把畫面改好才量位置：改壹次、量壹次會逼瀏覽器把整頁重排好幾遍，慢的手機卡 0.3 秒（12-24 量的）
  let told = false; const tell = () => { if (told) return; told = true; el.style.visibility = ""; hit(true); };
  const host = document.createElement("div"); host.className = "got-fly"; host.setAttribute("aria-hidden", "true"); document.body.append(host); el.style.visibility = "hidden"; el.classList.remove("pop");
  if (!inView(el)) { host.remove(); el.style.visibility = ""; hit(false); return Promise.resolve(); }
  const down = () => { tell(); const c = el.closest(".sg-card, .sg-day"); if (c && c.animate) c.animate([{ transform: "none" }, { transform: "translateY(3px) scale(.995)", offset: 0.3 }, { transform: "none" }], { duration: 190, easing: "ease-out" }); };
  const guard = setTimeout(tell, 1500); // 分頁切走、畫布壞了：印子和聲音還是要出來
  return x.sealPlay(host, el, down).catch(() => { /* 演不出來：直接給印子 */ }).then(() => { clearTimeout(guard); tell(); host.remove(); });
}
