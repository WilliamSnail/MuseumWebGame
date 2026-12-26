// ================================================================
//  旅客走到牌桌旁問「可以坐嗎？」的小卡（決定 0241，規則在 shared/casino/seat_ask.js）。同桌 21 點、德州共用。
//    桌子的樣子帶 v.ask { id, name, line, until, done } 就把壹個空位換成他：頭像、名字、他說的話，下面兩顆鈕。按了「先不要」同壹張卡換成他的回話，再給壹顆「今天先不要有人來問」。
//    兩手之間才會有人來；沒人按，時間到自己收起來。結算、攤牌還在演的時候先不出現（showing 傳 false）。
//  按鈕會留著不換（casino_keep.js），所以都讀現在的樣子，不記當時的值。樣式在 css/rooms/casino/seat_ask.css（前綴 sa-）。
// ================================================================
import { NUM } from "../../../../shared/core/config.js";
import { nowMs } from "../../../../shared/core/logic.js";
import { btn, h, note, snd } from "../../core/ui_dom.js";
import { travelerHeard } from "../../panels/ui_traveler_talk.js";
import { faceEl, npcFace } from "./ui_casino_seats.js";

const ORDER = ["rl", "ll", "top", "lu", "ru"]; // 先放下面兩邊的空位：離自己近，也不蓋到公共牌和莊家
// o：view() 現在的樣子（離桌了是 null）、send(資料) 叫伺服器並套用回來的樣子（回傳回答）、draw() 重畫
export function seatAsk(o) {
  const st = { busy: "", heard: "", timer: 0 };
  const cur = () => { const v = o.view(), a = v && v.ask; return a && a.until > nowMs() ? a : null; };
  const go = async (what, data) => {
    if (st.busy) return;
    st.busy = what; o.draw();
    let r = null, bad = "";
    try { r = await o.send(data); if (!r || r.ok === false) bad = (r && r.reason) || "沒辦法。"; } catch (e) { bad = (e && e.message) || "沒辦法。"; }
    st.busy = "";
    if (bad) { snd("error"); note(bad, "bad"); }
    o.draw(); return bad ? null : r;
  };
  const say = yes => { const a = cur(); if (a && !a.done) go(yes ? "yes" : "no", { act: "npcAsk", npc: a.id, yes }).then(r => { if (!r) return; if (yes) snd("coin"); else note("他今天不會再來問你們。"); }); };
  const off = () => go("off", { act: "npcAskOff", off: true }).then(r => { if (r) note("今天不會再有旅客來問這桌。想改回來，按空位的「邀人」。"); });
  // 館友要求加入（決定 0267，v.join）：桌上每一位都看得到，任何一位先按就算
  const knock = (free, v) => {
    const q = v && v.join;
    if (!q || q.until <= nowMs()) return null;
    // 問的人關掉網頁就不會再送 seen：過了 joinSeenMs 卡要收掉。用伺服器的時間差算，本機時鐘不準也沒差
    if (q.seen != null && st.seenKey !== q.uid + ":" + q.seen) { st.seenKey = q.uid + ":" + q.seen; st.stale = Date.now() + NUM.casino.holdem.joinSeenMs - Math.max(0, (v.now || q.seen) - q.seen); clearTimeout(st.gone); st.gone = setTimeout(() => o.draw(), st.stale - Date.now() + 50); }
    if (q.seen != null && Date.now() >= st.stale) return null;
    const spot = ORDER.find(x => free.includes(x)) || "over", me = v.seats.find(s => s.me), mini = spot !== "over" && ((me && v.toAct === me.uid) || matchMedia("(max-width: 760px) and (orientation: portrait)").matches); // 滿桌（over）沒有空位：橫的一條浮在桌子最上面； // 輪到自己、還有手機（大張的會蓋到公共牌）用小張的
    const secs = () => `${Math.max(0, Math.ceil((q.until - nowMs()) / 1000))} 秒`;
    if (st.heard !== `join:${q.uid}:${q.until}`) {
      st.heard = `join:${q.uid}:${q.until}`; snd("flip"); clearTimeout(st.timer); st.timer = setTimeout(() => o.draw(), q.until - nowMs() + 50);
      clearInterval(st.tick); st.tick = setInterval(() => { if (nowMs() >= q.until) clearInterval(st.tick); for (const e of document.querySelectorAll(".sa-secs")) e.textContent = secs(); }, 1000);
    }
    const answer = yes => go(yes ? "yes" : "no", { act: "joinAnswer", uid: q.uid, yes }).then(r => { if (r && yes) snd("coin"); });
    const key = (text, yes, cls) => btn(st.busy === (yes ? "yes" : "no") ? "……" : text, () => answer(yes), "small " + cls, { disabled: st.busy ? true : null });
    return { spot, el: h("div", { class: "seats-seat sa-card sa-knock at-" + spot + (mini ? " mini" : ""), role: "group", "aria-label": `${q.nick}想坐下來` },
      h("div", { class: "seats-plate" }, faceEl(q.uid), h("b", { class: "seats-name" }, mini ? `${q.nick}想坐` : q.nick), h("small", { class: "seats-line", role: "status" }, mini ? "剩 " : "想坐下來，可以嗎？", h("span", { class: "sa-secs" }, secs()))),
      h("div", { class: "sa-acts" }, key("好，請坐", true, "primary"), key("先不要", false, "ghost"))) };
  };
  // free：哪幾個位子是空的。回傳 { spot, el }；沒有人來問是 null
  return { card(free, showing = true) {
    const k = showing && !cur() ? knock(free, o.view()) : null;
    if (k) return k;
    const a = showing ? cur() : null, spot = a && ORDER.find(x => free.includes(x));
    if (!spot) return null;
    const key = `${a.id}:${a.until}`;
    if (st.heard !== key) { // 第壹次看到這句：記進交談紀錄，時間到再畫壹次把卡收起來
      st.heard = key; travelerHeard(a.id, a.line, "casino"); if (!a.done) snd("flip");
      clearTimeout(st.timer); st.timer = setTimeout(() => o.draw(), a.until - nowMs() + 50);
    }
    const wait = st.busy ? true : null, key2 = (text, on, cls, me) => btn(st.busy === me ? "……" : text, on, "small " + cls, { disabled: wait });
    return { spot, el: h("div", { class: "seats-seat sa-card at-" + spot, role: "group", "aria-label": a.done ? `${a.name}走開了` : `${a.name}問可不可以坐` },
      h("div", { class: "seats-plate" }, npcFace("npc:" + a.id, a.name), h("b", { class: "seats-name" }, a.name), h("small", { class: "seats-line", role: "status" }, a.line), h("i", { class: "seats-tag" }, h("span", { title: "館內的旅客，不是真人" }, "客"))),
      h("div", { class: "sa-acts" }, a.done ? key2("今天先不要有人來問", off, "ghost", "off") : [key2("好，請坐", () => say(true), "primary", "yes"), key2("先不要", () => say(false), "ghost", "no")])) };
  } };
}
// 滿桌讓位（決定 0246，shared/casino/seat_yield.js）：讓位的旅客說的那句、沒坐成的原因，各跳壹次；prev 是上壹次的樣子
export const yieldWaitText = w => `${w.name}打完這手就讓位`;
export function yieldNotes(st, v, prev) {
  const seen = st.gaveSeen || (st.gaveSeen = new Set());
  for (const g of v.gave || []) if (!seen.has(`${v.pid}:${g.n}`)) { seen.add(`${v.pid}:${g.n}`); note(`${g.nick}讓位給${g.to}：${g.line}`); }
  if (prev && !v.wait) for (const n of v.queue || []) if (!(prev.queue || []).includes(n)) note(`${n}在等位子，打完這手旅客讓他坐。`);
  const x = v.no; if (x && st.noN !== x.n) { st.noN = x.n; snd("error"); note(x.reason, "bad"); }
  if (prev && prev.wait && v.seats.some(s => s.me || s.you)) { snd("coin"); note("輪到你的位子了，坐下了。", "good"); }
}
// 桌邊固定寫的那一行：誰在等位子（提示只跳一次，重新整理還看得到）
export const queueLine = v => (v && v.queue && v.queue.length ? h("p", { class: "seats-tip" }, `在等位子：${v.queue.join("、")}`) : null);
// 邀人小視窗裡那壹行：今天要不要有旅客自己來問。off 是伺服器說的（null 還不知道就不放）；mate 同桌別人關了；set(off) 去改
export const askLine = (off, set, mate) => (off == null ? null : h("p", { class: "cas-ni sa-line" }, h("span", null, off ? "今天旅客不會自己來問。" : mate ? "同桌有人今天不想被問，旅客不會自己來。" : "旅客路過，也可能自己來問能不能坐。"), btn(off ? "可以來問" : "今天先不要", () => set(!off), "small ghost")));
