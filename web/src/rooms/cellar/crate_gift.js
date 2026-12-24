// ================================================================
//  限時活動「壹起下去」送的東西（決定 0236；翊文 12-24「照這張表做」）。規則在 shared/cellar/treat.js、pay.js 的 payGift；籌碼是伺服器給的
//    giftView(g, more)  結果卡上「活動送的」：跟誰走完、籌碼、靈感，下面自己挑幾份。g 是 crate_ui.js 的 giftOf；more ＝ 走完再逛的第二張卡，籌碼和靈感寫過了，只留挑的
//    giftHome(P, boost) 找人出發的那頁：今晚有活動、怎麼算；拿過的寫拿過了。沒有活動回 null
//  打開的時候已經幫他挑好、放進背包了；按「回到地面」以前都能換。上面壹排是挑到的（亮的那份等著被換），下面六格點了就換過去，再輪到下壹份
// ================================================================
import { BD_TEXT } from "../../../../shared/cellar/board_text.js";
import { TREATS, treatOf } from "../../../../shared/cellar/treat.js";
import { crateGiftSeen } from "../../../../shared/cellar/pay.js";
import { STORY_ITEMS } from "../../../../shared/story/state.js";
import { h, snd } from "../../core/ui_dom.js";
import { hatMatIcon } from "../../core/ui_hat.js";
import { itemIcon } from "./board_icons.js";
import { gotMedal } from "./crate_got.js";

const T = BD_TEXT.gift, fill = (s, o) => Object.entries(o).reduce((a, [k, v]) => a.split("{" + k + "}").join(String(v)), s);
// 有哪幾樣、名字、圖都讀 treat.js 的 TREATS，這裡不要另外寫
const PICS = { mat: (rec, t) => hatMatIcon(t.bag(rec), "crate-got-i"), pocket: (rec, t) => itemIcon(t.id), insp: () => gotMedal("insp", "crate-got-i medal") };
const pic = (rec, k) => { const t = treatOf(k); return PICS[t.icon](rec, t); }, nameOf = (rec, k) => { const t = treatOf(k); return t.bag ? STORY_ITEMS[t.bag(rec)].name : fill(T.inspN, { n: rec.insp }); };

// 名字太長會換行：名字後面的「壹起走完」不拆開
const whoText = (s, w) => { const [a, b] = s.split("{w}"); return [a + w, h("span", { class: "crate-nobr" }, b)]; };
export function giftView(g, more) {
  if (!g || !g.crew.length) return null;
  const who = h("p", { class: "crate-gift-who" }, g.again ? null : h("b", null, T.head), ...whoText(g.tonight ? T.tonight : T.that, g.crew.join("、")));
  if (g.again) return h("section", { class: "crate-gift", "aria-label": T.head }, who, h("p", { class: "crate-gift-say" }, T.again));
  const late = h("p", { class: "crate-gift-say", hidden: true }, T.chipsLate), sums = more ? null : h("div", { class: "crate-gift-sum" }, h("span", null, h("img", { class: "crate-got-i", src: "/kit/chip-coin.webp", alt: "" }), h("b", null, T.chips), h("strong", null, "+" + g.chips.toLocaleString("en-US"))), h("span", null, gotMedal("insp", "crate-got-i medal"), h("b", null, T.insp), h("strong", null, "+" + g.insp)));
  if (sums && g.paid) g.paid.then(x => { if (!x) late.hidden = false; });
  const pick = h("div", { class: "crate-gift-pick" }); let sel = 0, say = "";
  function draw(focus) {
    const rec = g.rec(); if (!rec) { pick.remove(); return; } const off = k => (rec.got[sel] === k ? "" : g.why(k, sel)), sub = k => { const w = off(k); return w === "full" ? T.full : w === "max" ? fill(T.max, { n: treatOf(k).cap(rec) }) : treatOf(k).bag ? fill(T.have, { n: g.have(k) }) : ""; };
    pick.replaceChildren(h("div", { class: "crate-gift-top" }, h("h3", null, fill(T.pick, { n: rec.got.length })), h("div", { class: "crate-gift-slots", role: "group", "aria-label": T.head }, rec.got.map((k, i) => h("button", { type: "button", class: i === sel ? "on" : "", "aria-pressed": String(i === sel), "aria-label": fill(T.slot, { n: i + 1, t: nameOf(rec, k) }), "data-k": "s" + i, onClick: () => { sel = i; say = ""; snd("click"); draw("s" + i); } }, pic(rec, k))))),
      h("p", { class: "crate-gift-say", role: "status" }, say || T.tip),
      h("div", { class: "crate-gift-kinds" }, TREATS.map(({ id: k }) => { const w = off(k); return h("button", { type: "button", class: (rec.got[sel] === k ? "in" : "") + (w ? " off" : ""), "aria-disabled": w ? "true" : null, "data-k": k, onClick: () => swap(k) }, pic(rec, k), h("span", null, h("b", null, nameOf(rec, k)), sub(k) ? h("small", null, sub(k)) : null)); })));
    if (focus) { const b = pick.querySelector(`[data-k="${focus}"]`); if (b) b.focus({ preventScroll: true }); }
  }
  function swap(k) {
    const rec = g.rec(); if (!rec) return; const was = rec.got[sel], r = g.swap(sel, k); say = "";
    if (r.ok) { snd("chime"); sel = (sel + 1) % rec.got.length; } else { snd("error"); say = r.why === "used" ? fill(T.used, { t: nameOf(rec, was) }) : r.why === "max" ? fill(T.max, { n: treatOf(k).cap(rec) }) : T.full; }
    draw(k);
  }
  draw(); return h("section", { class: "crate-gift", "aria-label": T.head }, who, sums, sums ? late : null, pick);
}
export function giftHome(P, boost) {
  if (!boost) return null; const done = crateGiftSeen(P, boost.id);
  return h("p", { class: "crate-tonight" + (done ? " done" : "") }, h("b", null, T.home), ...(done ? [h("span", null, T.done)] : [h("span", { class: "long" }, T.rule), h("span", { class: "tight" }, T.tight)]));
}
