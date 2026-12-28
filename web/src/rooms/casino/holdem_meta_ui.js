// ================================================================
//  元宇宙眼鏡的畫面（翊文 12-28；決定 0288）。規則在 shared/casino/holdem_meta.js，這裡只畫。
//  讀 view.hi 的 have.meta { left, fee }、why.meta、meta（答案）、metaOops，和座位的 lit。樣式在 holdem_meta.css（前綴 hdm-）。
//    metaSlot(st, v)   道具列「後悔」那壹格現在是不是放元宇宙（打牌中、還沒蓋牌）
//    metaCard(st, v, act)  按了那壹格的小卡：問勝算、看習慣兩顆鈕
//    metaDecor(st, v, by)  座位上：戴著的人名牌發亮、我的小助理、看到的習慣卡
//  畫面上不能有任何看得出「這次講錯」的東西：伺服器也沒有給。
// ================================================================
import { casNum } from "../../../../shared/casino/core.js";
import { HD_META } from "../../../../shared/casino/holdem_items_say.js";
import { btn, h, icon } from "../../core/ui_dom.js";
import { itemTurn } from "./holdem_item_fx.js";

const mine = v => v.seats.find(s => s.me);
export function metaSlot(v) {
  const me = mine(v);
  return !!(v.hi && v.hi.have && v.hi.have.meta && v.phase === "play" && me && me.st !== "fold" && me.st !== "idle");
}
const money = n => (n % 10000 === 0 ? `${casNum(n / 10000)} 萬` : casNum(n));

export function metaCard(st, v, act) {
  const hi = v.hi, m = hi.have.meta, why = hi.why.meta;
  return h("div", { class: "hdi-card hdm-card", role: "dialog", "aria-label": "元宇宙眼鏡" },
    itemTurn("meta"),
    h("p", { class: "hdi-head" }, h("b", null, "元宇宙眼鏡"), h("small", null, "加州舊金山元宇宙製造"), h("button", { type: "button", class: "hdi-x", "aria-label": "收起來", onClick: () => act.item(null) }, "✕")),
    h("div", { class: "hdi-say" }, ["講勝算，偶爾會講錯；或看對手今晚的習慣。", "問了，這手的名牌會發光，全桌看得到。"].map(t => h("span", null, t))),
    h("p", { class: "hdm-fee" }, `這次收 ${money(m.fee)}・今天剩 ${m.left} 次`),
    why ? h("div", { class: "hdi-go hdm-go" }, btn(why.replace(/。$/, ""), () => {}, "small", { disabled: true }))
      : h("div", { class: "hdi-go hdm-go" }, btn([icon("dice"), "問勝算"], () => act.use("meta"), "small primary", { disabled: st.busy ? true : null }),
        btn([icon("users"), "看習慣"], () => act.use("meta-habit"), "small primary", { disabled: st.busy ? true : null })));
}

// 小助理那兩行：同壹手、同壹個答案永遠挑同壹句（重畫不會換）
const botSay = (v, pct) => { const L = HD_META.say[pct < 34 ? "low" : pct > 66 ? "high" : "mid"]; return L[(v.hand + pct) % L.length]; };
// 手機：先整塊蓋住自己的名牌，過 4 秒縮成壹行，露出籌碼，留到這手打完
const MINI = 4000;
// 問過以後又翻了新的牌：這個勝算是舊的，寫是哪時候的、變淡。open＝問的時候桌上幾張公共牌（沒給就照舊寫）
const WHEN = { 0: "發牌時", 3: "翻牌時", 4: "轉牌時" };
function botEl(st, v, a) {
  if (!st.botAt || st.botAt.hand !== v.hand) st.botAt = { hand: v.hand, t: Date.now() };
  const left = MINI - (Date.now() - st.botAt.t), old = (v.board || []).length > a.open ? WHEN[a.open] : "";
  const el = h("div", { class: "hdm-say" + (old ? " old" : "") + (left <= 0 ? " mini" : ""), role: "status" }, h("i", { class: "hdm-bot", "aria-hidden": "true" }, h("span"), h("span"), h("span")), h("p", null, h("b", null, `${old || "勝算"} ${a.pct}%`), h("small", null, botSay(v, a.pct))));
  if (left > 0) setTimeout(() => el.classList.add("mini"), left);
  return el;
}

const RAISE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="8" cy="9" rx="5" ry="2.2"/><path d="M3 9v8c0 1.2 2.2 2.2 5 2.2s5-1 5-2.2V9M3 13c0 1.2 2.2 2.2 5 2.2s5-1 5-2.2M18.5 19V5M15.5 8l3-3 3 3"/></svg>'; // 籌碼加箭頭，跟加注鈕像
function habitEl(st, a, seat, act) {
  const face = seat && seat.querySelector(".seats-face"), stat = (name, n, unit, label) => h("div", null, name === "raise" ? h("span", { class: "hdm-ico", html: RAISE }) : icon(name), h("b", null, `${n} ${unit}`), h("small", null, label));
  return h("div", { class: "hdm-hab", role: "dialog", "aria-label": `${a.nick} 今晚的習慣` },
    h("p", { class: "hdm-hd" }, face ? face.cloneNode(true) : null, h("b", null, a.nick), h("small", null, "今晚在這桌"), h("button", { type: "button", class: "hdi-x", "aria-label": "收起來", onClick: () => act.redrawClose() }, "✕")),
    h("div", { class: "hdm-row" }, stat("cards", a.hands, "手", "打了"), stat("raise", a.raises, "次", "加注"), stat("eye", a.caught, "次", "詐唬被抓到")));
}
// 電腦：習慣卡貼著他的名牌（下面往下 33px，樣圖）；那裡會蓋到公共牌、底池、自己的牌就換旁邊、換角落。手機固定在最上面（CSS）。畫完才量得到位置
const CORE = ".hd-board > *, .hd-pot > *, .seats-seat.at-me .cas-card, .seats-seat.at-me .seats-plate", SOFT = ".seats-plate, .seats-state, .seats-cards .cas-card, .blackjack-spot";
const placeHab = (card, seat) => requestAnimationFrame(() => {
  if (innerWidth <= 760 || !card.isConnected || !seat) return;
  const host = card.offsetParent, p = seat.querySelector(".seats-plate"); if (!host || !p) return;
  const H = host.getBoundingClientRect(), r = p.getBoundingClientRect(), w = card.offsetWidth, hgt = card.offsetHeight;
  const rects = q => [...host.querySelectorAll(q)].filter(e => !card.contains(e)).map(e => e.getBoundingClientRect()), core = rects(CORE), soft = rects(SOFT);
  const hit = (x, y, b) => Math.max(0, Math.min(x + w, b.right) - Math.max(x, b.left)) * Math.max(0, Math.min(y + hgt, b.bottom) - Math.max(y, b.top));
  const clampX = x => Math.max(H.left + 6, Math.min(H.right - w - 6, x)), clampY = y => Math.max(H.top + 6, Math.min(H.bottom - hgt - 6, y));
  const spots = [[r.left + r.width / 2 - w / 2, r.bottom + 33], [r.left - w - 12, r.top], [r.right + 12, r.top], [r.left + r.width / 2 - w / 2, r.top - hgt - 12]];
  for (const x of [H.left + 6, H.left + H.width * 0.2, H.right - w - 6, H.right - w - H.width * 0.14]) for (const y of [H.top + 6, H.top + H.height * 0.3, H.top + H.height * 0.55]) spots.push([x, y]);
  let best = null;
  for (const [x0, y0] of spots) { const x = clampX(x0), y = clampY(y0), score = core.reduce((n, b) => n + hit(x, y, b) * 50, 0) + soft.reduce((n, b) => n + hit(x, y, b), 0) + Math.hypot(x - r.left, y - r.bottom); if (!best || score < best.score) best = { x, y, score }; }
  card.style.left = best.x - H.left + "px"; card.style.top = best.y - H.top + "px";
});

// 回傳要放在桌子上的東西（習慣卡）；名牌和小助理直接掛上去
export function metaDecor(st, v, by, act) {
  for (const s of v.seats) {
    const el = s.lit && by.get(s.uid), plate = el && el.querySelector(".seats-plate"); if (!plate) continue;
    el.classList.add("hdm-lit");
    plate.append(h("i", { class: "hdm-worn", role: "img", "aria-label": "戴著元宇宙眼鏡" }, h("img", { src: `${import.meta.env.BASE_URL}casino/desk-meta-on.webp`, alt: "" })));
  }
  const a = v.hi.meta, me = mine(v); if (!a || v.phase !== "play" || !me) return null;
  if (a.k === "odds") { const el = by.get(me.uid); if (el) { el.classList.add("hdm-asked"); el.querySelector(".seats-plate").append(botEl(st, v, a)); } return null; }
  if (st.metaClosed === v.hand) return null;
  const seat = by.get(a.to), card = habitEl(st, a, seat, { redrawClose: () => { st.metaClosed = v.hand; act.redraw(); } });
  placeHab(card, seat);
  return card;
}
