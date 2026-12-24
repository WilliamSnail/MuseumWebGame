// ================================================================
//  手作坊的帽子庫存（決定 0231，樣子是翊文選的掛吊牌）：這頂手上有幾頂、每壹頂剩幾 %、造壹頂、挑這隻用哪壹頂、修。
//  總開關（NUM.hats.open）沒開、自由模式、不用記的帽子：hatStock 回 null，手作坊跟以前壹樣，走 workshop_hat.js 的 hatMat。
//  規則在 shared/social/hatcraft.js，吊牌和修好的鈕是共用零件 core/ui_hat.js，這裡只排版。
//    hatStock(name)      這頂的帳：{ rows 每壹頂, hand 手上的, use 這隻會用的那頂, can 手上夠做的, need 造壹頂要什麼（九頂是 null）, have }
//    stockCorner／stockMini   抽屜卡片的角上「3 頂」、圖下面的吊牌
//    stockBox(name, o)   說明卡中間那區。o.redraw：做了什麼以後重畫
//    giftBox(name, o)    還沒解開、但是有的（別人送的）：只能修；giftMini 是格子上的「1 頂要修」
//    makePlan(pick)      按「做」會怎樣：{ way: "use" 用手上的／"fix" 修好並做／"craft" 造壹頂並做／"no" 做不了, … }；沒有庫存的帽子回 null
//  沒有可以用的，路照好走的排：修好手上的 → 從佩佩頭上拿下來 → 造壹頂；都不行就寫還差幾塊、去哪裡拿，鈕按下去真的會到。
//  看樣子：#workshop:hats（素材夠）、#workshop:hats0（沒有素材），後面加 :帽子名。
// ================================================================
import { NUM } from "../../../../shared/core/config.js";
import { canMake, describePepe, fromKey, isCapMat, isFree, unlockState } from "../../../../shared/core/logic.js";
import { craftHat, hatAfter, hatFor, hatHave, hatList, hatMendCost, hatNeed, isUsedHat, mendHat } from "../../../../shared/social/hatcraft.js";
import { P, go, openPanel, persist } from "../../core/ui_core.js";
import { UI, h, note, snd } from "../../core/ui_dom.js";
import { hatCost, hatMats, hatOnce, hatRows, hatTag } from "../../core/ui_hat.js";
import { canTakeOff, takeOff } from "../../panels/ui_hatswap.js";

const LEND_SHOW = 3; // 手上沒有可以用的：列幾頂可以從頭上拿下來的
const WORN_SHOW = 4; // 戴在頭上的只列磨到的，最多幾列（收藏多的人會有幾十頂）

const canUse = r => r.to !== null || !!(r.again && r.again.ok); // 九頂剩不到壹半：花帽布還能做最後壹隻（again，規則二）
export function hatStock(name) {
  if (!NUM.hats.open || isFree(P) || !isUsedHat(name) || unlockState(P, "帽子", name).state !== "open") return null;
  const rows = hatList(P, name), hand = rows.filter(r => !r.on), want = UI.wsHat && UI.wsHat.name === name ? UI.wsHat.id : 0, f = hatFor(P, name, want);
  return { name, cap: isCapMat(name), rows, hand, can: hand.filter(canUse), use: f ? hand.find(r => r.id === f.id) || null : null, need: hatNeed(P, name), have: hatHave(P) };
}

// 還沒解開、但是有的（別人送的佩佩戴著、從牠頭上拿下來的）：不能造、不能拿來做，磨到的照樣能修。沒有這種的回 null
export function giftBox(name, o) {
  if (!NUM.hats.open || isFree(P) || !isUsedHat(name) || hatStock(name)) return null;
  const rows = hatList(P, name), hand = rows.filter(r => !r.on).length, have = hatHave(P), hurt = rows.filter(r => r.d < 100).sort((a, b) => a.d - b.d), more = hurt.length - WORN_SHOW;
  if (!rows.length) return null;
  return h("div", { class: "wb-stock" }, h("p", { class: "wb-sh" }, h("b", null, [hand ? `手上 ${hand} 頂` : "", rows.length > hand ? `戴著 ${rows.length - hand} 頂` : ""].filter(Boolean).join("，")), isCapMat(name) ? null : hatMats({ cloth: have.cloth, button: have.clasp })),
    h("p", { class: "hatnote" }, "還沒解鎖，不能拿來做新的。" + (isCapMat(name) ? "" : "磨到的可以修。")),
    hurt.length ? hatRows(hurt.slice(0, WORN_SHOW).map(r => ({ name, pct: r.d, last: r.last, who: r.on ? whoIs(r.on) : null, noFix: r.never ? "不能修" : null, onFix: pay => fixRow(name, r, pay, o) })), { cloth: have.cloth, button: have.clasp, cost: NUM.hats.mend, make: NUM.hats.make }) : null,
    more > 0 ? h("p", { class: "hatnote" }, `還有 ${more} 頂也磨到了。`) : null);
}
// 格子上：鎖著、但是有壹頂戴到壞了的，寫「1 頂要修」。不寫的話不會有人點開鎖著的格子
export const giftMini = name => { const n = !NUM.hats.open || isFree(P) || !isUsedHat(name) || isCapMat(name) || hatStock(name) ? 0 : hatList(P, name).filter(r => r.d <= 0).length; return n ? h("small", { class: "wb-bad wb-fixme" }, h("span", null, `${n} 頂`), "要修") : null; };
function fixRow(name, r, pay, o) { const x = mendHat(P, r.id, r.on, pay === "button" ? "clasp" : "cloth"); if (!x.ok) { snd("error"); note(x.reason, "bad"); return; } snd("unlock"); note(`「${name}」修好了：${x.from}% → 100%`, "good"); persist(); o.redraw(); }

export const stockCorner = s => (s.hand.length ? `${s.hand.length} 頂` : "沒有"); // 只算手上的：戴著的不能拿來做新的
// 圖下面：這隻會用的那頂不是滿的才掛吊牌；手上都不夠做，就掛最好的那頂
export function stockMini(s) {
  const best = s.use || s.hand[0], bad = s.cap ? 0 : s.hand.filter(r => r.d <= 0).length;
  return [best && best.d < 100 ? h("span", { class: "wb-tag" }, hatTag(best.d, { last: best.last, tiny: true })) : null, bad && !(best && best.d <= 0) ? h("small", { class: "wb-bad wb-fixme" }, h("span", null, `${bad} 頂`), "要修") : null].filter(Boolean);
}

// 按「做」會怎樣。先在抄出來的那份試壹次，造完還是不能做（靈感不夠……）就不造，素材不會白花
export function makePlan(pick) {
  const s = hatStock(pick.帽子);
  if (!s) return null;
  if (s.use && s.use.again) return { way: "use", s, id: s.use.id, from: s.use.d, to: 0, last: true, cloth: s.use.again.cloth };
  if (s.use) return { way: "use", s, id: s.use.id, from: s.use.d, to: s.use.to };
  const once = s.hand.find(r => r.again); // 還能做最後壹隻，只差帽布
  const bad = mendable(s), by = bad && payBy(), to = hatAfter(100);
  if (by) { const Q = trial(); mendHat(Q, bad.id, null, by); return { way: "fix", s, id: bad.id, by, can: canMake(Q, pick), was: bad.d, from: 100, to }; }
  if (s.need && s.need.ok) { const Q = trial(); craftHat(Q, pick.帽子); return { way: "craft", s, can: canMake(Q, pick), from: 100, to }; }
  if (lendable(s).length) return { way: "no", s, why: "手上沒有可以用的，先從佩佩頭上拿" };
  return { way: "no", s, why: once ? `再做壹隻還差帽布 ${once.again.cloth - s.have.cloth}` : s.cap ? (s.hand.some(r => r.last) ? "剩最後壹次的不能拿來做" : s.hand.length ? `手上的都不到 ${NUM.hats.make}%` : "手上沒有這頂") : bad ? `修好還差帽布 ${hatMendCost(P).cloth.short}` : `造壹頂還差帽布 ${s.need.cloth - s.have.cloth}` };
}
const trial = () => Object.assign({}, P, { hats: structuredClone(P.hats), limited: Object.assign({}, P.limited, { stock: Object.assign({}, P.limited.stock) }), story: Object.assign({}, P.story, { bag: Object.assign({}, P.story.bag) }) });
const mendable = s => (s.cap ? null : s.hand.filter(r => r.to === null)[0] || null); // 手上磨到不能做的，剩最多的那頂
// 戴在頭上、夠做壹隻、現在拿得下來的，最完整的先
function lendable(s) {
  const out = [];
  for (const r of s.rows.filter(x => x.on && x.to !== null).sort((a, b) => b.d - a.d)) { if (canTakeOff(r.on, r.id)) out.push(r); if (out.length >= LEND_SHOW) break; }
  return out;
}
const payBy = () => { const c = hatMendCost(P); return c.cloth.ok ? "cloth" : c.clasp.ok ? "clasp" : ""; }; // 平常用帽布；帽布沒了才用帽扣，鈕上會寫清楚
// 按「做」的時候先把帽子準備好（造或修），記住這隻要用的是這頂
export function readyHat(plan, name) {
  const r = plan.way === "craft" ? craftHat(P, name) : mendHat(P, plan.id, null, plan.by);
  if (r.ok) UI.wsHat = { name, id: r.id };
  return r;
}

// 素材不夠：還差幾塊、去哪裡拿，兩顆鈕直接帶過去（簽到和每日任務都在「任務」那張）
const wayOut = (what, short) => h("div", { class: "wb-way" }, h("p", null, what + "還差帽布 ", h("b", null, String(short)), "，這兩個地方拿得到："),
  h("button", { type: "button", onClick: () => { snd("click"); openPanel("today"); } }, h("b", null, "簽到、任務"), h("small", null, "打開任務板")),
  h("button", { type: "button", onClick: () => { snd("click"); go("crate", {}, { action: false }); } }, h("b", null, "地下收藏庫"), h("small", null, "走贏壹趟")));

const whoIs = key => (P.pepes[key] && P.pepes[key].nm) || describePepe(fromKey(key)).title;

export function stockBox(name, o) {
  const s = hatStock(name);
  if (!s) return null;
  const hand = s.hand.length, worn = s.rows.length - hand, c = s.need;
  const count = !s.rows.length ? "手上沒有這頂" : `手上 ${hand} 頂` + (worn ? `，戴著 ${worn} 頂` : "");
  const craft = () => { const r = readyHat({ way: "craft" }, name); if (!r.ok) { snd("error"); note(r.reason, "bad"); return; } snd("unlock"); note(`造好了：手上多壹頂「${name}」`, "good"); persist(); o.redraw(); };
  const bad = !s.use && mendable(s), first = bad && payBy(); // 沒有可以用的、手上有磨壞的：修的那排放最上面（修比造便宜）
  const make = c && [h("button", { type: "button", class: "wb-craft" + (s.use ? " more" : ""), disabled: !c.ok, onClick: craft }, h("b", null, s.rows.length ? "再造壹頂" : "造壹頂"), hatCost(c.cloth, c.clasp)),
    c.swap ? h("p", { class: "hatnote" }, `帽扣不夠：多用帽布 ${NUM.hats.claspCloth * c.swap}，共 ${c.cloth}。`) : null, c.ok || s.use ? null : bad ? h("p", { class: "hatnote" }, `造壹頂還差帽布 ${c.cloth - s.have.cloth}。`) : wayOut("造壹頂", c.cloth - s.have.cloth)];
  // 九頂：剩不到壹半的那頂，先說做完只能再用壹次；帽布不夠，寫還差幾塊
  const ag = s.use ? (s.use.again ? s.use : null) : s.hand.find(r => r.again), once = ag ? [hatOnce({ pct: ag.d, cost: ag.again.cloth, cloth: Math.max(s.have.cloth, ag.again.cloth) }), ag.again.ok ? null : wayOut("再做壹隻", ag.again.cloth - s.have.cloth)] : null;
  // 剩的 % 壹樣就不用挑
  const pcts = s.can.filter((r, i, a) => a.findIndex(x => x.d === r.d) === i);
  const choose = pcts.length < 2 ? null : h("div", { class: "wb-use", role: "group", "aria-label": "這隻用哪壹頂" }, h("span", null, "這隻用哪壹頂"), pcts.map(r => {
    const on = s.use && s.use.d === r.d;
    return h("button", { type: "button", class: on ? "on" : "", "aria-pressed": String(!!on), onClick: () => { UI.wsHat = { name, id: r.id }; snd("click"); o.redraw(); } }, hatTag(r.d, { short: true }), h("small", null, r.again ? `帽布 ${r.again.cloth}，做完剩最後壹次` : r.to ? `做完剩 ${r.to}%` : "做完就壞了"));
  }));
  const lend = s.use ? [] : lendable(s), lendBox = lend.length ? h("div", { class: "wb-lend" }, h("p", null, "從佩佩頭上拿下來，就能用："), hatRows(lend.map(r => ({ name, pct: r.d, who: whoIs(r.on), noFix: "", onOff: () => takeOff(r.on, r.id, o.redraw) })), { cloth: 0, button: 0, plain: true })) : null;
  const hurt = s.rows.filter(r => r.on && r.d < 100 && !lend.includes(r)).sort((a, b) => a.d - b.d), show = s.hand.concat(hurt.slice(0, WORN_SHOW)), more = hurt.length - WORN_SHOW;
  const list = show.length ? hatRows(show.map(r => ({ name, pct: r.d, last: r.last, again: r.again ? r.again.cloth : 0, who: r.on ? whoIs(r.on) : null, noFix: r.never ? "都壞了才能再拿" : null, onFix: pay => fixRow(name, r, pay, o) })), { cloth: s.have.cloth, button: s.have.clasp, cost: NUM.hats.mend, make: NUM.hats.make }) : null;
  return h("div", { class: "wb-stock" }, h("p", { class: "wb-sh" }, h("b", null, count), s.cap && !s.hand.some(r => r.again) ? null : hatMats({ cloth: s.have.cloth, button: s.have.clasp })), choose, once, bad ? [list, first ? null : wayOut("修好", hatMendCost(P).cloth.short), lendBox, make] : [lendBox, make, list],
    more > 0 ? h("p", { class: "hatnote" }, `還有 ${more} 頂戴在頭上的也磨到了。`) : null);
}
