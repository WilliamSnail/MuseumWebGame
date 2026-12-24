// 地下的道具卡（決定 0208）：選隊員那頁（crate_pick.js）和走進去以後的「換道具」（board_ui.js）用同壹份
//    bagCard(x, o)      壹張卡。x：{ id, n 還有幾個, ready 今天還能用嗎 }；o：{ on 帶著, full 滿了, used 這趟用掉了, note 寫用掉會不會少, tap() }
//    openBag(host, o)   換道具那壹頁。o：{ items, bag 現在帶的, used 這趟用掉的, carry, mates 隊友帶了什麼（壹人壹句）, onDone(新的 bag；沒換就是 null) }；回傳 { close }
import { BD_TEXT } from "../../../../shared/cellar/board_text.js";
import { CELLAR_ITEMS, isFind, pocketTap } from "../../../../shared/cellar/items.js";
import { h, snd } from "../../core/ui_dom.js";
import { itemIcon } from "./board_icons.js";

const U = BD_TEXT.ui, fill = (t, o) => Object.entries(o).reduce((a, [k, v]) => a.split("{" + k + "}").join(String(v)), t);
export function bagCard(x, o) {
  const [short, what] = BD_TEXT.items[x.id], name = isFind(x.id) ? BD_TEXT.finds[x.id][0] : short, no = !x.ready || o.used, why = o.used ? U.swapUsed : x.ready ? what : U.daily;
  return h("button", { type: "button", class: "crate-bagone" + (o.on ? " on" : o.full ? " full" : "") + (no ? " no" : ""), "aria-pressed": String(!!o.on), "aria-disabled": no ? "true" : null, onClick: () => { if (no) { snd("error"); return; } o.tap(); } },
    itemIcon(x.id), h("span", null, h("b", null, name + (x.n > 1 ? ` ×${x.n}` : "")), h("small", null, why), o.note && !no && !isFind(x.id) ? h("em", null, CELLAR_ITEMS[x.id].tool ? U.swapDaily : U.swapOnce) : null), h("i", { "aria-hidden": "true" }, o.on ? "✓" : ""));
}
// 壹張張排好：收著的自己壹排放前面（壹趟只能挑壹樣），其他的在後面。one(x) 畫壹張
export function bagLists(items, one) {
  const a = items.filter(x => isFind(x.id)), b = items.filter(x => !isFind(x.id)); return [a.length ? h("p", { class: "crate-bagh" }, U.findHead) : null, a.length ? h("div", { class: "crate-bags finds" }, a.map(one)) : null, b.length ? h("div", { class: "crate-bags" }, b.map(one)) : null];
}
export const bagWhy = why => (why === "find" ? U.findUsed : why ? U.full : ""); // 帶不上去的原因（pocketTap 的 why）
// 右上角的「不換」：帽盒和換道具共用（12-24，原本只有按 Esc 才關得掉）
export const bagClose = tap => h("button", { type: "button", class: "crate-bagx", onClick: tap }, `✕ ${BD_TEXT.hat.close}`);
export function openBag(host, o) {
  const max = o.carry - o.used.length, veil = h("div", { class: "crate-veil crate-bagveil" }); let bag = o.bag.slice(), tip = "", back = document.activeElement;
  const close = () => { document.removeEventListener("keydown", key, true); veil.remove(); if (back && back.isConnected) back.focus({ preventScroll: true }); back = null; };
  const key = e => { if (e.key !== "Escape") return; e.stopPropagation(); close(); o.onDone(null); };
  const same = () => bag.length === o.bag.length && bag.every(k => o.bag.includes(k));
  function draw() {
    veil.replaceChildren(h("div", { class: "crate-bagsheet", role: "dialog", "aria-modal": "true", "aria-label": U.swap },
      h("div", { class: "crate-bagtop" }, h("h2", { class: "crate-plate" }, U.swap), h("b", null, fill(U.swapN, { n: bag.length, m: max })), bagClose(() => { snd("click"); close(); o.onDone(null); })), h("p", { class: tip ? "tip" : "", role: "status" }, tip || U.swapTip), (o.mates || []).map(t => h("p", { class: "crate-bagmate" }, t)),
      bagLists(o.items, x => { const r = pocketTap(bag, x.id, max, o.used); return bagCard(x, { on: bag.includes(x.id), full: !!r.why, note: true, used: o.used.includes(x.id), tap: () => { if (r.why) { snd("error"); tip = bagWhy(r.why); draw(); tip = ""; return; } bag = r.bag; snd("click"); draw(); } }); }),
      h("button", { type: "button", class: "crate-go", onClick: () => { const list = same() ? null : bag; close(); o.onDone(list); } }, bag.length ? U.swapGo : U.swapNone)));
  }
  document.addEventListener("keydown", key, true); draw(); host.append(veil); const first = veil.querySelector(".crate-bagone"); if (first) first.focus({ preventScroll: true });
  return { close };
}
