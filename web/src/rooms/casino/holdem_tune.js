// ================================================================
//  德州賭神版的出場曲：「這桌／怎麼玩」那一頁的選曲列，和有人坐下時放（決定 0274）。
//  自己選哪一首記在伺服器（shared/casino/tune.js）；要不要聽別人的只記在這台機器。
// ================================================================
import { HD_TUNES } from "../../../../shared/casino/tune.js";
import { NUM } from "../../../../shared/core/config.js";
import { h, note, sndFile, sndLoad } from "../../core/ui_dom.js";
import { NET } from "../../core/net_firebase.js";

const HEAR_KEY = "pm-cas-hd-hear";
const MINE_KEY = "pm-cas-hd-tune"; // 還沒有牌桌畫面時（開桌前），照這台機器記得的顯示
const last = () => { try { return localStorage.getItem(MINE_KEY) || ""; } catch (e) { return ""; } };
const keepMine = id => { try { localStorage.setItem(MINE_KEY, id); } catch (e) { /* 存不了就下次再抓 */ } };
const hears = () => { try { return localStorage.getItem(HEAR_KEY) !== "off"; } catch (e) { return true; } };

const fileOf = id => (HD_TUNES.find(x => x.id === id) || {}).file;
const ready = ids => sndLoad([...new Set(ids.map(fileOf).filter(Boolean))]).catch(() => false); // 坐下前先抓好；抓不到就安靜
let others = false; // 現在放的是別人的（關掉「聽別人的」要立刻停）
const play = (id, solo, other) => { others = !!other; if (fileOf(id) || !id) sndFile(fileOf(id) || "", 0.5, { solo, max: NUM.casino.holdem.items.tuneMs / 1000 }); }; // id 空的＝停掉（只有自己按「不放」會傳空的）
// 有人剛坐下就放他那一首。prev 是上一個畫面；justSat＝我剛按了坐下（那次沒有上一個畫面可以比）
export function tuneArrive(prev, v, justSat) {
  const had = prev && prev.pid === v.pid ? new Set(prev.seats.map(s => s.uid)) : null;
  const came = v.seats.filter(s => s.tune && (s.me ? justSat || (had && !had.has(s.uid)) : had && !had.has(s.uid) && hears()));
  ready([v.tune, ...v.seats.map(s => s.tune)]);
  if (came.length) play(came[0].tune, "wait", !came[0].me); // 好幾個人壹起坐下：只放壹首
}
// 有人按了口袋收音機（決定 0275）：放他那首。自己按的壹定聽得到，別人的照「聽別人的」
export function tuneRadio(prev, v) {
  if (v.radio && v.radio.tune) ready([v.radio.tune]);
  if (!prev || !prev.hi || !v.hi || prev.pid !== v.pid || prev.hand !== v.hand) return; // 重整進來不重播
  const e = (v.hi.pub || []).slice((prev.hi.pub || []).length).find(x => x.k === "radio"), me = v.seats.find(s => s.me);
  const mine = !!(e && me && e.uid === me.uid);
  if (e && (mine || hears())) ready([e.tune]).then(() => { if (mine || hears()) play(e.tune, "swap", !mine); }).catch(() => {}); // 聲音出錯不能擋住牌桌
}
// 收音機正在放的那段還剩幾毫秒（v.radio.until 跟 v.now 同壹個時鐘；從這份伺服器資料第壹次畫出來起算）。
// 記在 v.radio 上：畫面每次重畫拿到的 v 是新物件，v.radio 才是伺服器那壹份
const gotAt = new WeakMap();
export function radioLeft(v) {
  if (!v.radio || !v.radio.until) return 0;
  if (!gotAt.has(v.radio)) gotAt.set(v.radio, performance.now());
  return Math.max(0, v.radio.until - v.now - (performance.now() - gotAt.get(v.radio)));
}
// 「聽別人的」是開關，不是曲子：用「直接看牌」那種小圓燈。出場曲那裡和收音機小卡共用這壹顆
export function hearToggle(redraw) {
  const flip = () => { const on = hears(); try { localStorage.setItem(HEAR_KEY, on ? "off" : "on"); } catch (e) { /* 存不了就這次算了 */ } if (on && others) play("", "swap"); redraw(); };
  return h("button", { type: "button", class: "hd-rankkey hdq-see hd-tune-hear" + (hears() ? " on" : ""), "aria-pressed": String(hears()), onClick: flip }, h("i", { "aria-hidden": "true" }), h("span", null, "聽別人的"));
}
// 收音機小卡點歌名：先自己聽，不算這手的那壹次
export const tunePreview = id => { ready([id]).then(() => play(id, "swap")).catch(() => {}); };
// view 是現在的牌桌畫面（開桌前是 null）；redraw 選了、換了以後重畫
export function tunePicker(view, redraw) {
  const mine = view && typeof view.tune === "string" ? view.tune : last();
  if (view && typeof view.tune === "string") keepMine(view.tune); // 看過桌面就記在這台機器，開桌前照它顯示
  ready([mine]);
  const pick = async id => {
    try {
      const r = await NET.call("casinoHoldem", { act: "tune", id, god: true });
      if (!r || !r.ok) return note((r && r.reason) || "沒選到。", "bad");
      keepMine(id); if (view) view.tune = id; redraw();
    } catch (e) { note("沒送出去，再按壹次。", "bad"); }
  };
  const chip = (on, label, go) => h("button", { type: "button", class: "bk-chip" + (on ? " on" : ""), "aria-pressed": String(on), onClick: go }, label);
  return h("div", { class: "hd-tune" },
    h("div", { class: "hd-tune-head" }, h("h4", null, "出場曲"), hearToggle(redraw)),
    h("p", null, "點壹首試聽。下次坐下時，全桌都聽得到。"),
    h("div", { class: "hd-tune-row hd-tune-list" }, [{ id: "", name: "不放" }, ...HD_TUNES].map(x => chip(mine === x.id, x.name, () => { play(x.id, "swap"); pick(x.id); }))));
}

const mineOf = view => (view && typeof view.tune === "string" ? view.tune : last());
// 開桌畫面和坐下以前的那壹條（翊文 12-27「哪裡有音樂可以選?」「再更明顯一點」）：唱片、現在選的歌名、「換壹首」
export function tuneKey(view, open) {
  const song = HD_TUNES.find(x => x.id === mineOf(view));
  return h("button", { type: "button", class: "hd-tunekey", "aria-haspopup": "dialog", onClick: () => open(true) },
    h("img", { class: "hd-tk-disc", src: `${import.meta.env.BASE_URL}casino/desk-vinyl.webp`, alt: "", draggable: "false" }),
    h("span", { class: "hd-tk-name" }, h("small", null, "出場曲"), song ? h("b", null, song.name) : [h("b", { class: "hd-tk-long" }, "還沒選"), h("b", { class: "hd-tk-short" }, "選壹首")]), // 小的那種沒有右邊那顆鈕，沒選的時候直接寫要做什麼
    h("span", { class: "hd-tk-go", "aria-hidden": "true" }, song ? "換壹首 ›" : "選壹首 ›"));
}
// 按了開的選曲卡：裡面就是「怎麼玩」那壹段。點卡片外面、✕、Esc 收起來
let shut = null;
const esc = e => { if (e.key === "Escape" && shut && document.querySelector(".hd-tunewrap")) shut(false); };
export function tuneSheet(view, redraw, open) {
  if (!shut) document.addEventListener("keydown", esc);
  shut = open;
  return h("div", { class: "hd-tunewrap", onClick: e => { if (e.target === e.currentTarget) open(false); } },
    h("div", { class: "hd-tunecard", role: "dialog", "aria-label": "出場曲" }, h("button", { type: "button", class: "hdi-x", "aria-label": "收起來", onClick: () => open(false) }, "✕"), tunePicker(view, redraw)));
}
