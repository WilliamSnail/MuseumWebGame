// ================================================================
//  德州「賭神版」的畫面（翊文 12-26；決定 0272）。規則在 shared/casino/holdem_items.js，這裡只畫和送出，不判斷能不能用。
//  畫面讀 view.ed（"god"＝賭神版）和 view.hi（hiView 給的：pub 全桌看得到的事、west、have 剩幾個、why 不能用的原因、seen 我看到的牌、rest 沒發出來的牌）。
//  送出一律 { act: "item", pid, item, to, idx, hand }。st.item ＝打開著小卡的那樣；st.pick ＝正在桌上選（看誰、換哪張）。
//  傳統版（沒有 view.ed）這支什麼都不加。樣式在 holdem.css（前綴 hdi-）。
// ================================================================
import { CAS_RANKS, CAS_SUITS } from "../../../../shared/casino/core.js";
import { NUM } from "../../../../shared/core/config.js";
import { btn, h } from "../../core/ui_dom.js";
import { handEl } from "./ui_casino.js";

export const isGod = v => !!v && v.ed === "god";
const cardName = c => CAS_SUITS[Math.floor(c / 13)] + CAS_RANKS[c % 13];
const secs = () => Math.round(((NUM.casino.holdem.items || {}).chocoMs || 15000) / 1000);
const G = (...d) => { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true"); s.innerHTML = d.join(""); return s; };
const line = d => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;
// 名字、短名、圖、小卡上的說明、按鈕上的字
const ITEMS = {
  choco: { name: "巧克力", short: "巧克力", icon: () => G(line("M6 3h12v18H6zM6 9h12M6 15h12M12 3v18")), say: () => [`這次多 ${secs()} 秒。`, "全桌看得到你吃了。"], go: "吃一塊" },
  ring: { name: "玉尾戒", short: "玉尾戒", icon: () => G(line("M12 9a6 6 0 1 0 0 12a6 6 0 0 0 0-12z"), `<circle cx="12" cy="6" r="3.5" fill="#3FBF7F"/>`), say: () => ["把戒指轉給全桌看。", "對手可能以為你牌很好。"], go: "轉壹下" },
  us: { name: "有框佩晶體顯影眼鏡", sub: "過時款", short: "有框眼鏡", icon: () => G(line("M3 10h7v5H3zM14 10h7v5h-7zM10 11h4M3 10l2-4M21 10l-2-4")), say: () => ["看對手壹張底牌，全桌看得到，被看的人知道。", "看到的不壹定是真的。"], go: "戴上" },
  west: { name: "隱形佩晶體顯影眼鏡", short: "隱形眼鏡", icon: () => G(line("M4 14c2 4 14 4 16 0c-2-4-14-4-16 0z"), line("M12 3v4M10 5h4")), say: () => ["看對手壹張底牌。", "只有你知道，這手打完才說有人戴過。"], go: "戴上" },
  swap: { name: "變牌", short: "變牌", icon: () => G(line("M5 4h9v13H5zM10 7h9v13h-9")), say: () => ["換掉自己的壹張底牌。", "全桌看得到你搓牌換了牌。"], go: "換壹張" },
  regret: { name: "後悔眼鏡", short: "後悔眼鏡", icon: () => G(line("M7 10a4 4 0 1 0 0 8a4 4 0 0 0 0-8zM17 10a4 4 0 1 0 0 8a4 4 0 0 0 0-8zM11 13h2M12 3v4")), say: () => ["蓋牌的那手打完，看沒發出來的公共牌。"], go: "戴上" },
};
const ORDER = ["choco", "ring", "us", "west", "swap", "regret"];
const haveOf = (hi, k) => (k === "swap" ? null : k === "ring" ? (hi.have.ring ? null : 0) : hi.have[k]);

// 換手、換人、不能用了：打開著的小卡和選到一半的收起來
export function itemSync(st, v) {
  const hi = isGod(v) && v.hi, k = st.pick ? st.pick.k : st.item;
  if (!k) return;
  if (!hi || !hi.why || st.itemHand !== v.hand || (st.pick && hi.why[k])) { st.item = null; st.pick = null; }
}

// ---------- 打牌拿（兩種桌都有） ----------
const PLAYS = ["choco", "regret", "west"];
export function playChip(v) {
  const p = v.play, next = p && PLAYS.filter(k => p[k] != null).sort((a, b) => p[a] - p[b])[0];
  return next ? h("span", { class: "hdi-play" }, `再打 ${p[next]} 手拿${ITEMS[next].short}`) : null;
}
export const playGotSay = v => (v.playGot && v.playGot.length ? `打牌拿到：${v.playGot.map(k => ITEMS[k].short).join("、")}。賭神版的桌子可以用。` : "");

// ---------- 桌邊那一排和小卡 ----------
function cardEl(st, hi, act) {
  const k = st.item, it = ITEMS[k], why = hi.why[k], n = haveOf(hi, k);
  return h("div", { class: "hdi-card", role: "dialog", "aria-label": it.name },
    h("p", { class: "hdi-head" }, h("b", null, it.name), h("small", null, [it.sub, n == null ? "" : `剩 ${n} 次`].filter(Boolean).join("・"))),
    h("div", { class: "hdi-say" }, it.say().map(t => h("span", null, t))),
    why ? h("p", { class: "hdi-why" }, why) : null,
    h("div", { class: "hdi-go" }, btn("先不要", () => act.item(null), "small"), why ? null : btn(it.go, () => act.use(k), "small primary", { disabled: st.busy ? true : null })));
}
const pickSay = p => (p.k === "swap" ? "點你要換的那張牌" : "點壹位對手，看他的牌");
export function itemBar(st, v, act) {
  const hi = isGod(v) && v.hi; if (!hi || !hi.have) return null;
  if (st.pick) return h("div", { class: "hdi-bar pick", role: "status" }, h("b", null, pickSay(st.pick)), btn("先不要", () => act.item(null), "small"));
  return h("div", { class: "hdi-bar", role: "group", "aria-label": "牌桌道具" }, st.item ? cardEl(st, hi, act) : null, ORDER.map(k => {
    const it = ITEMS[k], n = haveOf(hi, k), why = hi.why[k];
    return h("button", { type: "button", class: "hdi-item" + (why ? " off" : "") + (st.item === k ? " on" : ""), "aria-label": it.name + (n == null ? "" : `，剩 ${n} 次`) + (why ? "，" + why : ""), "aria-expanded": String(st.item === k), onClick: () => (k === "regret" && !why ? act.use(k) : act.item(st.item === k ? null : k)) }, // 後悔眼鏡只有看結果那幾秒能用：按壹下就用
      h("i", null, it.icon(), n == null ? null : h("em", null, String(n))), h("span", null, n === 0 && why ? (k === "us" ? "明天再來" : "用完了") : k === "regret" && why ? "蓋牌後用" : it.short));
  }));
}

// ---------- 桌上：看到的牌、誰做了什麼、選看誰 ----------
const PUB = { choco: () => "吃巧克力", ring: () => "轉戒指", us: e => `看了 ${e.toNick} 的牌`, swap: () => "搓牌換了牌" };
export function decorSeats(st, v, seats) {
  const hi = isGod(v) && v.hi; if (!hi) return;
  const me = v.seats.find(s => s.me), by = new Map(seats.filter(Boolean).map(el => [el.dataset.uid, el]));
  for (const e of hi.pub || []) {
    const el = by.get(e.uid); if (el) el.append(h("span", { class: "hdi-tag" }, e.k === "us" && me && e.to === me.uid ? "看了你的牌" : PUB[e.k](e)));
    if (e.k === "us" && me && e.to === me.uid) { const mine = by.get(me.uid), c = mine && mine.querySelectorAll(".cas-card")[e.idx]; if (c) c.classList.add("hdi-eyed"); }
  }
  const seen = hi.seen, o = seen && by.get(seen.to);
  if (o) (o.querySelector(".seats-plate") || o).append(h("span", { class: "hdi-seen" }, handEl([seen.card], { label: `你看到的牌 ${cardName(seen.card)}` }), h("small", null, seen.kind === "west" ? "只有你看得到" : "你看到的")));
  if (st.pick && me) {
    if (st.pick.k === "swap") { const mine = by.get(me.uid); if (mine) mine.querySelectorAll(".cas-card").forEach((c, i) => { c.classList.add("hdi-pick"); c.dataset.pick = String(i); c.setAttribute("role", "button"); c.tabIndex = 0; c.setAttribute("aria-label", "換掉 " + cardName(me.hole[i])); }); }
    else for (const s of v.seats) if (!s.me && (s.st === "in" || s.st === "allin")) { const el = by.get(s.uid); if (el) { el.classList.add("hdi-pick"); el.setAttribute("role", "button"); el.tabIndex = 0; } }
  }
}
// 整張桌子只掛一次：在桌上選的那一下
export function bindPick(area, state, act) {
  if (area.dataset.hdi) return;
  area.dataset.hdi = "1";
  const go = e => {
    const st = state(); if (!st || !st.pick) return;
    if (st.pick.k === "swap") { const c = e.target.closest(".cas-card[data-pick]"); if (c) { e.stopPropagation(); act.picked({ idx: Number(c.dataset.pick) }); } }
    else { const s = e.target.closest(".seats-seat.hdi-pick"); if (s) { e.stopPropagation(); act.picked({ to: s.dataset.uid }); } }
  };
  area.addEventListener("click", go, true);
  area.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") go(e); });
}
// 桌子中間的那幾句：有人看了我的牌、有人戴過隱形的、沒發出來的牌
export function tableNotes(v) {
  const hi = isGod(v) && v.hi; if (!hi) return null;
  const me = v.seats.find(s => s.me), list = [];
  for (const e of hi.pub || []) if (e.k === "us" && me && e.to === me.uid && me.hole[e.idx] >= 0) list.push(h("p", { class: "warn" }, `${e.nick} 看了你的 ${cardName(me.hole[e.idx])}`));
  if (hi.west) list.push(h("p", null, "剛剛有人戴了隱形眼鏡。"));
  if (hi.rest && v.phase !== "play") list.push(h("div", { class: "hdi-rest" }, h("small", null, "沒發出來的"), handEl(hi.rest, { label: "沒發出來的公共牌" })));
  return list.length ? h("div", { class: "hdi-notes" + (v.phase === "play" ? " play" : ""), role: "status" }, list) : null;
}

// ---------- 開桌選哪一種 ----------
export function editionPick(ed, choose) {
  if (!(NUM.casino.holdem.items || {}).on) return null; // 總開關關著只開得了傳統版
  const one = (k, name, say) => h("button", { type: "button", class: "hdi-ed" + (ed === k ? " on" : ""), "aria-pressed": String(ed === k), onClick: () => choose(k) }, h("b", null, (ed === k ? "✓ " : "") + name), h("small", null, say));
  return h("div", { class: "hdi-eds", role: "group", "aria-label": "桌子的種類" }, one("", "傳統版", "一般的德州"), one("god", "賭神版", "對手能看你壹張牌"));
}
export const edBadge = warn => h("span", { class: "hdi-badge" }, warn ? "賭神版：對手可以看你壹張牌" : "賭神版"); // warn：坐下以前就要知道

// ---------- 開幕禮 ----------
export function giftCard(got, close) {
  const rows = ORDER.filter(k => got[k]).map(k => h("li", null, h("i", null, ITEMS[k].icon()), h("span", null, ITEMS[k].name), h("b", null, k === "ring" ? "壹只" : `${got[k]} 次`)));
  return h("div", { class: "hdi-gift", role: "dialog", "aria-label": "開幕禮" }, h("div", null, h("h3", null, "開幕禮"), h("p", null, "賭神版開張，這些送你："), h("ul", null, rows), btn("收下", close, "primary")));
}

