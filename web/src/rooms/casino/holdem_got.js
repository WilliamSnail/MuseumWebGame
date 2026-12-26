// ================================================================
//  打牌拿到道具（翊文 12-27）：這手演完、籌碼收好才演，只有自己看得到。立體的在 holdem_got_3d.js；這裡管什麼時候演、字、數字
//    什麼時候演：holdem_show.js 的 gotNow
//    gotItem(st, v, { note, draw, alive })  收到拿到道具的那個樣子叫壹次；gotPrep(v) 再壹手就拿到：先把造型做好
//    st.gotHide  還沒飛進去的那幾樣：道具那壹排的數字先少算（holdem_items_ui.js 的 itemBar）
// ================================================================
import { h, stillMotion } from "../../core/ui_dom.js";
import { ITEMS, playGotSay } from "./holdem_items_ui.js";
import { GOT_CALM, gotNow } from "./holdem_show.js";


let mod = null; const load = () => mod || (mod = import("./holdem_got_3d.js").catch(e => { mod = null; throw e; }));
export function gotPrep(v) { const k = v.phase === "play" && v.play && Object.keys(v.play).filter(x => v.play[x] === 1 && ITEMS[x]); if (k && k.length && !stillMotion()) load().then(m => m.gotReady(k)).catch(() => { /* 沒準備好：要演的時候再做 */ }); }

export function gotItem(st, v, { note, draw, alive }) {
  const say = playGotSay(v), kinds = (v.playGot || []).filter(k => ITEMS[k]), at = Date.now(), god = !!(v.hi && v.hi.have), host = st.m.surface; if (!say) return;
  const text = () => { st.gotHide = null; if (alive()) { note(say, "good"); draw(); } };
  if (stillMotion() || document.hidden || !kinds.length) { text(); return; }
  if (god) st.gotHide = kinds.slice();
  const over = () => alive() && !!st.view && st.view.pid === v.pid && st.view.hand === v.hand && st.view.phase !== "play", left = () => (v.deadline ? (v.deadline - v.now - (Date.now() - at)) / 1000 : null);
  let quiet = at;
  const look = () => {
    if (!alive()) return;
    if (st.show || st.think || st.early != null || st.giftEl) quiet = Date.now() - GOT_CALM + 400; // 攤牌還在演、比牌還沒換完：完了再停壹下
    const go = document.hidden ? "text" : gotNow({ over: over(), show: !!(st.show || st.think || st.early != null || st.giftEl), calm: Date.now() - quiet, left: left() });
    if (go === "wait") setTimeout(look, 200); else if (go === "text") text(); else play().catch(text);
  };
  async function play() {
    const m = await load(), me = v.seats.find(s => s.me); let line = null, run = null; if (!alive()) return;
    const skip = () => run && run.stop(), into = k => { const seat = [...host.querySelectorAll(".seats-seat")].find(e => me && e.dataset.uid === me.uid); return (god && host.querySelector(".hdi-item." + k + " i")) || (seat && (seat.querySelector(".seats-heap") || seat)) || null; };
    const box = host.getBoundingClientRect(), b = (host.querySelector(".hd-board") || host).getBoundingClientRect(), wide = b.width < box.width * 0.4, size = wide ? Math.min(125, box.height * 0.2) : Math.min(120, box.width * 0.29, box.height * 0.2), x = wide ? b.right - box.left + size * 0.55 : b.left - box.left + b.width / 2, lineY = wide ? b.bottom - box.top + size * 0.62 : Math.max(size, b.top - box.top - (god ? 34 : 56)); // 手機停在公共牌上面，電腦停在右下的空地：不蓋公共牌、輸贏那塊、自己的牌
    run = m.playGot(host, { kinds, spot: { x, y: lineY - size * 0.46, size }, to: into, ok: over,
      begin() { line = h("p", { class: "hdi-got", role: "status", style: `left:${Math.round(x)}px;top:${Math.round(lineY)}px` }, h("b", null, "打牌拿到：" + kinds.map(k => ITEMS[k].short).join("、")), god ? null : h("small", null, "賭神版的桌子可以用")); host.append(line); host.addEventListener("pointerdown", skip, true); },
      land(k) { if (!god) return; st.gotHide = (st.gotHide || []).filter(x => x !== k); if (!alive()) return; draw(); const el = into(k); if (el && el.animate) el.animate([{ scale: 1 }, { scale: 1.3, filter: "brightness(1.7)" }, { scale: 1 }], { duration: 420, easing: "ease-out" }); },
      done(shown) { host.removeEventListener("pointerdown", skip, true); if (!shown) { text(); return; } st.gotHide = null; if (line) setTimeout(() => line.remove(), 500); if (alive()) draw(); } });
  }
  setTimeout(look, 200);
}
