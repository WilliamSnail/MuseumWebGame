// ================================================================
//  德州賭神版的出場曲：「這桌／怎麼玩」那一頁的選曲列，和有人坐下時放（決定 0274）。
//  自己選哪一首記在伺服器（shared/casino/tune.js）；要不要聽別人的只記在這台機器。
// ================================================================
import { HD_TUNES } from "../../../../shared/casino/tune.js";
import { h, note, snd } from "../../core/ui_dom.js";
import { NET } from "../../core/net_firebase.js";

const HEAR_KEY = "pm-cas-hd-hear";
const MINE_KEY = "pm-cas-hd-tune"; // 還沒有牌桌畫面時（開桌前），照這台機器記得的顯示
const last = () => { try { return localStorage.getItem(MINE_KEY) || ""; } catch (e) { return ""; } };
const keepMine = id => { try { localStorage.setItem(MINE_KEY, id); } catch (e) { /* 存不了就下次再抓 */ } };
const hears = () => { try { return localStorage.getItem(HEAR_KEY) !== "off"; } catch (e) { return true; } };

// 有人剛坐下就放他那一首。prev 是上一個畫面；justSat＝我剛按了坐下（那次沒有上一個畫面可以比）
export function tuneArrive(prev, v, justSat) {
  const had = prev && prev.pid === v.pid ? new Set(prev.seats.map(s => s.uid)) : null;
  const came = v.seats.filter(s => s.tune && (s.me ? justSat || (had && !had.has(s.uid)) : had && !had.has(s.uid) && hears()));
  if (came.length) snd("tune_" + came[0].tune);
}
// view 是現在的牌桌畫面（開桌前是 null）；redraw 選了、換了以後重畫
export function tunePicker(view, redraw) {
  const mine = view && typeof view.tune === "string" ? view.tune : last();
  if (view && typeof view.tune === "string") keepMine(view.tune); // 看過桌面就記在這台機器，開桌前照它顯示
  const pick = async id => {
    try {
      const r = await NET.call("casinoHoldem", { act: "tune", id, god: true });
      if (!r || !r.ok) return note((r && r.reason) || "沒選到。", "bad");
      keepMine(id); if (view) view.tune = id; redraw();
    } catch (e) { note("沒送出去，再按壹次。", "bad"); }
  };
  const chip = (on, label, go) => h("button", { type: "button", class: "bk-chip" + (on ? " on" : ""), "aria-pressed": String(on), onClick: go }, label);
  // 「聽別人的」是開關，不是曲子：用「直接看牌」那種小圓燈，放標題右邊
  const flip = () => { try { localStorage.setItem(HEAR_KEY, hears() ? "off" : "on"); } catch (e) { /* 存不了就這次算了 */ } redraw(); };
  const hear = h("button", { type: "button", class: "hd-rankkey hdq-see hd-tune-hear" + (hears() ? " on" : ""), "aria-pressed": String(hears()), onClick: flip }, h("i", { "aria-hidden": "true" }), h("span", null, "聽別人的"));
  return h("div", { class: "hd-tune" },
    h("div", { class: "hd-tune-head" }, h("h4", null, "出場曲"), hear),
    h("p", null, "點壹首先聽聽看。下次坐下時，全桌聽到約三秒。"),
    h("div", { class: "hd-tune-row hd-tune-list" }, [{ id: "", name: "不放" }, ...HD_TUNES].map(x => chip(mine === x.id, x.name, () => { if (x.id) snd("tune_" + x.id); pick(x.id); }))));
}
