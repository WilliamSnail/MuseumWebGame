// ================================================================
//  賭場的餐車（12-25 重新設計，翊文選「甲」）：上面是檯面（托盤、刷卡機），下面是菜單，壹按就買。
//  檯面有兩層：平面的（css，壹定有）和立體的（casino_diner_3d.js，有顯示卡才載入，蓋在上面）。
//  字都不在立體畫面裡：黑板、買到什麼、菜單都是壹般的字。刷卡只是演出，扣的是手上的籌碼，畫面不要寫成從存款扣。
//  貴的（珍藏品那壹區）第壹下變成「確定買？」，再按才買。價錢、機率、效果都在 shared/casino/，這裡只畫。
//  菜單下面「牌桌用的」：德州賭神版的道具（shared/casino/truck_items.js）。伺服器沒給 truck 就沒有這段。買了進道具，不進體力那套。
//  再下面「戒指、手錶」：買壹次永久、可以換戴。伺服器沒給 rings（開關關著）就沒有這段。小圖和托盤上的立體樣子跟牌桌同壹套（item-ring-款式.webp、holdem_rings_3d.js）。
//  登記成 ADDONS.casinoDiner = { pane, note }（ui_casino.js 的餐車頁籤和右欄叫它）。樣子在 css/rooms/casino/diner.css（dn-）
// ================================================================
import { CAS_HALL_NOTES, CAS_MENU, CAS_PEDDLER, CAS_TEXT } from "../../../../shared/casino/text.js";
import { casFill, casNum, casPayLevel } from "../../../../shared/casino/core.js";
import { NUM } from "../../../../shared/core/config.js";
import { casFoodWords } from "../../../../shared/casino/wallet.js";
import { todayStr } from "../../../../shared/core/logic.js";
import { ADDONS, markText } from "../../core/ui_core.js";
import { NPC_ROSTER } from "../../../../shared/npc/roster.js";
import { UI, btn, h, holdFor, icon, note, snd, sndFile } from "../../core/ui_dom.js";
import { armTwice, disarm } from "../../core/ui_twice.js";
import { gpuOk } from "../../fx/gl_ok.js";
import { itemInfo } from "./holdem_items_ui.js";
import { PEDDLER_SVG } from "./peddler_art.js";
import { itemPic, ringKey } from "./holdem_item_fx.js";
import { HOLD_MS, solid3d } from "../../fx/gl_warm.js";
import { giverTaskLine } from "../../panels/ui_story.js";
import { giverTap } from "../../panels/ui_tasks.js";
import { casinoAct, casinoRefresh, casinoState, wideSide } from "./ui_casino.js";

const PRICEY = 100000, SHOW_MAX = [2500, 3800, 5600]; // 比這個貴的要按兩次；演出最多等這麼久（毫秒，照排場 casPayLevel 三級），卡住了也不會擋著不能買
const isPricey = it => !!it.ticket || it.price > PRICEY;
const GROUPS = [["小點心", it => !isPricey(it) && it.price <= 100], ["正餐", it => !isPricey(it) && it.price > 100], ["珍藏品", isPricey]];
const phone = () => window.innerWidth <= 760;

// ---------- 檯面 ----------
const solid = solid3d("餐車", async () => (gpuOk() ? import("./casino_diner_3d.js") : null));
let T = null; // 這次進賭場的檯面：{ S, ctl 立體的（null＝用平面的）, host, late 等太久了 }
function stage3d(host) {
  const S = casinoState();
  if (!T || T.S !== S) { if (T && T.ctl) T.ctl.end(); T = { S, ctl: null, host, asked: false, late: false }; }
  const me = T; me.host = host;
  if (me.ctl) { me.ctl.move(host); host.classList.add("dn-3d"); return; }
  if (me.late || !gpuOk()) return;
  host.classList.add("dn-hold"); // 還沒好：先放空的檯子，不要先看到平面的再換掉
  if (me.asked) return;
  me.asked = true;
  setTimeout(() => { if (T === me && !me.ctl) { me.late = true; me.host.classList.remove("dn-hold"); } }, HOLD_MS);
  solid.ready().then(x => x && T === me && casinoState() === S ? x.dinerStage(me.host) : null).catch(() => null).then(ctl => {
    if (T !== me || casinoState() !== S) { if (ctl) ctl.end(); return; }
    me.host.classList.remove("dn-hold");
    if (!ctl) { me.late = true; return; }
    me.ctl = ctl; ctl.show(S.dinerLast || null); ctl.move(me.host); me.host.classList.add("dn-3d");
  });
}
// 賭場關掉、換頁籤：立體的收掉，不佔記憶體（下次進來再做壹份）
export function dinerLeave() { if (T) T.S.dinerBig = false; if (T && T.ctl) T.ctl.end(); T = null; }

function stage(S, w) {
  const got = S.dinerGot, it = got && (CAS_MENU.find(x => x.id === got.id) || tkThing(got.id) || rgThing(got.id, S));
  const host = h("div", { class: "dn-host", "aria-hidden": "true" },
    h("div", { class: "dn-awning" }), h("div", { class: "dn-lights" }), h("div", { class: "dn-counter" }),
    h("div", { class: "dn-tray" }, h("img", { src: "/diner/prop-tray.webp", alt: "" }), it ? h("img", { class: "dn-food" + (got.fresh ? " dn-in" : ""), src: it.src || `/diner/m-${it.id}.webp`, alt: "" }) : null),
    h("img", { class: "dn-reader", src: "/diner/m-reader.webp", alt: "" }), S.dinerBlack ? h("div", { class: "dn-black" }, "yuga bot bank") : null);
  host.board = !phone(); // 立體的那層照這個排：有黑板就把托盤和刷卡機放右邊
  const say = h("div", { class: "dn-got", role: "status" }, it ? [h("b", null, it.line || it.name), got.words.map(x => fxChip(x))] : null);
  if (got) got.fresh = false;
  const el = h("div", { class: "dn-stage" + (S.dinerBig ? " dn-big" : ""), onclick: () => { if (T && T.ctl) T.ctl.skip(); } }, host, phone() ? null : h("div", { class: "dn-board" }, h("div", null, words(S, w, true))), say);
  stage3d(host);
  return el;
}
// 現在在餐車的旅客說一句（決定 0254）：誰在餐車看大廳那份（UI.hallIn.diner），不另外問伺服器；沒有人、沒寫台詞就不出現
function guestSay(S, kind) {
  const at = (UI.hallIn && UI.hallIn.diner) || [], list = NPC_ROSTER.filter(n => at.includes(n.id) && n.food);
  if (!list.length) { S.dinerGuest = null; return; }
  const g = S.dinerGuest, n = list.find(x => g && x.id === g.id) || list[Math.floor(Math.random() * list.length)];
  if (kind === "hi" && g && g.id === n.id) return; // 同一位不重複打招呼
  const rich = kind === "hi" && ((UI.hallIn && UI.hallIn.rich) || []).includes(n.id) && n.food.lines.rich; // 今天剛補到錢：打招呼換那一組
  const L = rich || n.food.lines[kind];
  S.dinerGuest = { id: n.id, text: `${n.name}：「${L[Math.floor(Math.random() * L.length)]}」` };
}
const guestLine = S => (S.dinerGuest ? h("p", { class: "dn-guest" }, S.dinerGuest.text) : null);
// 黑板上的字：平常是說明；買完換成收銀說的話（抽到券沒有、為什麼只加這麼多）
function words(S, w, wide) {
  const left = h("p", { class: "dn-stat" }, markText(`今天還能加心情 ${w.foodMoodLeft} 點、理智 ${w.foodSanLeft} 點。`));
  guestSay(S, "hi");
  if (S.dinerLines.length) return [S.dinerLines.map(l => h("p", { class: "dn-line" }, l)), guestLine(S), left];
  const low = wide && (window.innerHeight <= 760 || window.innerWidth <= 1200); // 矮的筆電、窄的視窗：黑板放不下整段，換短的
  const open = h(wide || !(w.opened > 0) ? "p" : "span", { class: w.opened > 0 ? "dn-open" : "dn-open dn-warn" }, w.opened > 0 ? "今天的大禮包開過了，吃東西有機會抽到券。" : "今天還沒開大禮包：先到「大禮包」開壹包，吃東西才抽得到券、才買得到券。");
  const rule = [h("p", { class: "dn-say" }, casFill(CAS_TEXT.dinerHello, { name: CAS_TEXT.dealer }), "。"), h("p", { class: "dn-stat" }, markText(low ? "吃東西加**心情**，啤酒、白蘭地也加**理智**。" : "吃東西會加**心情**，啤酒和白蘭地還會加**理智**。"))];
  const short = w.opened > 0 ? open : h("span", { class: "dn-open dn-warn" }, "還沒開大禮包：吃東西抽不到券，也買不到券。"); // 短的壹句：手機（整段收在「說明」裡）、矮的筆電
  if (wide) return [guestLine(S), rule, left, low ? short : open];
  return [guestLine(S), h("details", { class: "dn-more" }, h("summary", null, short, h("u", null, "說明")), rule, left, w.opened > 0 ? null : open)];
}

// ---------- 菜單 ----------
const fxChip = x => h("span", { class: "dn-chip" }, h("i", { class: "dn-ico " + (x.startsWith("理智") ? "san" : "mood"), "aria-hidden": "true" }), markText(x));
function card(it, S, w) {
  const lack = w.chips < it.price, locked = it.ticket && !(w.opened > 0), off = lack || locked;
  const b = btn(lack ? "籌碼不夠" : locked ? "先開大禮包" : "買", () => { if (isPricey(it) ? twice.press() : (disarm(), true)) buy(it); }, "primary small dn-buy", { disabled: off || S.busy ? true : null, "aria-label": off ? null : `買${it.name}` });
  const twice = armTwice(b, { ms: 3000, on: e => { e.textContent = "確定買？"; e.classList.add("dn-sure"); e.setAttribute("aria-label", `確定買${it.name}？${casNum(it.price)} 籌碼`); }, off: e => { e.textContent = "買"; e.classList.remove("dn-sure"); e.setAttribute("aria-label", `買${it.name}`); } });
  return h("li", { class: "dn-card" + (off ? " dn-off" : ""), "data-food": it.id },
    h("img", { class: "dn-pic", src: `/diner/m-${it.id}.webp`, alt: "", loading: "lazy" }),
    h("b", { class: "dn-name" }, it.name),
    h("span", { class: "dn-fx" }, it.ticket ? h("span", { class: "dn-chip" }, h("i", { class: "dn-ico ticket", "aria-hidden": "true" }), "壹定拿到") : casFoodWords(it).map(fxChip)),
    it.ticket ? null : h("details", { class: "dn-odds" }, h("summary", null, h("i", { class: "dn-ico ticket", "aria-hidden": "true" }), "有機會抽到券"), h("span", null, `${it.odds}% 機率抽到大禮包券`)),
    h("span", { class: "dn-price" }, h("i", { class: "dn-coin", "aria-hidden": "true" }), casNum(it.price)), b);
}
// 貴的有排場：檯面捲到看得到（戒指、手錶排在很下面，不捲就整段都沒看到）。直接到位，因為買的時候整頁會重畫，用滑的會被蓋掉
function showStage() {
  const el = document.querySelector(".dn-stage"), body = el && el.closest(".cas-body"), up = body ? el.getBoundingClientRect().top - body.getBoundingClientRect().top - 4 : 0;
  if (up < 0) body.scrollTop += up;
}
// 演完捲回剛剛按「買」的那壹格，放在按的時候那個高度：看得到它變成「你有了」，也不用重新往下找。那壹格本來就整張看得到、或演的時候玩家自己捲過，就不動
const cardIn = id => { const c = document.querySelector(`.dn-card[data-food="${id}"]`), body = c && c.closest(".cas-body"); return body ? { body, box: c.getBoundingClientRect(), top: c.getBoundingClientRect().top - body.getBoundingClientRect().top } : null; };
const FADE = 40; // 內文最下面這麼高是淡掉的，不算看得到
function backToCard(id, was) {
  const c = cardIn(id); if (!c || Math.abs(c.body.scrollTop - was.stage) > 4) return;
  if (c.top >= 0 && c.top + c.box.height <= c.body.clientHeight - FADE) return;
  c.body.scrollTo({ top: c.body.scrollTop + c.top - Math.max(0, Math.min(was.top, c.body.clientHeight - FADE - c.box.height)), behavior: "smooth" });
}
// 刷卡、叫伺服器、演完（吃的和牌桌用的共用）
async function swipe(id, price, act, data, won) {
  const S = casinoState(), key = document.activeElement && document.activeElement.matches(".dn-buy:focus-visible");
  if (!S || S.busy) return;
  const lv = casPayLevel(price), max = SHOW_MAX[lv], paid = () => { snd("coin"); if (won.before) won.before(); }; // 錢幣聲、倒酒聲跟著「付好了」
  let done; const ok = new Promise(r => { done = r; }), show = T && T.ctl ? T.ctl.pay(id, price, ok, paid) : null; // 按下去卡就過去；伺服器說好了才亮綠燈
  const flat = !show && lv, since = Date.now(); S.dinerBlack = !!flat; if (lv) S.dinerBig = true; // 沒有立體的：平面的黑金卡靠過去（stage 畫）。dinerBig：戒指手錶那頁的檯面平常比較矮，貴的拉回原來的高度，換頁籤才收回去（看著的時候收，下面的卡片會跳）
  const at = lv && cardIn(id), was = at && { top: at.top, stage: 0 }; if (lv) { showStage(); if (was) was.stage = at.body.scrollTop; }
  await casinoAct(act, data, async r => {
    done(true);
    if (flat) await holdFor(Math.max(0, 1000 - (Date.now() - since)));
    S.dinerBlack = false; if (!show) paid();
    if (show) { await Promise.race([show, holdFor(max)]).catch(() => {}); if (T && T.ctl) T.ctl.skip(); } // 很慢的機器演不完：直接跳到最後的樣子，不要牌子寫買到了、檯面還在感應
    S.dinerLast = id; won(r);
  });
  done(false); S.dinerBlack = false; document.querySelectorAll(".dn-black").forEach(x => x.remove()); // 沒買成：卡收回去（買成了這行沒有作用）
  if (show) Promise.race([show, holdFor(max)]).catch(() => {}).then(() => { if (T && T.ctl && !(casinoState() || {}).busy) T.ctl.skip(); if (was && casinoState() === S) backToCard(id, was); }); // 收太久也直接收好
  else if (was) backToCard(id, was);
  if (key) { const b = document.querySelector(`.dn-card[data-food="${id}"] .dn-buy`); if (b) b.focus({ preventScroll: true }); } // 用鍵盤買的：畫面重畫以後游標還在同壹顆
}
function buy(it) {
  const S = casinoState();
  const won = r => {
    const skip = [casFill(CAS_TEXT.dinerHello, { name: CAS_TEXT.dealer }), it.line];
    S.dinerLines = (r.lines || []).filter(l => !skip.includes(l));
    guestSay(S, "buy");
    S.dinerGot = { id: it.id, fresh: true, words: [r.mood ? `心情 **+${r.mood}**` : "", r.san ? `理智 **+${r.san}**` : ""].filter(Boolean) };
    if (r.mood) note(`心情 +${r.mood}${r.san ? `，理智 +${r.san}` : ""}`, "good");
    else if (r.san) note(`理智 +${r.san}`, "good");
    ADDONS.casinoCelebrate(r.ach);
  };
  won.before = () => { if (it.icon === "cup") { sndFile("pouring", 0.45); setTimeout(() => sndFile("bubbles", 0.22), 2600); } }; // 飲料：倒水聲，倒完再冒壹點泡（11-16 翊文，Pixabay「Pouring Water」）
  return swipe(it.id, it.price, "buy", { item: it.n }, won);
}

// ---------- 牌桌用的 ----------
const UNIT = { choco: "塊", ink: "瓶", west: "副", us: "副" };
const money = n => (n >= 10000 && n % 10000 === 0 ? `${n / 10000} 萬` : casNum(n));
// 托盤上的那壹樣（id 是 "tk-choco"）
function tkThing(id) {
  const k = String(id).startsWith("tk-") ? id.slice(3) : null, I = k && itemInfo(k);
  return I ? { id, src: I.icon().src, line: k === "meta" ? `買到${I.name}。` : `買到壹${UNIT[k]}${I.name}。` } : null;
}
function tkCard(x, S) {
  const I = itemInfo(x.k), u = UNIT[x.k], left = Math.max(0, x.perDay - x.had), why = String(x.why || "").replace(/。$/, ""), pricey = x.price > PRICEY;
  const b = btn(why || "買", () => { if (pricey ? twice.press() : (disarm(), true)) buyItem(x); }, "primary small dn-buy", { disabled: why || S.busy ? true : null, "aria-label": why ? null : `買${I.name}` });
  const ask = `${money(x.price)}，買壹${u}？`;
  const twice = armTwice(b, { ms: 3000, on: e => { e.textContent = ask; e.classList.add("dn-sure"); e.setAttribute("aria-label", `${I.name}：${ask}`); }, off: e => { e.textContent = "買"; e.classList.remove("dn-sure"); e.setAttribute("aria-label", `買${I.name}`); } });
  const pic = I.icon(); pic.classList.add("dn-pic");
  return h("li", { class: "dn-card dn-tkc" + (why ? " dn-off" : ""), "data-food": "tk-" + x.k }, pic,
    h("b", { class: "dn-name" }, I.name),
    h("span", { class: "dn-tkd" }, I.say().join("")),
    h("span", { class: "dn-tkn" }, h("span", null, `今天還可以買 ${left} ${u}`), h("span", null, `你有 ${x.have}`)),
    h("span", { class: "dn-price" }, h("i", { class: "dn-coin", "aria-hidden": "true" }), casNum(x.price)), b);
}
function tkSection(S) {
  const list = (S.truck || []).filter(x => itemInfo(x.k)); // 小卡還沒做的那樣不列
  return list.length ? h("section", { class: "dn-tk" }, h("h3", null, "牌桌用的", h("small", null, "只能在德州的賭神版用")), h("ul", { class: "dn-cards" }, list.map(x => tkCard(x, S)))) : null;
}
// 這壹下的代號：回覆掉了重送同壹個，伺服器不會多扣
const pressId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
function buyItem(x) {
  const id = "tk-" + x.k, S = casinoState();
  return swipe(id, x.price, "truckItem", { k: x.k, had: x.had, day: x.day, id: pressId() }, () => {
    const now = (S.truck || []).find(y => y.k === x.k);
    S.dinerLines = []; S.dinerGot = { id, fresh: true, words: now ? [`身上有 ${now.have}`] : [] };
    note(tkThing(id).line, "good");
  });
}

// ---------- 元宇宙眼鏡（決定 0288；shared/casino/holdem_meta.js）。伺服器給了 S.meta 才有 ----------
function metaSection(S) {
  const x = S.meta; if (!x) return null;
  const why = String(x.why || "").replace(/。$/, ""), I = itemInfo("meta");
  let act = null;
  if (!x.owned) {
    const b = btn(why || "買", () => { if (twice.press()) buyMeta(x); }, "primary small dn-buy", { disabled: why || S.busy ? true : null, "aria-label": why ? null : `買${I.name}` });
    const twice = armTwice(b, { ms: 3000, on: e => { e.textContent = "確定？不能賣回"; e.classList.add("dn-sure"); e.setAttribute("aria-label", `確定買${I.name}？${bigMoney(x.price)} 籌碼，不能賣回`); }, off: e => { e.textContent = "買"; e.classList.remove("dn-sure"); e.setAttribute("aria-label", `買${I.name}`); } });
    act = b;
  }
  const pic = I.icon(); pic.classList.add("dn-pic");
  return h("section", { class: "dn-tk dn-meta" }, h("h3", null, "元宇宙", h("small", null, "德州的賭神版用")), h("ul", { class: "dn-cards" },
    h("li", { class: "dn-card dn-tkc" + (!x.owned && why ? " dn-off" : ""), "data-food": "tk-meta" }, pic,
      h("b", { class: "dn-name" }, I.name, h("small", null, "加州舊金山元宇宙製造")),
      h("span", { class: "dn-tkd" }, "小助理講勝算，偶爾會講錯；也能看對手今晚的習慣。問過的那手名牌會發光，全桌看得到。"),
      h("span", { class: "dn-tkn" }, h("span", null, `每問壹次收 ${x.askBB} 個大盲，壹天最多 ${x.perDay} 次`), h("span", null, "買壹次永久，不能賣回也不能送")),
      x.owned ? h("span", { class: "dn-price dn-have" }, "你有了") : h("span", { class: "dn-price" }, h("i", { class: "dn-coin", "aria-hidden": "true" }), bigMoney(x.price)), act)));
}
function buyMeta(x) {
  const id = "tk-meta", S = casinoState();
  return swipe(id, x.price, "metaBuy", { id: pressId() }, () => { S.dinerLines = []; S.dinerGot = { id, fresh: true, words: [] }; note(tkThing(id).line, "good"); });
}

// ---------- 餐車旁邊兜售眼鏡的客人（決定 0274；shared/casino/peddler.js） ----------
// 他在的時候伺服器才給 S.ped，不在就整段沒有。不是餐車的人，放在檯面下面、哪壹頁都看得到
function pedCard(x, S) {
  const I = itemInfo(x.k), why = String(x.why || ""), price = x.price == null ? "—" : casNum(x.price), usd = NUM.casino.peddler.goods[x.k].usd;
  const done = pedDone(x), say = done ? "今晚買過了" : why === "籌碼不夠。" ? "籌碼不夠" : "買"; // 這兩種原因寫在鈕上，不另外寫壹行
  const b = btn(say, () => { if (twice.press()) buyPed(x); }, "primary small dn-buy", { disabled: why || S.busy ? true : null, "aria-label": `買${I.name}` });
  const twice = armTwice(b, { ms: 3000, on: e => { e.textContent = `${money(x.price)}，買壹副？`; e.classList.add("dn-sure"); e.setAttribute("aria-label", `${I.name}：${money(x.price)}，買壹副？`); }, off: e => { e.textContent = "買"; e.classList.remove("dn-sure"); e.setAttribute("aria-label", `買${I.name}`); } });
  const pic = I.icon(); pic.classList.add("dn-pic");
  return h("li", { class: "dn-card dn-tkc" + (why ? " dn-off" : "") + (done ? " dn-done" : ""), "data-food": "tk-" + x.k }, pic,
    h("b", { class: "dn-name" }, I.name, h("small", null, I.sub), I.tag ? h("span", { class: "dn-tag" }, icon("sparkle"), I.tag) : null),
    h("span", { class: "dn-tkd" }, I.say().join("")),
    h("span", { class: "dn-tkn" }, h("span", null, `壹副可以用 ${x.n} 次`), why && say === "買" ? h("span", null, why) : null),
    h("span", { class: "dn-price" }, h("i", { class: "dn-coin", "aria-hidden": "true" }), price, usd ? h("small", null, `標價 ${casNum(usd / 10000)} 萬美金`) : null), b);
}
const pedDone = x => String(x.why || "").startsWith("今天已經買過");
// 他說哪壹句：剛買的照款式，之後照今晚買過了、錢不夠、招呼。同壹種狀況裡不換句
function pedSay(S, list) {
  const got = S.pedGot, kind = got ? got : list.every(pedDone) ? "again" : list.every(x => x.why === "籌碼不夠。") ? "poor" : "hello";
  if (!S.pedLine || S.pedLine.kind !== kind) { const L = CAS_PEDDLER[kind]; S.pedLine = { kind, text: L[Math.floor(Math.random() * L.length)] }; }
  return S.pedLine.text;
}
const pedPic = () => { const el = h("span", { class: "npc-face dn-pedman", "aria-hidden": "true" }); el.innerHTML = PEDDLER_SVG; return el; };
function pedSection(S) {
  const list = ((S.ped && S.ped.goods) || []).filter(x => itemInfo(x.k));
  return list.length ? h("section", { class: "dn-tk dn-ped" }, h("div", { class: "dn-pedhead" }, pedPic(), h("h3", null, "精品部的客人", h("small", null, `「${pedSay(S, list)}」`))),
    h("p", { class: "dn-pedrule" }, `壹個人壹晚最多壹副。德州的賭神版用，兩種眼鏡合起來每 ${NUM.casino.holdem.items.every} 手能用壹次。`), h("ul", { class: "dn-cards" }, list.map(x => pedCard(x, S)))) : null;
}
function buyPed(x) {
  const id = "tk-" + x.k, S = casinoState();
  return swipe(id, x.price, "peddler", { k: x.k }, () => { S.pedGot = x.k; S.dinerLines = []; S.dinerGot = { id, fresh: true, words: [`多了 ${x.n} 次`] }; note(tkThing(id).line, "good"); });
}

// ---------- 戒指、手錶（NUM.casino.rings；伺服器給的 S.rings） ----------
const SURE = 1000000; // 這個價錢起按買要再問壹次（不能賣回，手機滑的時候容易誤按）
const bigMoney = n => (n >= 100000000 && n % 10000000 === 0 ? `${n / 100000000} 億` : n % 10000 === 0 ? `${casNum(n / 10000)} 萬` : casNum(n));
const rgPic = k => itemPic(ringKey(k))();
const who = id => ((NPC_ROSTER.find(n => n.id === id) || {}).name || "").replace(/^.+的/, ""); // 「阿偉的阿嬤」寫「阿嬤」
// 功效壹句：只寫誰比較會信、多幾秒，不寫機率
function rgSay(x) {
  if (x.watch) return `輪到你的時候多 ${x.secs} 秒。`;
  if (!x.like) return "開幕送的，沒有加成。";
  const R = NUM.casino.rings.list[x.k] || {};
  const base = x.like === "all" ? "所有旅客都比較會信。" : x.like.length >= 4 ? "四位常客都比較會信。" : `${x.like.map(who).join("、")}比較會信。`;
  return base + (R.doubt ? "你被抓到騙人，旅客比較快忘記。" : "") + (R.extra ? "壹天還能多轉壹次。" : "");
}
function rgThing(id, S) {
  const x = String(id).startsWith("tk-ring-") && (S.rings || []).find(y => y.k === id.slice(8));
  return x ? { id, src: rgPic(x.k).src, line: `${x.name}，戴上了。` } : null;
}
function rgCard(x, S) {
  const why = String(x.why || "").replace(/。$/, "");
  let act;
  if (x.worn && x.watch) act = h("span", { class: "dn-wornrow" }, btn("拿下來", () => takeOffWatch(x), "ghost small dn-buy", { disabled: S.busy ? true : null, "aria-label": `拿下${x.name}` }), h("span", { class: "dn-worn" }, "戴著")); // 手錶可以不戴；戒指拿不掉，換回玉尾戒就好
  else if (x.worn) act = h("span", { class: "dn-worn" }, "戴著");
  else if (x.owned) { const word = (S.rings || []).some(y => y.worn && !y.watch === !x.watch) ? "換戴" : "戴上"; act = btn(word, () => wearRing(x), "primary small dn-buy", { disabled: S.busy ? true : null, "aria-label": `${word}${x.name}` }); } // 手錶拿下來以後沒得「換」，寫戴上
  else {
    const b = btn(why || "買", () => { if (x.price >= SURE ? twice.press() : (disarm(), true)) buyRing(x); }, "primary small dn-buy", { disabled: why || S.busy ? true : null, "aria-label": why ? null : `買${x.name}` });
    const ask = "確定？不能賣回";
    const twice = armTwice(b, { ms: 3000, on: e => { e.textContent = ask; e.classList.add("dn-sure"); e.setAttribute("aria-label", `確定買${x.name}？${bigMoney(x.price)} 籌碼，不能賣回`); }, off: e => { e.textContent = "買"; e.classList.remove("dn-sure"); e.setAttribute("aria-label", `買${x.name}`); } });
    act = b;
  }
  const pic = rgPic(x.k); pic.classList.add("dn-pic");
  return h("li", { class: "dn-card dn-rg" + (x.worn ? " dn-on" : "") + (!x.owned && why ? " dn-off" : ""), "data-food": "tk-ring-" + x.k },
    pic,
    h("b", { class: "dn-name" }, x.name),
    h("span", { class: "dn-tkd" }, rgSay(x)),
    x.owned ? h("span", { class: "dn-price dn-have" }, "你有了") : h("span", { class: "dn-price" }, h("i", { class: "dn-coin", "aria-hidden": "true" }), bigMoney(x.price)), act);
}
function rgSection(S) {
  const list = (S.rings || []).filter(x => x.owned || (x.price != null && x.k !== "jade")); // 還沒定價的、沒領到的玉尾戒不列
  if (!list.some(x => x.k !== "jade")) return null;
  const group = (title, rows, tip) => (rows.length ? [h("h4", null, title, tip ? h("small", null, tip) : null), h("ul", { class: "dn-cards" + (rows[0].watch ? " dn-watches" : "") }, rows.map(x => rgCard(x, S)))] : null);
  return h("section", { class: "dn-tk dn-rgs" }, h("h3", null, "戒指、手錶", h("small", null, "德州的賭神版戴")),
    h("p", { class: "dn-rule" }, "戒指、手錶可以各戴壹只，別人看得到。買壹次永久，不能賣回，也不能送。轉戒指的時候，卡片上寫的旅客比較會信。旅客壹天理戒指的次數有限；自己有下注的那手轉才有用。"),
    group("戒指", list.filter(x => !x.watch)), group("手錶", list.filter(x => x.watch), "可以跟巧克力加在壹起"));
}
function buyRing(x) {
  const id = "tk-" + ringKey(x.k), S = casinoState(); // tk-：托盤上用道具那套立體（casino_diner_3d.js）
  return swipe(id, x.price, "ringBuy", { k: x.k, id: pressId() }, () => {
    S.dinerLines = []; S.dinerGot = { id, fresh: true, words: [] }; // 不放小牌子：那是心情、理智用的圖示
    note(`買到${x.name}，已經戴上。`, "good");
  });
}
function wearRing(x) {
  disarm();
  return casinoAct("ringWear", { k: x.k }, r => { if (r.wore && r.wore.note) note(r.wore.note, "good"); }); // 只有坐在德州桌時伺服器才回話；卡片自己會換成「戴著」
}

function takeOffWatch(x) {
  disarm();
  return casinoAct("ringWear", { k: "nowatch" }, r => { if (r.wore && r.wore.note) note(r.wore.note, "good"); });
}

// ---------- 堂主的字條 ----------
function hallNote() {
  const d = todayStr(); let k = 0; for (const c of d) k = (k * 31 + c.charCodeAt(0)) % 9973;
  const gl = giverTaskLine("hall", "casino"); // 今天有堂主交代的任務：字條寫那壹句（內容檔的台詞）；做完換成回話。沒有才用壹天壹句的老字條
  const txt = gl ? gl.text : CAS_HALL_NOTES[k % CAS_HALL_NOTES.length];
  const body = h("div", { class: "dn-note-t" }, h("p", null, txt), giverTap(h("small", null, "——堂"), "hall"), h("img", { class: "dn-cup", src: "/diner/prop-cup.webp", alt: "", title: "多留了壹杯，不說是給誰的" }));
  const el = h("details", { class: "dn-note" }, h("summary", null, icon("scroll"), h("span", null, "堂主的字條")), body);
  if (!phone()) el.open = true; // 電腦攤開；手機收成壹個便條，點了才展開
  const pair = ADDONS.giverPair ? ADDONS.giverPair("餐車") : null; // 堂主和郵差／荷官在餐車串門子（11-22）
  return pair ? h("div", null, el, pair) : el;
}

// 戒指手錶開賣以後分三頁（不然手機要滑過十幾張卡）；沒開賣照舊壹頁到底。選的那頁記在 S.dinerTab，買完、換戴後留在原頁
// 每頁放那頁賣的東西的小圖（翊文 12-27：不要只寫字）
const TAB_PIC = { food: () => h("img", { src: "/diner/m-feast.webp", alt: "" }), truck: () => itemPic("choco")(), rings: () => rgPic("ruby") };
function dinerTabs(S, list, cur) {
  return h("div", { class: "dn-tabs", role: "tablist", "aria-label": "精品部賣的東西" }, list.map(([id, name]) => h("button", { type: "button", role: "tab", class: "dn-tab" + (id === cur ? " on" : ""), "aria-selected": String(id === cur), onclick: () => { if (S.dinerTab === id) return; S.dinerBig = false; disarm(); S.dinerTab = id; casinoRefresh(); } }, TAB_PIC[id](), h("span", null, name))));
}
function pane() {
  const S = casinoState(), w = S.w, menu = CAS_MENU.filter(it => !it.redirect), tk = tkSection(S), mt = metaSection(S), rg = rgSection(S);
  const tabs = rg ? [["food", "餐車"], (tk || mt) && ["truck", "牌桌用的"], ["rings", "戒指手錶"]].filter(Boolean) : null;
  const cur = tabs && tabs.some(t => t[0] === S.dinerTab) ? S.dinerTab : "food", show = id => !tabs || cur === id;
  return h("div", { class: "dn" + (cur === "rings" && tabs ? " dn-at-rings" : "") }, tabs ? dinerTabs(S, tabs, cur) : null, stage(S, w),
    phone() ? h("div", { class: "dn-info" }, words(S, w, false)) : null,
    pedSection(S),
    show("food") ? h("div", { class: "dn-groups" }, GROUPS.map(([title, test], i) => h("section", { class: "dn-group dn-g" + i }, h("h3", null, title), h("ul", { class: "dn-cards" }, menu.filter(test).map(it => card(it, S, w)))))) : null,
    show("truck") ? tk : null,
    show("truck") ? mt : null,
    show("rings") ? rg : null,
    wideSide() ? null : hallNote()); // 寬的放右欄（ui_casino.js 的 sideCol）
}
ADDONS.casinoDiner = { pane, note: hallNote, leave: dinerLeave };
