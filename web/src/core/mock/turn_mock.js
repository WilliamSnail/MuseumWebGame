// 轉台轉之前的預告（只有開發版，樣圖用；規則還沒做）：#crate:b2-turn:b；後面有 4 ＝木台上四格都站滿，有 s ＝停在轉完的樣子不動
//   人是擺的，轉完誰會被打到是照規則的 bdDanger 算的。「拉」那顆鈕、頭上的字、隊員牌都是在這裡改字，規則做好以後搬進 board_ui.js
//   叫出來的方法跟別的機關壹樣：滑鼠指著「拉」、手機長按。window.__turn.on()／off() 給照圖用
import { bdAt, bdDanger, bdTile, bdUs } from "../../../../shared/cellar/board.js";
import { crateIcon } from "../../rooms/cellar/board_icons.js";
import { makeDeckLook } from "../../rooms/cellar/deck_look.js";
import { h } from "../ui_dom.js";

const $ = q => document.querySelector(q), all = (q, f) => document.querySelectorAll(q).forEach(f), write = (e, t) => { if (e && e.textContent !== t) e.textContent = t; };
export async function openTurn(how, open) {
  const b = await open(); if (!b) return; const s = structuredClone(b.s), at = [2, 3], full = how.includes("4"), [f, side] = s.units.filter(u => u.side === "foe"), you = s.units.find(u => u.kind === "you"), [p, q, r] = s.units.filter(u => u.kind === "pepe"), put = (u, x, z) => { [u.x, u.y] = [x, z]; };
  Object.assign(s, { mode: "turn", round: 3, planned: 1 }); put(f, 3, 3); put(p, 5, 3); put(side, 5, 4); put(you, 2, 4); put(q, ...(full ? [3, 4] : [1, 4])); if (full) put(r, 2, 3);
  f.known = side.known = true; f.intent = { k: "line", cells: [[1, 0], [2, 0]], n: 1, san: 0 }; side.intent = null; b.s = s; b.pick(p.id);
  const [ax, ay] = at, ring = [[ax, ay], [ax + 1, ay], [ax + 1, ay + 1], [ax, ay + 1]], c = structuredClone(s), moves = ring.flatMap((from, i) => { const u = bdAt(s, ...from); return u ? [{ id: u.id, side: u.side, from, to: ring[(i + 1) % 4] }] : []; });
  moves.forEach(m => { const u = c.units.find(v => v.id === m.id); put(u, ...m.to); if (u.side === "foe" && bdTile(c, ...m.to) === "%") u.intent = null; });
  const after = bdDanger(c), hit = new Set(after.map(d => (bdAt(c, d.x, d.y) || {}).id)), own = s.units.some(u => u.side === "foe" && hit.has(u.id)), hurt = bdUs(c).filter(u => hit.has(u.id)).length, line = own ? "轉了，牠會打到自己人" : hurt ? "轉了，牠還是打得到你們" : "轉了，牠打不到你們";
  const box = $(".crate-labels"), plate = h("span", { class: "crate-label crate-notyet" }, "還沒轉"); let on = false;
  const rect = () => $(".crate-stage").getBoundingClientRect(), cell = u => u.x + "," + u.y;
  function pull() { const e = $(".crate-act.k-shove"); if (!e || e.dataset.pull) return; e.dataset.pull = "1"; write(e.querySelector("b"), "拉"); write(e.querySelector("small"), "轉木台"); e.querySelector(".crate-ico").replaceWith(crateIcon("machine", "deck")); }
  // 演的時候：字都換成轉完以後的。牠頭上的 −1 跟著分身走
  function dress(where, v) {
    pull(); if (!where) return; const o = rect(), [mx, my] = b.view.at(ax, ay, 0, b.view.spot(ax, ay, 2.1).add(b.view.spot(ax + 1, ay, 2.1)).multiplyScalar(0.5));
    if (!plate.isConnected) $(".crate-stage").append(plate); plate.style.left = mx - o.left + "px"; plate.style.top = my - o.top + "px";
    all(".crate-labels .next", e => { const w = e.dataset.at === cell(f) && where(f.id); if (!w) return; const m = moves.find(z => z.id === f.id), go = Math.min(1, w.distanceTo(b.view.spot(...m.from)) / b.view.spot(...m.to).distanceTo(b.view.spot(...m.from))); w.x += go * 0.98 * (m.to[0] === ax ? -1 : 1); /* 轉到新的那格：往木台外面讓，不壓到後面那隻的臉 */ const [x, y] = b.view.at(0, 0, (f.big ? 1.78 : 1.12) - go * 0.25, w); e.style.left = x - o.left + "px"; e.style.top = y - o.top + "px"; e.style.opacity = v; });
    all(".crate-labels .knew", e => { const hot = own && e.dataset.at === cell(side); e.hidden = !hot; e.style.display = hot ? "" : "none"; if (hot) write(e, "轉了會被打到"); });
    all(".crate-labels .hpl", e => { if (moves.some(m => m.from.join() === e.dataset.at)) e.style.display = "none"; }); // 本人變淡了，體力那張也先收
    if (!hurt) { all(".crate-labels .warn", e => { write(e, "沒事"); e.classList.add("safe"); }); all(".crate-mate .crate-sign", e => { e.remove(); }); all(".crate-mate.hit", e => e.classList.remove("hit")); }
    const end = $(".crate-end small"); if (end) { write(end, `轉了：${hurt} 隻會被打到`); end.classList.toggle("hot", hurt > 0); } const hint = $(".crate-hint"); if (hint) { write(hint, line); hint.classList.add("teach"); }
  }
  const look = makeDeckLook({ st: b.st, view: b.view, onStep: dress });
  const start = still => { if (on) return; on = true; b.view.sync({ lead: you.id, sel: p.id, reach: false, preview: { danger: after }, state: {} }); look.show({ at, moves }, still); }; // 走得到的圈先收起來
  const stop = () => { if (!on) return; on = false; look.hide(); plate.remove(); b.refresh(); pull(); };
  pull(); new MutationObserver(pull).observe($(".crate-acts"), { childList: true }); const say = $(".crate-say"); if (say) say.hidden = true;
  const acts = $(".crate-acts"), mine = e => e.target.closest && e.target.closest(".crate-act.k-shove"); let hold = 0;
  acts.addEventListener("pointerover", e => { if (e.pointerType === "mouse" && mine(e)) start(); }); acts.addEventListener("pointerout", e => { if (e.pointerType === "mouse" && mine(e) && !mine(e).contains(e.relatedTarget)) stop(); });
  acts.addEventListener("pointerdown", e => { if (e.pointerType !== "mouse" && mine(e)) hold = setTimeout(start, 350); }, true); ["pointerup", "pointercancel"].forEach(k => addEventListener(k, () => { clearTimeout(hold); if (on && k === "pointerup") setTimeout(stop, 500); }));
  acts.addEventListener("click", e => { if (mine(e)) e.stopImmediatePropagation(); }, true); // 規則還沒做：按了不會轉
  window.__turn = { on: () => start(), off: stop, moves, after }; if (how.includes("s")) start(true); new MutationObserver(() => on && look.again()).observe(box, { childList: true }); // 牌子整批重畫過：再換壹次字
}
