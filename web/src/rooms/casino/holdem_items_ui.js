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
import { itemPic, itemTurn } from "./holdem_item_fx.js";

export const isGod = v => !!v && v.ed === "god";
const cardName = c => CAS_SUITS[Math.floor(c / 13)] + CAS_RANKS[c % 13];
const secs = () => Math.round(((NUM.casino.holdem.items || {}).chocoMs || 15000) / 1000);
const inkN = () => (NUM.casino.holdem.items || {}).ink || {};
const westN = () => ((NUM.casino.holdem.items || {}).westCards > 1 ? "兩" : "壹"); // 隱形眼鏡看幾張：跟著規則走
// 名字、短名、立體小圖、小卡上的說明（手機要兩行放得下）、按鈕上的字
export const ITEMS = {
  choco: { name: "巧克力", short: "巧克力", icon: itemPic("choco"), say: () => [`這次多 ${secs()} 秒。`, "全桌看得到。"], go: "吃壹塊" },
  ring: { name: "玉尾戒", short: "玉尾戒", icon: itemPic("ring"), say: () => ["把戒指轉給全桌看。"], go: "轉壹下" },
  us: { name: "有框佩晶體顯影眼鏡", sub: "漂亮國過時款", short: "有框眼鏡", tiny: "有框", icon: itemPic("us"), say: () => ["看對手壹張底牌，全桌看得到。", "看到的不壹定是真的。"], go: "戴上" },
  west: { name: "隱形佩晶體顯影眼鏡", sub: "德國佩卡最新款", short: "隱形眼鏡", tiny: "隱形", icon: itemPic("west"), say: () => [`看對手${westN()}張底牌。`, "打完只說有人戴過，不說是誰。"], go: "戴上" },
  swap: { name: "變牌", short: "變牌", icon: itemPic("swap"), say: () => ["換掉自己的壹張底牌。", "全桌看得到你搓了壹下。"], go: "換壹張" },
  regret: { name: "後悔眼鏡", short: "後悔眼鏡", tiny: "後悔", gift: "蓋牌的那手，看沒發出來的牌。", icon: itemPic("regret"), say: () => ["蓋牌的那手打完，", "看沒發出來的公共牌。"], go: "戴上" },
  ink: { name: "隱形藥水", short: "隱形藥水", tiny: "藥水", unit: "瓶", gift: "在自己的牌上做記號，別人拿到時你看得出來。", icon: itemPic("ink"), say: () => ["在自己的壹張底牌做記號。", `之後 ${inkN().hands} 手，別人拿到這張，`, "你看得出來。"], go: "做記號" },
};
// 餐車賣的也用同壹份名字、小圖、說明（ui_casino_diner.js）
export const itemInfo = k => ITEMS[k] || null;
const ORDER = ["choco", "ring", "us", "west", "swap", "regret", "ink"];
const haveOf = (hi, k) => (k === "swap" ? null : k === "ring" ? (hi.have.ring ? null : 0) : hi.have[k]);

// 換手、換人、不能用了：打開著的小卡和選到一半的收起來
export function itemSync(st, v) {
  const hi = isGod(v) && v.hi, k = st.pick ? st.pick.k : st.item;
  if (!k) return;
  if (!hi || !hi.why || st.itemHand !== v.hand || (st.pick && hi.why[k])) { st.item = null; st.pick = null; }
}

// ---------- 打牌拿（兩種桌都有） ----------
const PLAYS = ["choco", "regret", "west", "ink"];
export function playChip(v) {
  const p = v.play, next = p && PLAYS.filter(k => p[k] != null).sort((a, b) => p[a] - p[b])[0];
  return next ? h("span", { class: "hdi-play" }, `再打 ${p[next]} 手拿${ITEMS[next].short}`) : null;
}
// 記號到期那一手：這支藥水亮給你看過幾手
export const inkDoneSay = v => ((v.hi && v.hi.inkDone) || []).map(m => `藥水乾了：${cardName(m.card)} 的記號，${m.seen ? `你看到它亮過 ${m.seen} 次` : "壹次都沒看到它亮"}。`).join("");
export const playGotSay = v => (v.playGot && v.playGot.length ? `打牌拿到：${v.playGot.map(k => ITEMS[k].short).join("、")}。賭神版的桌子可以用。` : "");

// ---------- 桌邊那一排和小卡 ----------
// 我的記號：最新的三張，多的只寫還有幾張（小卡不能越長越高）
const markList = list => (list.length ? h("p", { class: "hdi-marks" }, h("small", null, "我的記號"), list.slice(-3).map(m => h("span", null, h("b", { class: m.card >= 13 && m.card < 39 ? "red" : "" }, cardName(m.card)), m.over ? "蓋掉了" : m.left > 0 ? `剩 ${m.left} 手` : "這手最後")), list.length > 3 ? h("small", null, `還有 ${list.length - 3} 張`) : null) : null);
function cardEl(st, hi, act) {
  const k = st.item, it = ITEMS[k], n = haveOf(hi, k), why = k === "regret" && /打完|蓋牌/.test(hi.why[k]) ? "蓋牌以後、這手結束才能用。" : hi.why[k];
  return h("div", { class: "hdi-card" + (k === "ink" ? " hdi-tall" : ""), role: "dialog", "aria-label": it.name },
    itemTurn(k),
    h("p", { class: "hdi-head" }, h("b", null, it.name), h("small", null, n == null ? "" : `剩 ${n} ${it.unit || "次"}`)),
    h("div", { class: "hdi-say" }, (it.sub ? [it.sub + "。"] : []).concat(it.say()).map(t => h("span", null, t)), k === "ink" ? [canWrite(hi) ? h("span", null, "改記號：寫成別張，戴眼鏡看它的人看到你寫的。") : null, markList(hi.marks || [])] : null),
    why ? h("p", { class: "hdi-why" }, why) : null,
    h("div", { class: "hdi-go" }, btn("先不要", () => act.item(null), "small"), k === "ink" && canWrite(hi) ? btn("改記號", () => act.use("relabel"), "small", { disabled: st.busy ? true : null }) : null,
      why ? null : btn(it.go, () => act.use(k), "small primary", { disabled: st.busy ? true : null })));
}
// ---------- 改記號（藥水的第二種用法）：點自己的底牌 → 選花色和數字 → 按了才用掉 ----------
const canWrite = hi => "relabel" in hi.why && !hi.why.relabel;
function writePanel(st, v, act) {
  const p = st.pick, me = v.seats.find(s => s.me), seen = v.board.concat((me && me.hole) || []), suit = p.suit || 0, red = i => i === 1 || i === 2;
  return h("div", { class: "hdi-card hdi-tall hdi-write", role: "dialog", "aria-label": "改記號" },
    h("p", { class: "hdi-head" }, h("b", null, "寫成哪壹張"), h("small", null, `剩 ${v.hi.have.ink} 瓶`)),
    h("div", { class: "hdi-suits", role: "group", "aria-label": "花色" }, CAS_SUITS.map((t, i) => h("button", { type: "button", class: "hdi-suit" + (i === suit ? " on" : "") + (red(i) ? " red" : ""), "aria-pressed": String(i === suit), onClick: () => act.suit(i) }, t))),
    h("div", { class: "hdi-ranks", role: "group", "aria-label": "數字" }, CAS_RANKS.map((t, i) => { const c = suit * 13 + i; return h("button", { type: "button", class: "hdi-rank" + (c === p.card ? " on" : ""), "aria-pressed": String(c === p.card), disabled: seen.includes(c) ? true : null, onClick: () => act.card(c) }, String(t)); })),
    h("p", { class: "hdi-warn" }, "按下就用掉壹瓶，沒人戴眼鏡看也壹樣。之後換掉這張，藥水不退。"),
    h("div", { class: "hdi-go" }, btn("先不要", () => act.item(null), "small"), btn(p.card == null ? "先選壹張" : `寫成 ${cardName(p.card)}`, () => act.write(), "small primary", { disabled: p.card == null || st.busy ? true : null })));
}
const pickSay = (p, hi) => (p.k === "swap" ? (hi.relabel ? "點你要換的那張（換掉寫字的那張，藥水不退）" : "點你要換的那張牌") : p.k === "relabel" ? "點你要改的那張牌" : p.k === "ink" ? "點你要做記號的那張牌" : "點壹位對手，看他的牌");
export function itemBar(st, v, act) {
  const hi = isGod(v) && v.hi; if (!hi || !hi.have) return null;
  if (st.pick && st.pick.idx == null) return h("div", { class: "hdi-bar pick", role: "status" }, h("b", null, pickSay(st.pick, hi)), btn("先不要", () => act.item(null), "small"));
  return h("div", { class: "hdi-bar", role: "group", "aria-label": "牌桌道具" }, st.pick ? writePanel(st, v, act) : st.item ? cardEl(st, hi, act) : null, ORDER.filter(k => k !== "ink" || "ink" in hi.why).map(k => { // 藥水：開關關著的時候伺服器不給 why.ink，就不畫
    const it = ITEMS[k], all = haveOf(hi, k), n = all == null ? null : all - (st.gotHide && st.gotHide.includes(k) ? 1 : 0), why = k === "ink" && canWrite(hi) ? "" : hi.why[k]; // gotHide：剛拿到、還沒飛進來的（holdem_got.js）
    return h("button", { type: "button", class: "hdi-item " + k + (why ? " off" : "") + (st.item === k ? " on" : ""), "aria-label": it.name + (n == null ? "" : `，剩 ${n} ${it.unit || "次"}`) + (why ? "，" + why : ""), "aria-expanded": String(st.item === k), onClick: () => (k === "regret" && !why ? act.use(k) : act.item(st.item === k ? null : k)) }, // 後悔眼鏡只有看結果那幾秒能用：按壹下就用
      h("i", null, it.icon(), n == null ? null : h("em", null, String(n))), h("span", null, it.tiny && window.innerWidth <= 1300 ? it.tiny : it.short));
  }));
}

// ---------- 桌上：看到的牌、誰做了什麼、選看誰 ----------
// 蓋在某張牌上的框。畫完才量得到位置，所以等下壹格
function overCard(card, cls, kid) {
  requestAnimationFrame(() => {
    const wrap = card.closest(".seats-cards"); if (!wrap) return;
    const w = card.offsetWidth, i = [...card.parentNode.children].indexOf(card), me = !!card.closest(".at-me"), deg = -Math.sin(i * 2.3 + (me ? 1 : 3)) * 0.028 * 180 / Math.PI;
    const tall = Math.round(w * 1.4 * Math.cos(0.66)), el = h("span", { class: "hdi-over " + cls, style: `left:0;top:0;width:${w}px;height:${tall}px;rotate:${deg.toFixed(1)}deg` }, kid || null);
    wrap.append(el); // 先放在原點，量它跟那張牌差多少再挪過去
    const c = card.getBoundingClientRect(), o = el.getBoundingClientRect();
    el.style.left = c.left - o.left + "px"; el.style.top = c.top - o.top + (c.height - tall) / 2 + "px";
  });
}
const PUB = { choco: () => "吃巧克力", ring: () => "轉戒指", us: e => `看了 ${e.toNick} 的牌`, swap: () => "搓牌換了牌" };
// 畫完才量得到位置
const under = (tag, card) => requestAnimationFrame(() => {
  const c = card.getBoundingClientRect(), t = tag.getBoundingClientRect();
  if (c.width && t.width) tag.style.marginLeft = c.left + c.width / 2 - t.left - t.width / 2 + "px";
});
export function decorSeats(st, v, seats) {
  const hi = isGod(v) && v.hi; if (!hi) return;
  const me = v.seats.find(s => s.me), by = new Map(seats.filter(Boolean).map(el => [el.dataset.uid, el]));
  const tags = new Map(); // 同壹個人同壹手做了兩件事，寫在同壹個標籤裡，不然會疊在壹起只看得到後面那個
  for (const e of hi.pub || []) {
    const say = e.k === "us" && me && e.to === me.uid ? "看了你的牌" : PUB[e.k](e), old = tags.get(e.uid);
    if (old) old.append("・" + say); else if (by.get(e.uid)) { const t = h("span", { class: "hdi-tag" }, say); tags.set(e.uid, t); by.get(e.uid).append(t); }
    if (e.k === "us" && me && e.to === me.uid) { const mine = by.get(me.uid), c = mine && mine.querySelectorAll(".cas-card")[e.idx]; if (c) overCard(c, "hdi-eyed"); }
  }
  const seen = hi.seen, o = seen && by.get(seen.to);
  if (o && !(v.res && v.res.cards && v.res.cards[seen.to])) { // 攤牌了就不用：牌本來就開著
    const backs = o.querySelectorAll(".seats-cards .cas-card");
    let n = 0;
    (seen.cards ? seen.cards.map((c, i) => [c, i]) : [[seen.card, seen.idx]]).forEach(([c, i]) => {
      if (!backs[i]) return;
      const face = handEl([c]).firstElementChild; face.classList.add("hdi-shown", seen.kind === "west" ? "hdi-west" : "hdi-us"); face.setAttribute("aria-label", "你看到的牌 " + cardName(c)); backs[i].replaceWith(face); overCard(face, "hdi-lit " + (seen.kind === "west" ? "west" : "us")); n++;
    });
    if (n) {
      const tag = h("span", { class: "hdi-seen" }, seen.old ? "他後來換過牌" : seen.kind === "west" ? "只有你看得到" : "你看到的");
      o.querySelector(".seats-cards").append(tag);
      if (!seen.cards && backs[seen.idx]) under(tag, o.querySelectorAll(".seats-cards .cas-card")[seen.idx]); // 只看壹張：字放在翻開的那張正下方
    }
  }
  // 我做過記號的牌在別人手上：牌背上亮著、寫是哪壹張。只有我的畫面有
  for (const g of hi.glow || []) {
    if ((v.seats.find(x => x.uid === g.uid) || { hole: [] }).hole[0] >= 0) continue; // 那張牌翻開了才拿掉記號（全下演出還蓋著的時候留著）
    const el = by.get(g.uid), c = el && el.querySelectorAll(".seats-cards .cas-card")[g.idx];
    if (c) overCard(c, "hdi-inked", h("span", { class: "hdi-inkn", role: "img", "aria-label": "你做過記號的牌 " + cardName(g.card) }, cardName(g.card)));
  }
  // 自己寫過字的那張：寫了什麼只有自己看得到
  if (hi.relabel && me) { const mine = by.get(me.uid), c = mine && mine.querySelectorAll(".seats-cards .cas-card")[hi.relabel.idx]; if (c) overCard(c, "hdi-wrote", h("span", { class: "hdi-wrotet" }, "寫著 " + cardName(hi.relabel.card))); }
  if (st.pick && me && st.pick.idx == null) {
    if (["swap", "ink", "relabel"].includes(st.pick.k)) { const mine = by.get(me.uid); if (mine) mine.querySelectorAll(".cas-card").forEach((c, i) => { c.classList.add("hdi-pick"); overCard(c, "hdi-picking"); c.dataset.pick = String(i); c.setAttribute("role", "button"); c.tabIndex = 0; c.setAttribute("aria-label", (st.pick.k === "ink" ? "做記號 " : "換掉 ") + cardName(me.hole[i])); }); }
    else for (const s of v.seats) if (!s.me && (s.st === "in" || s.st === "allin")) { const el = by.get(s.uid); if (el) { el.classList.add("hdi-pick"); el.setAttribute("role", "button"); el.tabIndex = 0; } }
  }
}
// 整張桌子只掛一次：在桌上選的那一下
export function bindPick(area, state, act) {
  if (area.dataset.hdi) return;
  area.dataset.hdi = "1";
  const go = e => {
    const st = state(); if (!st || !st.pick) return;
    if (st.pick.idx != null) return; // 選好哪張了，接著在小框裡選
    if (["swap", "ink", "relabel"].includes(st.pick.k)) { const c = e.target.closest(".cas-card[data-pick]"); if (c) { e.stopPropagation(); act.picked({ idx: Number(c.dataset.pick) }); } }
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
  if (hi.edited && over) list.push(h("p", null, "剛剛有人改過記號。"));
  if (!list.length && look) list.push(h("p", { class: "warn" }, hi.relabel && hi.relabel.idx === look.idx ? `${look.nick} 看了你寫字的那張` : `${look.nick} 看了你的 ${cardName(me.hole[look.idx])}`));
  return list.length ? h("div", { class: "hdi-notes" + (list.length > 1 ? " two" : ""), role: "status" }, list) : null;
}

// ---------- 開桌選哪一種 ----------
export function editionPick(ed, choose) {
  if (!(NUM.casino.holdem.items || {}).on) return null; // 總開關關著只開得了傳統版
  const one = (k, name, say) => h("button", { type: "button", class: "hdi-ed" + (ed === k ? " on" : ""), "aria-pressed": String(ed === k), onClick: () => choose(k) },
    h("i", { class: "hdi-ed-pic", "aria-hidden": "true" }, h("img", { src: `${import.meta.env.BASE_URL}casino/holdem_pick_${k || "trad"}.webp`, alt: "" })),
    h("span", { class: "hdi-ed-t" }, h("b", null, name), h("small", null, say.map(x => h("span", null, x)))), h("em", { class: "hdi-ed-ok", "aria-hidden": "true" }, "✓"));
  return h("div", { class: "hdi-eds", role: "group", "aria-label": "桌子的種類" }, h("p", { class: "hdi-eds-h", "aria-hidden": "true" }, "選玩法"), one("", "傳統版", ["沒有道具"]), one("god", "賭神版", ["對手能看", "你的牌"]));
}
export const edBadge = warn => h("span", { class: "hdi-badge" }, warn ? "賭神版：對手可以看你的牌" : "賭神版"); // warn：坐下以前就要知道

// ---------- 開幕禮 ----------
export const giftCard = (got, close) => holdemGiftCard(ORDER.filter(k => got[k]).map(k => ({ ...ITEMS[k], k, n: got[k] })), close,
  Object.keys(got).join() === "ink" ? { title: "新道具", say: "賭神版多了壹樣，送你" } : null); // 只有藥水：以前領過開幕禮的人補送

