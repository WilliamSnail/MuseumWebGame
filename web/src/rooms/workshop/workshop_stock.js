// ================================================================
//  手作坊的帽子庫存（決定 0231，樣子是翊文選的掛吊牌）：這頂手上有幾頂、每壹頂剩幾 %、造壹頂、挑這隻用哪壹頂、修。
//  總開關（NUM.hats.open）沒開、自由模式、不用記的帽子：hatStock 回 null，手作坊跟以前壹樣，走 workshop_hat.js 的 hatMat。
//  規則在 shared/social/hatcraft.js，吊牌和修好的鈕是共用零件 core/ui_hat.js，這裡只排版。
//    hatStock(name)      這頂的帳：{ rows 每壹頂, hand 手上的, use 這隻會用的那頂, can 手上夠做的, need 造壹頂要什麼（九頂是 null）, have }
//    stockCorner／stockMini   抽屜卡片的角上「3 頂」、圖下面的吊牌
//    stockBox(name, o)   說明卡中間那區。o.redraw：做了什麼以後重畫
//    makePlan(pick)      按「做」會怎樣：{ way: "use" 用手上的／"craft" 造壹頂並做／"no" 做不了, … }；沒有庫存的帽子回 null
//  看樣子：#workshop:hats（素材夠）、#workshop:hats0（沒有素材），後面加 :帽子名。
// ================================================================
import { NUM } from "../../../../shared/core/config.js";
import { canMake, describePepe, fromKey, isCapMat, isFree, unlockState } from "../../../../shared/core/logic.js";
import { craftHat, hatAfter, hatFor, hatHave, hatList, hatNeed, isUsedHat, mendHat } from "../../../../shared/social/hatcraft.js";
import { P, persist } from "../../core/ui_core.js";
import { UI, h, note, snd } from "../../core/ui_dom.js";
import { hatCost, hatMats, hatNoCloth, hatRows, hatTag } from "../../core/ui_hat.js";

const WORN_SHOW = 4; // 戴在頭上的只列磨到的，最多幾列（收藏多的人會有幾十頂）

export function hatStock(name) {
  if (!NUM.hats.open || isFree(P) || !isUsedHat(name) || unlockState(P, "帽子", name).state !== "open") return null;
  const rows = hatList(P, name), hand = rows.filter(r => !r.on), want = UI.wsHat && UI.wsHat.name === name ? UI.wsHat.id : 0, f = hatFor(P, name, want);
  return { name, cap: isCapMat(name), rows, hand, can: hand.filter(r => r.to !== null), use: f ? hand.find(r => r.id === f.id) || null : null, need: hatNeed(P, name), have: hatHave(P) };
}

export const stockCorner = s => (s.hand.length ? `${s.hand.length} 頂` : "沒有"); // 只算手上的：戴著的不能拿來做新的
// 圖下面：這隻會用的那頂不是滿的才掛吊牌；手上都不夠做，就掛最好的那頂
export function stockMini(s) {
  const best = s.use || s.hand[0], bad = s.cap ? 0 : s.hand.filter(r => r.d <= 0).length;
  return [best && best.d < 100 ? h("span", { class: "wb-tag" }, hatTag(best.d)) : null, bad && !(best && best.d <= 0) ? h("small", { class: "wb-bad wb-fixme" }, `${bad} 頂要修`) : null].filter(Boolean);
}

// 按「做」會怎樣。先在抄出來的那份試壹次，造完還是不能做（靈感不夠……）就不造，素材不會白花
export function makePlan(pick) {
  const s = hatStock(pick.帽子);
  if (!s) return null;
  if (s.use) return { way: "use", s, id: s.use.id, from: s.use.d, to: s.use.to };
  if (s.need && s.need.ok) {
    const Q = Object.assign({}, P, { hats: structuredClone(P.hats), limited: Object.assign({}, P.limited, { stock: Object.assign({}, P.limited.stock) }), story: Object.assign({}, P.story, { bag: Object.assign({}, P.story.bag) }) });
    craftHat(Q, pick.帽子);
    return { way: "craft", s, can: canMake(Q, pick), from: 100, to: hatAfter(100) };
  }
  return { way: "no", s, why: s.hand.length ? `手上的都不到 ${NUM.hats.make}%${s.cap ? "" : "，先修好"}` : s.cap ? "手上沒有這頂" : "沒有這頂，帽布不夠造" };
}
export const craftFor = name => { const r = craftHat(P, name); if (r.ok) UI.wsHat = { name, id: r.id }; return r; };

const whoIs = key => (P.pepes[key] && P.pepes[key].nm) || describePepe(fromKey(key)).title;

export function stockBox(name, o) {
  const s = hatStock(name);
  if (!s) return null;
  const hand = s.hand.length, worn = s.rows.length - hand, c = s.need;
  const count = !s.rows.length ? "手上沒有這頂" : `手上 ${hand} 頂` + (worn ? `，戴著 ${worn} 頂` : "");
  const craft = () => { const r = craftFor(name); if (!r.ok) { snd("error"); note(r.reason, "bad"); return; } snd("unlock"); note(`造好了：手上多壹頂「${name}」`, "good"); persist(); o.redraw(); };
  const make = c && [h("button", { type: "button", class: "wb-craft" + (s.use ? " more" : ""), disabled: !c.ok, onClick: craft }, h("b", null, s.rows.length ? "再造壹頂" : "造壹頂"), hatCost(c.cloth, c.clasp)),
    c.swap ? h("p", { class: "hatnote" }, `帽扣不夠，用帽布 ${NUM.hats.claspCloth * c.swap} 抵。`) : null, c.ok ? null : hatNoCloth()];
  // 剩的 % 壹樣就不用挑
  const pcts = s.can.filter((r, i, a) => a.findIndex(x => x.d === r.d) === i);
  const choose = pcts.length < 2 ? null : h("div", { class: "wb-use", role: "group", "aria-label": "這隻用哪壹頂" }, h("span", null, "這隻用哪壹頂"), pcts.map(r => {
    const on = s.use && s.use.d === r.d;
    return h("button", { type: "button", class: on ? "on" : "", "aria-pressed": String(!!on), onClick: () => { UI.wsHat = { name, id: r.id }; snd("click"); o.redraw(); } }, hatTag(r.d, { short: true }), h("small", null, r.to ? `做完剩 ${r.to}%` : "做完就壞了"));
  }));
  const fix = (r, pay) => { const x = mendHat(P, r.id, r.on, pay === "button" ? "clasp" : "cloth"); if (!x.ok) { snd("error"); note(x.reason, "bad"); return; } snd("unlock"); note(`「${name}」修好了：${x.from}% → 100%`, "good"); persist(); o.redraw(); };
  const hurt = s.rows.filter(r => r.on && r.d < 100).sort((a, b) => a.d - b.d), show = s.hand.concat(hurt.slice(0, WORN_SHOW)), more = hurt.length - WORN_SHOW;
  return h("div", { class: "wb-stock" }, h("p", { class: "wb-sh" }, h("b", null, count), s.cap ? null : hatMats({ cloth: s.have.cloth, button: s.have.clasp })), choose, make,
    show.length ? hatRows(show.map(r => ({ name, pct: r.d, who: r.on ? whoIs(r.on) : null, noFix: r.never ? "都壞了才能再拿" : null, onFix: pay => fix(r, pay) })), { cloth: s.have.cloth, button: s.have.clasp, cost: NUM.hats.mend, make: NUM.hats.make }) : null,
    more > 0 ? h("p", { class: "hatnote" }, `還有 ${more} 頂戴在頭上的也磨到了。`) : null);
}
