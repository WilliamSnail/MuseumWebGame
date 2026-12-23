// 地下的道具卡（決定 0208）：選隊員那頁（crate_pick.js）和走進去以後的「換道具」（board_ui.js）用同壹份
//    bagCard(x, o)      壹張卡。x：{ id, n 還有幾個, ready 今天還能用嗎 }；o：{ on 帶著, full 滿了, used 這趟用掉了, tap() }
//    openBag(host, o)   換道具那壹頁。o：{ items, bag 現在帶的, used 這趟用掉的, carry, onDone(新的 bag；沒換就是 null) }；回傳 { close }
import { BD_TEXT } from "../../../../shared/cellar/board_text.js";
import { h, snd } from "../../core/ui_dom.js";
import { itemIcon } from "./board_icons.js";

const U = BD_TEXT.ui, fill = (t, o) => Object.entries(o).reduce((a, [k, v]) => a.split("{" + k + "}").join(String(v)), t);
export function bagCard(x, o) {
  const [name, what] = BD_TEXT.items[x.id], no = !x.ready || o.used, why = o.used ? U.swapUsed : x.ready ? what : U.daily;
  return h("button", { type: "button", class: "crate-bagone" + (o.on ? " on" : o.full ? " full" : "") + (no ? " no" : ""), "aria-pressed": String(!!o.on), "aria-disabled": no ? "true" : null, onClick: () => { if (no) { snd("error"); return; } o.tap(); } },
    itemIcon(x.id), h("span", null, h("b", null, name + (x.n > 1 ? ` ×${x.n}` : "")), h("small", null, why)), h("i", { "aria-hidden": "true" }, o.on ? "✓" : ""));
}
export function openBag(host, o) {
  const max = o.carry - o.used.length, veil = h("div", { class: "crate-veil crate-bagveil" }); let bag = o.bag.slice(), tip = "", back = document.activeElement;
  const close = () => { document.removeEventListener("keydown", key, true); veil.remove(); if (back && back.isConnected) back.focus({ preventScroll: true }); back = null; };
  const key = e => { if (e.key !== "Escape") return; e.stopPropagation(); close(); o.onDone(null); };
  const same = () => bag.length === o.bag.length && bag.every(k => o.bag.includes(k));
  function draw() {
    veil.replaceChildren(h("div", { class: "crate-bagsheet", role: "dialog", "aria-modal": "true", "aria-label": U.swap },
      h("div", { class: "crate-bagtop" }, h("h2", { class: "crate-plate" }, U.swap), h("b", null, fill(U.swapN, { n: bag.length, m: max }))), h("p", { class: tip ? "tip" : "", role: "status" }, tip || U.swapTip),
      h("div", { class: "crate-bags" }, o.items.map(x => { const on = bag.includes(x.id), full = bag.length >= max; return bagCard(x, { on, full, used: o.used.includes(x.id), tap: () => { if (!on && full) { snd("error"); tip = U.full; draw(); tip = ""; return; } bag = on ? bag.filter(k => k !== x.id) : bag.concat(x.id); snd("click"); draw(); } }); })),
      h("button", { type: "button", class: "crate-go", onClick: () => { const list = same() ? null : bag; close(); o.onDone(list); } }, bag.length ? U.swapGo : U.swapNone)));
  }
  document.addEventListener("keydown", key, true); draw(); host.append(veil); const first = veil.querySelector(".crate-bagone"); if (first) first.focus({ preventScroll: true });
  return { close };
}
