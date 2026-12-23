// ================================================================
//  21 點的牌桌（12-23 整個重造，翊文：「21點牌桌可以整個重造嗎」）：壹張半圓賭桌。
//    上面莊家（頭像、壹句話、牌、點數）、中間桌布印的賠率和結果章、下面你（下注圈疊籌碼、牌、點數）、最下面木頭桌緣（下注或要牌停牌，高度固定，畫面不跳）
//  只畫畫面，不算規則、不碰伺服器：資料和動作由 ui_casino.js 的 bjPane 傳進來。牌和籌碼的立體演出在 casino_cards_3d.js。
//  樣式在 css/rooms/casino/blackjack.css（前綴 blackjack-）。
// ================================================================
import { NUM } from "../../../../shared/core/config.js";
import { casNum } from "../../../../shared/casino/core.js";
import { CAS_TEXT, CAS_TIPS } from "../../../../shared/casino/text.js";
import { tipOn } from "../../core/ui_tip.js";
import { btn, h } from "../../core/ui_dom.js";
import { casSfx } from "../../fx/casino_sfx.js";
import { chipFly } from "./ui_casino_felt.js";

export const CHIPS = [[10, 5], [100, 0], [1000, 1], [10000, 2], [100000, 3], [1000000, 4]]; // [面額, 第幾色]；顏色在 blackjack.css 的 .blackjack-chip.c0～c5
const MAX_DISC = 7;
// 這筆注疊成哪幾枚（大的在下面，最多 7 枚，只是好看，金額看旁邊的字）
export function chipStack(n) {
  const out = []; let left = Math.max(0, Math.floor(n) || 0);
  for (let i = CHIPS.length - 1; i >= 0; i--) { const [v, c] = CHIPS[i]; while (left >= v && out.length < MAX_DISC) { out.push(c); left -= v; } }
  return out;
}
// 下注圈：set(n) 換金額（不重畫整張桌子，下注欄打字時也叫它）
export function betSpot(n, note) {
  const pile = h("span", { class: "blackjack-pile", "aria-hidden": "true" }), text = h("b"), el = h("div", { class: "blackjack-spot" }, h("span", { class: "blackjack-ring" }, pile), text, note ? h("small", null, note) : null);
  const set = v => { pile.replaceChildren(...chipStack(v).map((c, i, a) => h("i", { class: "blackjack-disc c" + c, style: `--i:${i};--of:${a.length - 1}` }))); text.textContent = v > 0 ? casNum(v) : "還沒下注"; el.classList.toggle("empty", !(v > 0)); };
  set(n); return { el, set, pile };
}
// 點數的圓牌：n 是 null 就留著空位（發牌中，位子不會跳）
export const scoreTag = (n, label, cls) => h("div", { class: "blackjack-score" + (n == null ? " none" : "") + (cls ? " " + cls : ""), "aria-hidden": n == null ? "true" : null }, h("b", null, n == null ? "" : String(n)), h("small", null, n == null ? "" : label));
// 桌布上印的字：弧形的賠率。只是印在桌上的，規則全文在「怎麼玩」
const PRINT = `<svg viewBox="0 0 600 78" aria-hidden="true"><defs><path id="blackjack-arc-a" d="M30 8 Q300 52 570 8"/><path id="blackjack-arc-b" d="M20 32 Q300 80 580 32"/></defs><path d="M20 46 Q300 98 580 46" fill="none" stroke="currentColor" stroke-width="1.2" opacity=".55"/><text class="a"><textPath href="#blackjack-arc-a" startOffset="50%" text-anchor="middle">黑傑克賠 3：2</textPath></text><text class="b"><textPath href="#blackjack-arc-b" startOffset="50%" text-anchor="middle">莊家 16 點以下要牌　五張沒爆賠 2：1</textPath></text></svg>`;
const print = () => { const p = h("div", { class: "blackjack-print" }); p.innerHTML = PRINT; return p; };
// 莊家的籌碼：三疊從側面看的籌碼（[左右, 幾枚, 顏色]）
const RACK = [[15, 5, "#2B5FA8"], [61, 4, "#2E7D4A"], [38, 7, "#B32D2D"]].map(([x, n, c]) => Array.from({ length: n }, (_, i) => { const y = 45 - i * 5; return `<path d="M${x - 14} ${y - 5}v5a14 5 0 0 0 28 0v-5z" fill="${c}" stroke="#0006" stroke-width=".8"/><path d="M${x - 3} ${y - .2}v5h6v-5zM${x - 12} ${y - 2.6}v4.6l3.500 1.700v-4.800zM${x + 12} ${y - 2.6}v4.6l-3.500 1.700v-4.800z" fill="#FFF7E3"/>` + (i === n - 1 ? `<ellipse cx="${x}" cy="${y - 5}" rx="14" ry="5" fill="${c}" stroke="#FFF7E3" stroke-width="1.600"/><ellipse cx="${x}" cy="${y - 5}" rx="7.500" ry="2.500" fill="#FFFFFF59"/>` : ""); }).join("")).join("");
const rack = () => { const p = h("span", { class: "blackjack-rack", "aria-hidden": "true" }); p.innerHTML = `<svg viewBox="0 0 76 52">${RACK}</svg>`; return p; };
const slots = () => h("div", { class: "cas-hand blackjack-slots", "aria-hidden": "true" }, h("span"), h("span"));

// d：{ house 莊家有多少（字）, broke, say 荷官最新壹句, onSaid, dealer:{hand,n,score}, you:{hand,n,score}, spot, banner, rail, warn }；hand 是 null 就畫兩個空的牌位
export function blackjackTable(d) {
  const seat = (who, label, s, left) => h("div", { class: "blackjack-seat bj-seat " + who, role: "group", "aria-label": label }, h("div", { class: "blackjack-left" }, left), h("div", { class: "blackjack-hand", style: `--n:${Math.max(2, s.n || 0)}` }, s.hand || slots()), s.score);
  return h("div", { class: "blackjack" },
    h("div", { class: "blackjack-felt" },
      h("div", { class: "blackjack-dealer" }, h("img", { class: "blackjack-face", src: "/tasks/giver-yuga.webp", alt: "", width: 48, height: 48 }),
        h("button", { type: "button", class: "blackjack-say", title: "看說過的話", onClick: d.onSaid }, h("b", null, CAS_TEXT.dealer), h("span", { role: "status" }, d.say || "下注，荷官就發牌。"), h("i", { "aria-hidden": "true" }, "›"))),
      h("div", { class: "blackjack-shoe", "aria-hidden": "true" }, h("i")),
      seat("dealer", "莊家", d.dealer, h("div", { class: "blackjack-tray" + (d.broke ? " broke" : "") }, rack(), h("small", null, "莊家籌碼"), h("b", null, d.house))),
      h("div", { class: "blackjack-mid" }, print(), d.banner || null),
      seat("me", "你", d.you, d.spot),
      d.warn ? h("p", { class: "cas-warn", role: "note" }, d.warn) : null),
    h("div", { class: "blackjack-rail" }, d.rail));
}
// 打牌的兩顆按鍵：要牌（兩張牌加壹個加號）、停牌（張開的手）
const HIT = '<rect x="3" y="7" width="12" height="17" rx="2" transform="rotate(-12 9 15)" opacity=".6"/><rect x="11" y="5" width="13" height="18" rx="2"/><path d="M17.500 9.500v9M13 14h9" stroke="var(--key)" stroke-width="2.600" stroke-linecap="round"/>';
const STAND = '<path d="M9 15V7a1.700 1.700 0 0 1 3.400 0v5V4.500a1.700 1.700 0 0 1 3.400 0V12V5.500a1.700 1.700 0 0 1 3.400 0V13V8.500a1.700 1.700 0 0 1 3.400 0V18c0 5-3 8-7.500 8-4 0-5.800-2-7.600-5l-3-5.200a1.700 1.700 0 0 1 2.900-1.800z"/>';
const sign = d => { const s = h("span", { class: "blackjack-sign", "aria-hidden": "true" }); s.innerHTML = `<svg viewBox="0 0 28 28" fill="currentColor">${d}</svg>`; return s; };
export function actKeys(busy, onHit, onStand) {
  const key = (cls, d, label, go) => btn([sign(d), label], go, "big " + cls, { disabled: busy ? true : null });
  return h("div", { class: "blackjack-acts" }, key("hit", HIT, "要牌", onHit), key("stand", STAND, "停牌", onStand));
}
// 桌緣的籌碼：點壹下，籌碼飛進下注圈
export function chipTray(list, chips, busy, onPick, onAll) {
  const one = (label, cls, off, aria, go) => { const b = h("button", { type: "button", class: "blackjack-chip " + cls, disabled: busy || off ? true : null, "aria-label": aria }, h("span", null, label)); b.addEventListener("click", () => { go(); chipFly(b, +cls.slice(1)); }); return b; };
  return h("div", { class: "blackjack-chips" }, list.map(n => one(casNum(n), "c" + CHIPS.find(x => x[0] === n)[1], n > chips, "加注 " + casNum(n), () => onPick(n))), one("全下", "c4", chips <= 0, "全下", onAll));
}
// 整條下注列（單人、同桌共用）：籌碼點壹下加注，也可以自己打數字。o：{ chips 手上有多少, busy, text 上次打的字, spot 桌上的下注圈, verb 按鈕的字, onText, onGo }
export const betOf = t => Math.floor(Number(String(t == null ? "" : t).replace(/[,，\s]/g, ""))) || 0;
export function betRail(o) {
  const max = Math.min(o.chips, NUM.casino.maxBet), input = h("input", { class: "t-input bj-amt", id: "casBet", type: "text", inputmode: "numeric", autocomplete: "off", maxlength: "24", "aria-label": "下注的籌碼", placeholder: "下注金額" });
  input.value = o.text; const cur = () => betOf(input.value);
  input.addEventListener("input", () => { o.onText(input.value); o.spot.set(cur()); });
  const set = n => { input.value = n > 0 ? String(n) : ""; o.onText(input.value); o.spot.set(n); }, go = () => { o.onText(input.value); o.onGo(input.value); };
  input.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); go(); } });
  const list = [100, 1000, 10000, 100000].filter(n => n >= NUM.casino.minBet && n <= NUM.casino.maxBet);
  return [chipTray(list, o.chips, o.busy, n => { set(Math.min(max, cur() + n)); casSfx("bet"); }, () => { set(max); casSfx("bet"); }),
    tipOn(h("div", { class: "blackjack-go" }, input, btn("清掉", () => set(0), "small ghost"), btn(o.verb, go, "primary big bj-deal", { disabled: o.busy ? true : null })), CAS_TIPS.bjbet),
    h("p", { class: "blackjack-tip limit" }, `最少 ${casNum(NUM.casino.minBet)}，最多 ${casNum(NUM.casino.maxBet)}。荷官會挑剔你打的字。`)];
}
