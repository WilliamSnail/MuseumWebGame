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
import { holdemGiftCard } from "./holdem_gift.js";

export const isGod = v => !!v && v.ed === "god";
const cardName = c => CAS_SUITS[Math.floor(c / 13)] + CAS_RANKS[c % 13];
const secs = () => Math.round(((NUM.casino.holdem.items || {}).chocoMs || 15000) / 1000);
const G = body => () => { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true"); s.innerHTML = body; return s; };
const inkN = () => (NUM.casino.holdem.items || {}).ink || {};
const westN = () => ((NUM.casino.holdem.items || {}).westCards > 1 ? "兩" : "壹"); // 隱形眼鏡看幾張：跟著規則走
// 名字、短名、彩色小圖、小卡上的說明（手機要兩行放得下）、按鈕上的字
const ITEMS = {
  choco: { name: "巧克力", short: "巧克力", icon: G('<rect x="5" y="3" width="14" height="18" rx="2" fill="#7A4524" stroke="#3A1E0C" stroke-width="1.5"/><path d="M12 3v18M5 9h14M5 15h14" stroke="#3A1E0C" stroke-width="1.2"/><path d="M5 17l14-3v7H5z" fill="#D9B23C" stroke="#3A1E0C" stroke-width="1.2"/>'), say: () => [`這次多 ${secs()} 秒。`, "全桌看得到。"], go: "吃壹塊" },
  ring: { name: "玉尾戒", short: "玉尾戒", icon: G('<circle cx="12" cy="14" r="7" fill="none" stroke="#FFD34D" stroke-width="3.4"/><ellipse cx="12" cy="6.5" rx="5" ry="4" fill="#3FAE78" stroke="#E9FFF3" stroke-width="1"/>'), say: () => ["把戒指轉給全桌看。"], go: "轉壹下" },
  us: { name: "有框佩晶體顯影眼鏡", sub: "過時款", short: "有框眼鏡", tiny: "有框", icon: G('<circle cx="6.5" cy="13" r="4.6" fill="#9FD4F0" stroke="#F3E9CF" stroke-width="2"/><circle cx="17.5" cy="13" r="4.6" fill="#9FD4F0" stroke="#F3E9CF" stroke-width="2"/><path d="M11 12q1-2 2 0M2 12l-1-4M22 12l1-4" fill="none" stroke="#F3E9CF" stroke-width="2"/>'), say: () => ["看對手壹張底牌，全桌看得到。", "看到的不壹定是真的。"], go: "戴上" },
  west: { name: "隱形佩晶體顯影眼鏡", short: "隱形眼鏡", tiny: "隱形", icon: G('<ellipse cx="12" cy="15" rx="9" ry="5" fill="#BFE6FA" stroke="#2F6C99" stroke-width="1.6"/><path d="M12 2l1.2 3 3 1.2-3 1.2L12 10.4l-1.2-3-3-1.2 3-1.2z" fill="#FFD34D"/>'), say: () => [`看對手${westN()}張底牌。`, "打完只說有人戴過，不說是誰。"], go: "戴上" },
  swap: { name: "變牌", short: "變牌", icon: G('<rect x="3" y="6" width="10" height="14" rx="2" fill="#F3E9CF" stroke="#2A1E16" stroke-width="1.4"/><rect x="11" y="3" width="10" height="14" rx="2" fill="#8E2A2A" stroke="#F3E9CF" stroke-width="1.4"/>'), say: () => ["換掉自己的壹張底牌。", "全桌看得到你搓了壹下。"], go: "換壹張" },
  regret: { name: "後悔眼鏡", short: "後悔眼鏡", gift: "蓋牌的那手，看沒發出來的牌。", icon: G('<circle cx="10" cy="10" r="6.5" fill="#D8C7F0" stroke="#4B3A70" stroke-width="2"/><path d="M15 15l6 6" stroke="#D8C7F0" stroke-width="3" stroke-linecap="round"/>'), say: () => ["蓋牌的那手打完，", "看沒發出來的公共牌。"], go: "戴上" },
  ink: { name: "隱形藥水", short: "隱形藥水", tiny: "藥水", unit: "瓶", gift: "在自己的牌上做記號，只有你看得到。", icon: G('<path d="M10 3h4v5l4 5v6a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-6l4-5z" fill="#CFF5EE" stroke="#1F6F66" stroke-width="1.6"/><path d="M7 14h10v5a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1z" fill="#3FD6C0"/><rect x="9" y="1.5" width="6" height="3" rx="1" fill="#B08D4A"/>'), say: () => ["在自己的壹張底牌做記號。", `之後 ${inkN().hands} 手，只有你看得到。`], go: "做記號" },
};
const ORDER = ["choco", "ring", "us", "west", "swap", "regret", "ink"];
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
  const k = st.item, it = ITEMS[k], n = haveOf(hi, k), why = k === "regret" && /打完|蓋牌/.test(hi.why[k]) ? "蓋牌以後、這手結束才能用。" : hi.why[k];
  return h("div", { class: "hdi-card", role: "dialog", "aria-label": it.name },
    h("p", { class: "hdi-head" }, h("b", null, it.name), h("small", null, [it.sub, n == null ? "" : `剩 ${n} ${it.unit || "次"}`].filter(Boolean).join("・"))),
    h("div", { class: "hdi-say" }, it.say().map(t => h("span", null, t))),
    k === "ink" && (hi.marks || []).length ? h("p", { class: "hdi-marks" }, h("small", null, "我的記號"), hi.marks.map(m => h("span", null, h("b", { class: m.card >= 13 && m.card < 39 ? "red" : "" }, cardName(m.card)), m.left > 0 ? `剩 ${m.left} 手` : "這手最後"))) : null,
    why ? h("p", { class: "hdi-why" }, why) : null,
    h("div", { class: "hdi-go" }, btn("先不要", () => act.item(null), "small"), why ? null : btn(it.go, () => act.use(k), "small primary", { disabled: st.busy ? true : null })));
}
const pickSay = p => (p.k === "swap" ? "點你要換的那張牌" : p.k === "ink" ? "點你要做記號的那張牌" : "點壹位對手，看他的牌");
export function itemBar(st, v, act) {
  const hi = isGod(v) && v.hi; if (!hi || !hi.have) return null;
  if (st.pick) return h("div", { class: "hdi-bar pick", role: "status" }, h("b", null, pickSay(st.pick)), btn("先不要", () => act.item(null), "small"));
  return h("div", { class: "hdi-bar", role: "group", "aria-label": "牌桌道具" }, st.item ? cardEl(st, hi, act) : null, ORDER.filter(k => k !== "ink" || "ink" in hi.why).map(k => { // 藥水：開關關著的時候伺服器不給 why.ink，就不畫
    const it = ITEMS[k], n = haveOf(hi, k), why = hi.why[k];
    return h("button", { type: "button", class: "hdi-item " + k + (why ? " off" : "") + (st.item === k ? " on" : ""), "aria-label": it.name + (n == null ? "" : `，剩 ${n} ${it.unit || "次"}`) + (why ? "，" + why : ""), "aria-expanded": String(st.item === k), onClick: () => (k === "regret" && !why ? act.use(k) : act.item(st.item === k ? null : k)) }, // 後悔眼鏡只有看結果那幾秒能用：按壹下就用
      h("i", null, it.icon(), n == null ? null : h("em", null, String(n))), h("span", null, it.tiny && window.innerWidth <= 760 ? it.tiny : it.short));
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
  if (o && !(v.res && v.res.cards && v.res.cards[seen.to])) { // 攤牌了就不用：牌本來就開著
    const backs = o.querySelectorAll(".seats-cards .cas-card");
    let n = 0;
    (seen.cards ? seen.cards.map((c, i) => [c, i]) : [[seen.card, seen.idx]]).forEach(([c, i]) => {
      if (!backs[i]) return;
      const face = handEl([c]).firstElementChild; face.classList.add("hdi-shown"); face.setAttribute("aria-label", "你看到的牌 " + cardName(c)); backs[i].replaceWith(face); n++;
    });
    if (n) o.querySelector(".seats-cards").append(h("span", { class: "hdi-seen" }, seen.old ? "他後來換過牌" : seen.kind === "west" ? "只有你看得到" : "你看到的"));
  }
  // 我做過記號的牌在別人手上：牌背上亮著、寫是哪壹張。只有我的畫面有
  for (const g of hi.glow || []) {
    const el = by.get(g.uid), c = el && el.querySelectorAll(".seats-cards .cas-card")[g.idx];
    if (c) { c.classList.add("hdi-inked"); c.setAttribute("aria-label", "你做過記號的牌 " + cardName(g.card)); c.append(h("span", { class: "hdi-inkn" }, cardName(g.card))); }
  }
  if (st.pick && me) {
    if (st.pick.k === "swap" || st.pick.k === "ink") { const mine = by.get(me.uid); if (mine) mine.querySelectorAll(".cas-card").forEach((c, i) => { c.classList.add("hdi-pick"); c.dataset.pick = String(i); c.setAttribute("role", "button"); c.tabIndex = 0; c.setAttribute("aria-label", (st.pick.k === "ink" ? "做記號 " : "換掉 ") + cardName(me.hole[i])); }); }
    else for (const s of v.seats) if (!s.me && (s.st === "in" || s.st === "allin")) { const el = by.get(s.uid); if (el) { el.classList.add("hdi-pick"); el.setAttribute("role", "button"); el.tabIndex = 0; } }
  }
}
// 整張桌子只掛一次：在桌上選的那一下
export function bindPick(area, state, act) {
  if (area.dataset.hdi) return;
  area.dataset.hdi = "1";
  const go = e => {
    const st = state(); if (!st || !st.pick) return;
    if (st.pick.k === "swap" || st.pick.k === "ink") { const c = e.target.closest(".cas-card[data-pick]"); if (c) { e.stopPropagation(); act.picked({ idx: Number(c.dataset.pick) }); } }
    else { const s = e.target.closest(".seats-seat.hdi-pick"); if (s) { e.stopPropagation(); act.picked({ to: s.dataset.uid }); } }
  };
  area.addEventListener("click", go, true);
  area.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") go(e); });
}
// 桌子中間的那幾句：有人看了我的牌、有人戴過隱形的、沒發出來的牌
export function tableNotes(v) {
  const hi = isGod(v) && v.hi; if (!hi) return null;
  const me = v.seats.find(s => s.me), look = (hi.pub || []).find(e => e.k === "us" && me && e.to === me.uid && me.hole[e.idx] >= 0);
  const over = v.phase !== "play", list = [];
  if (hi.rest && over) list.push(h("div", { class: "hdi-rest" }, h("small", null, "沒發出來的"), handEl(hi.rest, { label: "沒發出來的公共牌" })));
  if (hi.west && over) list.push(h("p", null, "剛剛有人戴了隱形眼鏡。"));
  if (!list.length && look) list.push(h("p", { class: "warn" }, `${look.nick} 看了你的 ${cardName(me.hole[look.idx])}`));
  return list.length ? h("div", { class: "hdi-notes" + (list.length > 1 ? " two" : ""), role: "status" }, list) : null;
}

// ---------- 開桌選哪一種 ----------
export function editionPick(ed, choose) {
  if (!(NUM.casino.holdem.items || {}).on) return null; // 總開關關著只開得了傳統版
  const one = (k, name, say) => h("button", { type: "button", class: "hdi-ed" + (ed === k ? " on" : ""), "aria-pressed": String(ed === k), onClick: () => choose(k) }, h("b", null, (ed === k ? "✓ " : "") + name), h("small", null, say));
  return h("div", { class: "hdi-eds", role: "group", "aria-label": "桌子的種類" }, one("", "傳統版", "沒有道具"), one("god", "賭神版", "對手能看你的牌"));
}
export const edBadge = warn => h("span", { class: "hdi-badge" }, warn ? "賭神版：對手可以看你的牌" : "賭神版"); // warn：坐下以前就要知道

// ---------- 開幕禮 ----------
export const giftCard = (got, close) => holdemGiftCard(ORDER.filter(k => got[k]).map(k => ({ ...ITEMS[k], k, n: got[k] })), close,
  Object.keys(got).join() === "ink" ? { title: "新道具", say: "賭神版多了壹樣，送你" } : null); // 只有藥水：以前領過開幕禮的人補送

