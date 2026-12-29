// ================================================================
//  德州「賭神版」的畫面（翊文 12-26；決定 0272）。規則在 shared/casino/holdem_items.js，這裡只畫和送出，不判斷能不能用。
//  畫面讀 view.ed（"god"＝賭神版）和 view.hi（hiView 給的：pub 全桌看得到的事、west、have 剩幾個、why 不能用的原因、seen 我看到的牌、rest 沒發出來的牌）。
//  送出一律 { act: "item", pid, item, to, idx, hand }。st.item ＝打開著小卡的那樣；st.pick ＝正在桌上選（看誰、換哪張）。
//  傳統版（沒有 view.ed）這支什麼都不加。樣式在 holdem.css（前綴 hdi-）。
// ================================================================
import { CAS_RANKS, CAS_SUITS } from "../../../../shared/casino/core.js";
import { ADDONS } from "../../core/ui_core.js";
import { NUM } from "../../../../shared/core/config.js";
import { btn, h, icon } from "../../core/ui_dom.js";
import { handEl } from "./ui_casino.js";
import { holdemGiftCard } from "./holdem_gift.js";
import { itemFlip, itemPic, itemTurn, ringKey } from "./holdem_item_fx.js";
import { HD_TUNES } from "../../../../shared/casino/tune.js";
import { radioLeft, hearToggle, tunePreview } from "./holdem_tune.js";
import { metaCard, metaDecor, metaSlot } from "./holdem_meta_ui.js";

export const isGod = v => !!v && v.ed === "god";
const cardName = c => CAS_SUITS[Math.floor(c / 13)] + CAS_RANKS[c % 13];
const secs = () => Math.round(((NUM.casino.holdem.items || {}).chocoMs || 15000) / 1000);
const inkN = () => (NUM.casino.holdem.items || {}).ink || {};
const westN = () => ((NUM.casino.holdem.items || {}).westCards > 1 ? "兩" : "壹"); // 隱形眼鏡看幾張：跟著規則走
// 名字、短名、立體小圖、小卡上的說明（手機要兩行放得下）、按鈕上的字
export const ITEMS = {
  choco: { name: "巧克力", short: "巧克力", fx: () => `加${secs()}秒`, icon: itemPic("choco"), say: () => [`這次多 ${secs()} 秒。`, "全桌看得到。"], go: "吃壹塊" },
  ring: { name: "玉尾戒", short: "玉尾戒", fx: () => "給人看", icon: itemPic("ring"), say: () => ["把戒指轉給全桌看。"], go: "轉壹下" },
  us: { name: "有框佩晶體顯影眼鏡", sub: "漂亮國過時款", short: "有框眼鏡", tiny: "有框", fx: () => "看壹張", icon: itemPic("us"), say: () => ["看對手壹張底牌，全桌看得到。", "看到的不壹定是真的。"], go: "戴上" },
  west: { name: "隱形佩晶體顯影眼鏡", sub: "德國佩卡最新款", tag: "上個月剛問世的最新科技", short: "隱形眼鏡", tiny: "隱形", fx: () => `看${westN()}張`, icon: itemPic("west"), say: () => [`看對手${westN()}張底牌。`, "打完只說有人戴過，不說是誰。"], go: "戴上" },
  swap: { name: "變牌", short: "變牌", fx: () => "換壹張", icon: itemPic("swap"), say: () => ["換掉自己的壹張底牌。", "全桌看得到你搓了壹下。"], go: "換壹張" },
  regret: { name: "後悔眼鏡", short: "後悔眼鏡", tiny: "後悔", fx: () => "看餘牌", gift: "蓋牌的那手，看沒發出來的牌。", icon: itemPic("regret"), say: () => ["蓋牌的那手打完，", "看沒發出來的公共牌。"], go: "戴上" },
  ink: { name: "隱形藥水", short: "隱形藥水", tiny: "藥水", fx: () => "做記號", unit: "瓶", gift: "在自己的牌上做記號，別人拿到時你看得出來。", icon: itemPic("ink"), say: () => ["在自己的壹張底牌做記號。", `之後 ${inkN().hands} 手，別人拿到這張，`, "你看得出來。", "別人看不到記號，旅客拿到也會亮。", "離桌記號就沒了。"], go: "做記號" },
  meta: { name: "元宇宙眼鏡", short: "元宇宙", tiny: "元宇宙", fx: () => "問壹下", icon: itemPic("meta"), say: () => [], go: "" }, // 小卡在 holdem_meta_ui.js
  radio: { name: "口袋收音機", short: "收音機", tiny: "音樂", fx: () => "放歌", icon: itemPic("radio"), say: () => ["全桌聽到壹小段音樂，壹手放壹次。"], go: "放給全桌" },
};
// 餐車賣的也用同壹份名字、小圖、說明（ui_casino_diner.js）
export const itemInfo = k => ITEMS[k] || null;
// 戒指那壹格：這手戴哪款就畫哪款（hi.wear；開關關著的時候沒有，就是玉尾戒）。手錶另外放（hi.watch），在「輪到你」旁邊
const styleOf = k => (Object.prototype.hasOwnProperty.call(NUM.casino.rings.list, k) ? NUM.casino.rings.list[k] : NUM.casino.rings.list.jade);
export const wornPic = w => h("i", { class: "hd-worn" + (styleOf(w).watch ? " w" : ""), role: "img", "aria-label": "戴著" + styleOf(w).name }, itemPic(ringKey(w))());
const infoOf = (hi, k) => {
  if (k === "watch") { const R = styleOf(hi.watch); return { name: R.name, icon: itemPic(ringKey(hi.watch)), say: () => ["抬手看壹下錶，全桌看得到。", `輪到你的時候多 ${R.secs} 秒。`], go: "看壹下" }; }
  if (k !== "ring" || !hi.wear || hi.wear === "jade") return ITEMS[k];
  const R = styleOf(hi.wear); return { ...ITEMS.ring, name: R.name, short: R.name, icon: itemPic(ringKey(hi.wear)) };
};
// 這壹格畫哪個模型
const modelOf = (hi, k) => (k === "ring" ? ringKey(hi.wear) : k === "watch" ? ringKey(hi.watch) : k);
const deskPic = key => h("img", { class: "hdi-pic", src: `${import.meta.env.BASE_URL}casino/desk-${key}.webp`, alt: "", draggable: "false" });
// 看錶：不佔道具那排，沒戴手錶就沒有
export function watchKey(st, hi, act) {
  if (!hi.watch) return null;
  const why = hi.why.watch, name = styleOf(hi.watch).name;
  return h("button", { type: "button", class: "hdi-item hdi-watch" + (why ? " off" : "") + (st.item === "watch" ? " on" : ""), "aria-label": `看錶，${name}${why ? "，" + why : ""}`, "aria-expanded": String(st.item === "watch"), onClick: () => act.item(st.item === "watch" ? null : "watch") },
    h("i", null, deskPic(ringKey(hi.watch))), h("span", null, h("b", null, "看錶")));
}
const ORDER = ["choco", "ring", "us", "west", "swap", "regret", "ink", "radio"];
const LOOK = ["ink", "west", "us", "regret"], REST = ["ring", "radio", "choco", "swap"]; // 桌上擺的順序
const haveOf = (hi, k) => (k === "swap" || k === "meta" ? null : k === "ring" ? (hi.have.ring ? null : 0) : k === "watch" ? null : hi.have[k]);
const radioWhy = v => (v.radio.why === "等這首放完。" && !radioLeft(v) ? "" : v.radio.why);
const whyOf = (v, k) => (k === "radio" ? radioWhy(v) : v.hi.why[k]);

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
const markList = list => (list.length ? h("p", { class: "hdi-marks" }, h("small", null, "我的記號"), list.slice(-3).map(m => h("span", null, h("b", { class: m.card >= 13 && m.card < 39 ? "red" : "" }, cardName(m.card)), m.over ? "被新記號換掉" : m.left > 0 ? `剩 ${m.left} 手` : "這手最後")), list.length > 3 ? h("small", null, `還有 ${list.length - 3} 張`) : null) : null);
function cardEl(st, v, act) {
  const hi = v.hi;
  if (st.item === "meta") return metaCard(st, v, act);
  const k = st.item, it = infoOf(hi, k), n = k === "radio" ? null : haveOf(hi, k), why = k === "regret" && /打完|蓋牌/.test(hi.why[k]) ? "蓋牌以後、這手結束才能用。" : whyOf(v, k);
  const dj = k === "radio" && radioLeft(v) ? v.radio.by : null, me = v.seats.find(s => s.me), otherOn = !!(dj && !(me && dj.uid === me.uid)); // 別人正在放：不能試聽
  const tune = k === "radio" ? st.radioTune || v.radio.tune : "", tunes = k !== "radio" ? null : h("div", { class: "hd-tune-row hdi-tunes", role: "group", "aria-label": "選壹首" }, HD_TUNES.map(x => h("button", { type: "button", class: "bk-chip" + (tune === x.id ? " on" : ""), "aria-pressed": String(tune === x.id), onClick: () => { st.radioTune = x.id; if (!otherOn) tunePreview(x.id); act.item("radio"); } }, x.name)), h("p", { class: "hdi-try" }, h("small", null, otherOn ? "別人正在放，等放完再試聽。" : "點歌名先自己聽。"), hearToggle(() => act.redraw())));
  return h("div", { class: "hdi-card" + (REST.includes(k) ? " r" : k === "watch" ? " r w" : "") + (k === "ink" ? " hdi-tall" : ""), role: "dialog", "aria-label": it.name },
    itemTurn(modelOf(hi, k)),
    h("p", { class: "hdi-head" }, h("b", null, it.name), h("small", null, n == null ? "" : `剩 ${n} ${it.unit || "次"}`), h("button", { type: "button", class: "hdi-x", "aria-label": "收起來", onClick: () => act.item(null) }, "✕")),
    h("div", { class: "hdi-say" }, (it.sub ? [it.sub + "。"] : []).concat(it.tag ? [it.tag + "。"] : [], it.say(), (k === "west" || k === "us") && ADDONS.casinoPed && ADDONS.casinoPed() ? ["精品部有人在賣。"] : []).map(t => h("span", null, t)), k === "ink" ? [canWrite(hi) ? h("span", null, "寫假牌：在底牌上寫別張，戴眼鏡看它的人看到你寫的。花壹瓶；沒有人用漂亮國過時款看，退你。") : null, markList(hi.marks || [])] : null),
    tunes,
    why ? h("p", { class: "hdi-why" }, why) : null,
    why && !(k === "ink" && canWrite(hi)) ? null : h("div", { class: "hdi-go" }, k === "radio" && !tune ? h("small", { class: "hdi-first" }, "先點壹首") : null, btn("先不要", () => act.item(null), "small"), k === "ink" && canWrite(hi) ? btn([icon("cards"), "寫假牌"], () => act.use("relabel"), "small", { disabled: st.busy ? true : null }) : null,
      why ? null : btn(k === "ink" ? [icon("drop"), it.go] : it.go, () => act.use(k), "small primary", { disabled: st.busy || (k === "radio" && !tune) ? true : null })));
}
// ---------- 寫假牌（藥水的第二種用法）：點自己的底牌 → 選花色和數字 → 按了才用掉 ----------
const canWrite = hi => "relabel" in hi.why && !hi.why.relabel;
function writePanel(st, v, act) {
  const p = st.pick, me = v.seats.find(s => s.me), seen = v.board.concat((me && me.hole) || []), suit = p.suit || 0, red = i => i === 1 || i === 2;
  return h("div", { class: "hdi-card hdi-tall hdi-write", role: "dialog", "aria-label": "寫假牌" },
    h("p", { class: "hdi-head" }, h("b", null, `把 ${cardName(me.hole[p.idx])} 寫成哪壹張`), h("small", null, `剩 ${v.hi.have.ink} 瓶`), h("button", { type: "button", class: "hdi-x", "aria-label": "收起來", onClick: () => act.item(null) }, "✕")),
    h("div", { class: "hdi-suits", role: "group", "aria-label": "花色" }, CAS_SUITS.map((t, i) => h("button", { type: "button", class: "hdi-suit" + (i === suit ? " on" : "") + (red(i) ? " red" : ""), "aria-pressed": String(i === suit), onClick: () => act.suit(i) }, t))),
    h("div", { class: "hdi-ranks", role: "group", "aria-label": "數字" }, CAS_RANKS.map((t, i) => { const c = suit * 13 + i; return h("button", { type: "button", class: "hdi-rank" + (c === p.card ? " on" : ""), "aria-pressed": String(c === p.card), disabled: seen.includes(c) ? true : null, onClick: () => act.card(c) }, String(t)); })),
    h("p", { class: "hdi-warn" }, "灰的是你看得到的牌，不能寫。按下就用掉壹瓶；打完沒有人用漂亮國過時款看這張，退你。"),
    h("div", { class: "hdi-go" }, btn("先不要", () => act.item(null), "small"), btn(p.card == null ? "先選壹張" : `寫成 ${cardName(p.card)}`, () => act.write(), "small primary", { disabled: p.card == null || st.busy ? true : null })));
}
const pickSay = (p, hi) => (p.k === "meta" ? "點壹位對手，看他今晚的習慣" : p.k === "swap" ? (hi.relabel ? "點你要換的那張（換掉寫字的那張，假牌就沒了）" : "點你要換的那張牌") : p.k === "relabel" ? "點你要寫假牌的那張" : p.k === "ink" ? "點你要做記號的那張牌" : "點壹位對手，看他的牌");
export function itemBar(st, v, act) {
  const hi = isGod(v) && v.hi; if (!hi || !hi.have) return null;
  const left = radioLeft(v); clearTimeout(st.radioTimer); if (left) st.radioTimer = setTimeout(() => act.redraw(), left + 80); // 放完了：鈕自己亮回來
  if (st.pick && st.pick.idx == null) return h("div", { class: "hdi-bar pick", role: "status" }, h("b", null, pickSay(st.pick, hi)), btn("先不要", () => act.item(null), "small"));
  const worn = k => k === "meta" && !!hi.meta;
  // 打牌中放元宇宙、蓋牌打完換回後悔：換的那壹下翻面，0.6 秒不吃點擊（手指原本要按的是另壹樣）
  const meta = metaSlot(v), flipped = st.metaWas != null && st.metaWas !== meta; st.metaWas = meta; if (flipped) st.flipAt = Date.now();
  const one = k0 => {
    const k = k0 === "regret" && meta ? "meta" : k0;
    const it = infoOf(hi, k), all = haveOf(hi, k), n = all == null ? null : all - (st.gotHide && st.gotHide.includes(k) ? 1 : 0), why = k === "ink" && canWrite(hi) ? "" : whyOf(v, k); // gotHide：剛拿到、還沒飛進來的（holdem_got.js）
    const again = k === "meta" && !!hi.meta && hi.meta.k === "habit" && st.metaClosed === v.hand; // 看習慣的卡收掉了：付過錢，按這格再打開
    const el = h("button", { type: "button", class: "hdi-item " + (worn(k) ? "lit " : "") + k + (why && !again ? " off" : "") + (n === 0 ? " out" : "") + (st.item === k ? " on" : ""), "aria-label": it.name + (n == null ? "" : `，剩 ${n} ${it.unit || "次"}`) + (again ? "，再看壹次" : why ? "，" + why : ""), "aria-expanded": String(st.item === k), onClick: () => (Date.now() - (st.flipAt || 0) < 600 ? null : again ? ((st.metaClosed = null), act.redraw()) : k === "regret" && !why ? act.use(k) : act.item(st.item === k ? null : k)) },
      h("i", null, deskPic(worn(k) ? "meta-on" : modelOf(hi, k))),
      h("span", { class: "hdi-plate" }, h("span", { class: "hdi-name" }, h("b", null, k === "ring" && window.innerWidth <= 760 ? "戒指" : it.tiny && window.innerWidth <= 1500 ? it.tiny : it.short), n == null ? null : h("em", null, n === 0 ? "用完" : String(n))),
        it.fx ? h("small", { class: "hdi-fx" }, again ? "再看" : it.fx()) : null)); // 短效果：能用的時候亮（決定 0286）
    if (flipped && k0 === "regret") requestAnimationFrame(() => itemFlip(el.querySelector("i"), { back: meta }));
    return el;
  };
  // 左邊看牌用的、右邊其他的；每邊高的排前面（電腦在後排）。沒開的不畫、不留空位
  const side = (cls, ks) => h("div", { class: "hdi-side " + cls }, ks.filter(k => ITEMS[k] && (k !== "ink" || "ink" in hi.why) && (k !== "radio" || v.radio)).map(one));
  return h("div", { class: "hdi-bar desk", role: "group", "aria-label": "牌桌道具" }, st.pick ? writePanel(st, v, act) : st.item ? cardEl(st, v, act) : null, side("l", LOOK), side("r", REST));
}

// ---------- 桌上：看到的牌、誰做了什麼、選看誰 ----------
// 蓋在某張牌上的框。畫完才量得到位置，所以等下壹格
function overCard(card, cls, kid) {
  // 框是下壹格才貼的：先在牌上記壹筆，位子的「長相」才會跟著變，重畫才不會留著舊的那份（casino_keep.js）
  card.dataset.over = (card.dataset.over || "") + cls + (kid ? kid.textContent : "") + ";";
  requestAnimationFrame(() => {
    const wrap = card.closest(".seats-cards"); if (!wrap) return;
    const w = card.offsetWidth, i = [...card.parentNode.children].indexOf(card), me = !!card.closest(".at-me"), deg = -Math.sin(i * 2.3 + (me ? 1 : 3)) * 0.028 * 180 / Math.PI;
    const tall = Math.round(w * 1.4 * Math.cos(0.66)), el = h("span", { class: "hdi-over " + cls, style: `left:0;top:0;width:${w}px;height:${tall}px;rotate:${deg.toFixed(1)}deg` }, kid || null);
    wrap.append(el); // 先放在原點，量它跟那張牌差多少再挪過去
    const c = card.getBoundingClientRect(), o = el.getBoundingClientRect();
    el.style.left = c.left - o.left + "px"; el.style.top = c.top - o.top + (c.height - tall) / 2 + "px";
  });
}
const PUB = { meta: () => "問了眼鏡", choco: () => "吃巧克力", ring: () => "轉戒指", watch: () => "看手錶", us: e => `看了 ${e.toNick} 的牌`, swap: () => "搓牌換了牌" };
// 畫完才量得到位置
const under = (tag, card) => requestAnimationFrame(() => {
  const c = card.getBoundingClientRect(), t = tag.getBoundingClientRect();
  if (c.width && t.width) tag.style.marginLeft = c.left + c.width / 2 - t.left - t.width / 2 + "px";
});
// 電腦版的道具小卡不能蓋住自己的牌。牌的位置跟著籌碼堆、下注跑（真的牌桌比假資料靠右），所以量了再收窄
function fitCard() {
  const c = document.querySelector(".hdi-bar.desk > .hdi-card"); if (!c || innerWidth <= 760) return;
  c.style.width = ""; c.classList.remove("slim");
  const r = c.getBoundingClientRect(), mine = [...document.querySelectorAll(".seats-seat.at-me .cas-hand .cas-card")].map(e => e.getBoundingClientRect());
  if (!mine.some(m => m.right > r.left && m.left < r.right && m.bottom > r.top && m.top < r.bottom)) return;
  const room = c.classList.contains("r") ? r.right - Math.max(...mine.map(m => m.right)) : Math.min(...mine.map(m => m.left)) - r.left;
  const w = Math.max(208, Math.floor(room) - 8); c.style.width = w + "px"; c.classList.toggle("slim", w < 260); // 窄到這樣就不放轉的那張圖，標題不折行
}
// 回傳要加到桌上的東西（元宇宙眼鏡的習慣卡）
export function decorSeats(st, v, seats, act) {
  requestAnimationFrame(fitCard);
  const hi = isGod(v) && v.hi; if (!hi) return null;
  const me = v.seats.find(s => s.me), by = new Map(seats.filter(Boolean).map(el => [el.dataset.uid, el]));
  const card = metaDecor(st, v, by, act);
  const left = radioLeft(v), dj = left && v.radio.by, plate = dj && by.get(dj.uid) && by.get(dj.uid).querySelector(".seats-plate");
  if (plate) { const song = HD_TUNES.find(x => x.id === dj.tune), n = h("i", { class: "hd-note" }, "♪" + (song ? " " + song.name : "")); plate.append(n); setTimeout(() => n.remove(), left); } // 放完前名牌上緣貼著音符和曲名（翊文 12-27）；不做成標籤，才不會跟他說的話疊在壹起
  const tags = new Map(); // 同壹個人同壹手做了兩件事，寫在同壹個標籤裡，不然會疊在壹起只看得到後面那個
  for (const e of hi.pub || []) {
    if (e.k === "radio" || !PUB[e.k]) continue; // 不認得的事（新道具、舊分頁）不寫字，不能讓整桌的標籤斷掉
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
    const up = (v.phase === "over" && v.res && v.res.cards && v.res.cards[g.uid]) || (v.seats.find(x => x.uid === g.uid) || {}).hole || []; // 跟位子畫牌用同壹個來源（ui_casino_holdem_table.js 的 cards）
    if (up[g.idx] >= 0) continue; // 那張牌翻開給大家看了，記號收掉（全下演出還蓋著的時候留著）
    const el = by.get(g.uid), c = el && el.querySelectorAll(".seats-cards .cas-card")[g.idx];
    if (c) overCard(c, "hdi-inked", h("span", { class: "hdi-inkn", role: "img", "aria-label": "你做過記號的牌 " + cardName(g.card) }, cardName(g.card)));
  }
  // 自己做過記號的牌：貼小標，只有自己的畫面有（寫過字的那張已經有「寫著」，不疊）
  if (me && hi.marks) { const mine = by.get(me.uid); if (mine) mine.querySelectorAll(".seats-cards .cas-card").forEach((c, i) => {
    const m = hi.marks.find(x => !x.over && x.card === me.hole[i]);
    if (m && !(hi.relabel && hi.relabel.idx === i)) overCard(c, "hdi-mine", h("span", { class: "hdi-minet" }, h("i", null, "記號"), h("i", null, m.left > 0 ? `剩 ${m.left} 手` : "最後")));
  }); }
  // 自己寫過字的那張：寫了什麼只有自己看得到
  if (hi.relabel && me) { const mine = by.get(me.uid), c = mine && mine.querySelectorAll(".seats-cards .cas-card")[hi.relabel.idx]; if (c) overCard(c, "hdi-wrote", h("span", { class: "hdi-wrotet" }, "寫著 " + cardName(hi.relabel.card))); }
  // 選好要改哪張了：那張牌壹直亮著
  if (st.pick && me && st.pick.k === "relabel" && st.pick.idx != null) { const mine = by.get(me.uid), c = mine && mine.querySelectorAll(".seats-cards .cas-card")[st.pick.idx]; if (c) overCard(c, "hdi-picking"); }
  if (st.pick && me && st.pick.idx == null) {
    if (["swap", "ink", "relabel"].includes(st.pick.k)) { const mine = by.get(me.uid); if (mine) mine.querySelectorAll(".cas-card").forEach((c, i) => { c.classList.add("hdi-pick"); overCard(c, "hdi-picking"); c.dataset.pick = String(i); c.setAttribute("role", "button"); c.tabIndex = 0; c.setAttribute("aria-label", (st.pick.k === "ink" ? "做記號 " : st.pick.k === "relabel" ? "寫假牌 " : "換掉 ") + cardName(me.hole[i])); }); }
    else for (const s of v.seats) if (!s.me && (st.pick.k === "meta" ? !s.leaving : s.st === "in" || s.st === "allin")) { const el = by.get(s.uid); if (el) { el.classList.add("hdi-pick"); el.setAttribute("role", "button"); el.tabIndex = 0; } }
  }
  return card;
}
// 整張桌子只掛一次：在桌上選的那一下
// 小卡開著：點它和道具鈕以外的地方就收起來。那一下不傳給底下（免得順手離桌、邀人），下注的鈕照常按得到。Esc 也收
let outside = null;
function closeOutside(e) {
  const o = outside, st = o && o.area.isConnected && o.state(); if (!st || (!st.item && !st.pick)) return;
  if (e.type === "keydown") { if (e.key === "Escape") o.act.item(null); return; }
  if (!st.item || !document.querySelector(".hdi-card") || e.target.closest(".hdi-card, .hdi-item")) return;
  if (!e.target.closest(".blackjack-acts button")) { e.preventDefault(); e.stopPropagation(); }
  o.act.item(null);
}
export function bindPick(area, state, act) {
  if (!outside && typeof document !== "undefined") { document.addEventListener("click", closeOutside, true); document.addEventListener("keydown", closeOutside); }
  outside = { area, state, act };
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
  const done = over ? [hi.metaOops, hi.west && "剛剛有人戴了隱形眼鏡。", hi.inked && "剛剛有人用過藥水。", hi.edited && "剛剛有人寫過假牌。", hi.inkBack && "沒有人用漂亮國過時款看，退你壹瓶。"].filter(Boolean) : [];
  if (done.length) list.push(h("p", null, done.map(t => h("span", null, t)))); // 併成壹塊：輪流顯示只排得下兩樣
  const saw = (over && hi.inkSeen) || []; // 只有寫的人有：自己壹行、醒目，不跟公布的輪流
  if (!list.length && !saw.length && look) list.push(h("p", { class: "warn" }, hi.relabel && hi.relabel.by ? `${hi.relabel.by} 看了你寫字的那張` : `${look.nick} 看了你的 ${cardName(me.hole[look.idx])}`));
  const main = list.length > 1 ? h("div", { class: "hdi-notes-main two" }, list) : list;
  const mine = saw.length ? h("p", { class: "hdi-seen" }, saw.map(x => h("span", null, `${x.nick} 看了你寫 ${cardName(x.card)} 的那張${x.folded ? "，後來蓋牌了" : ""}。`))) : null;
  if (!mine) return list.length ? h("div", { class: "hdi-notes" + (list.length > 1 ? " two" : ""), role: "status" }, list) : null;
  return h("div", { class: "hdi-notes stack n" + (1 + list.length), role: "status" }, mine, list.length ? main : null); // n：手機輪流顯示幾樣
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

