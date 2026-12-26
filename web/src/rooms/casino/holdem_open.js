// ================================================================
//  德州：現在開著的桌、要求加入（決定 0267；伺服器在 shared/casino/holdem_join.js）。
//    公開那份是 RTDB holdemTables/{pid}：{ bl:[小盲, 大盲], min, free, open, at, seats:[{ uid, nick, npc, playing }] }
//    openBlock(o) 那一塊清單；onJoinReply(m) 收到桌上的回答。一次只問壹桌：等的時候每 10 秒再送一次，超過 25 秒沒送就作廢。
//  樣式在 css/rooms/casino/holdem_open.css（前綴 hdo-）。
// ================================================================
import { casNum } from "../../../../shared/casino/core.js";
import { nowMs } from "../../../../shared/core/logic_base.js";
import { NET } from "../../core/net_firebase.js";
import { btn, h, note, snd } from "../../core/ui_dom.js";
import { faceEl, npcFace } from "./ui_casino_seats.js";

const RESEND_MS = 10000;
const S = { list: {}, ask: null /* { pid, until, leave, sent } */, confirm: null /* { pid, why } */, busy: false, timer: 0, replyFor: null /* 還在聽哪一桌的回答：停止重送以後也要聽得到 */, draw: () => {} };

// 開始聽公開那份；回傳停止的函式
export function watchTables(draw) {
  S.draw = draw;
  return NET.watch("holdemTables", x => { S.list = x || {}; S.draw(); });
}
// 館友全部離線的桌不列（離開很久、沒收乾淨的）
function tables() {
  const off = new Set((NET.roster || []).filter(p => p.status === "offline").map(p => p.id));
  return Object.entries(S.list).filter(([, t]) => t && t.seats && t.seats.some(s => !s.npc && !off.has(s.uid))).sort((a, b) => a[1].bl[1] - b[1].bl[1]);
}
export const openCount = () => tables().length;

function stopAsk() { clearInterval(S.timer); S.ask = null; }
function step() {
  const a = S.ask;
  if (!a) return;
  if (nowMs() >= a.until) { stopAsk(); note("他們還沒回應，晚點再問。"); }
  // 剛被答應、通知還沒到的時候，重送會回「你已經在這桌了」：不當失敗，等通知
  else if (nowMs() - a.sent >= RESEND_MS) { a.sent = nowMs(); NET.call("casinoHoldem", { act: "joinAsk", pid: a.pid, leave: a.leave, god: true }).then(r => { if (S.ask === a && r && r.ok === false && !/已經在這桌/.test(r.reason || "")) { stopAsk(); note(r.reason || "沒辦法。", "bad"); S.draw(); } }).catch(() => {}); }
  S.draw();
}
async function ask(pid, leave = false) {
  if (S.busy || S.ask) return;
  S.busy = true; S.confirm = null; S.draw();
  try {
    const r = await NET.call("casinoHoldem", Object.assign({ act: "joinAsk", pid, god: true }, leave ? { leave: true } : {}));
    if (r && r.ok) { S.ask = { pid, until: r.until, leave, sent: nowMs() }; S.replyFor = pid; S.timer = setInterval(step, 1000); snd("flip"); }
    else if (r && r.needLeave) S.confirm = { pid, why: r.reason };
    else { snd("error"); note((r && r.reason) || "沒辦法。", "bad"); }
  } catch (e) { snd("error"); note((e && e.message) || "沒辦法。", "bad"); }
  S.busy = false; S.draw();
}
async function cancel() {
  const a = S.ask;
  if (!a) return;
  stopAsk(); S.draw();
  try { const r = await NET.call("casinoHoldem", { act: "joinCancel", pid: a.pid }); if (r && r.ok === false) note(r.reason || "沒辦法。"); else S.replyFor = null; } catch (e) { /* 沒送到：過一下自己作廢 */ }
}
// 走開（關掉德州）就不問了；自己坐下開桌也是（伺服器那邊同時作廢）
export function leaveAsk() { S.confirm = null; if (S.ask) cancel(); }
export function dropAsk() { stopAsk(); S.confirm = null; S.replyFor = null; }
// 桌上的回答（inbox 的 holdemJoin）。同意了回 true，呼叫的人帶他去坐下
export function onJoinReply(m) {
  if (S.replyFor !== m.pid) return false;
  stopAsk(); S.replyFor = null;
  if (m.ok) { snd("coin"); note(m.by ? `${m.by}讓你坐下了。` : "他們讓你坐下了。", "good"); }
  else note(m.reason || "這次他們先不讓人加入，晚點再問。");
  S.draw();
  return !!m.ok;
}

function actionFor(pid, t, chips) {
  const a = S.ask;
  if (a && a.pid === pid) return h("div", { class: "hdo-wait" }, h("p", { role: "status" }, "等他們回答 ", h("b", null, `${Math.max(0, Math.ceil((a.until - nowMs()) / 1000))} 秒`)), btn("取消", cancel, "small"));
  if (S.confirm && S.confirm.pid === pid) return h("div", { class: "hdo-wait" }, h("p", null, S.confirm.why), btn("離開再問", () => ask(pid, true), "small primary"), btn("不要了", () => { S.confirm = null; S.draw(); }, "small"));
  if (!t.open) return null; // 滿了：右上角寫了，不再放一顆灰鈕
  const short = chips != null && chips < t.min;
  return btn(short ? `最少要帶 ${casNum(t.min)}` : "要求入桌", () => ask(pid), "small hdo-go" + (short || a ? "" : " primary"), { disabled: short || a || S.busy ? true : null });
}
// 排法：可以加入的在前面，籌碼不夠的第二，滿的最後
const rank = (t, chips) => (!t.open ? 2 : chips != null && chips < t.min ? 1 : 0);
// o：chips 錢包的籌碼（還不知道是 null）
export function openBlock({ chips }) {
  const list = tables().sort((a, b) => rank(a[1], chips) - rank(b[1], chips));
  return h("section", { class: "hdo", "aria-label": "現在開著的桌" },
    h("h3", null, "現在開著的桌"),
    !list.length ? h("p", { class: "hdo-none" }, "現在沒有人開桌") : h("ul", null, list.map(([pid, t]) => {
      const act = actionFor(pid, t, chips), wide = act && act.classList.contains("hdo-wait");
      return h("li", { class: S.ask && S.ask.pid === pid ? "on" : null },
        h("p", { class: "hdo-head" }, h("span", null, "輪流先放 ", h("b", null, `${casNum(t.bl[0])}／${casNum(t.bl[1])}`)), t.ed === "god" ? h("em", { class: "hdi-badge" }, "賭神版") : null, h("small", null, (!t.open ? "滿了" : t.free > 0 ? `還有 ${t.free} 個位子` : "旅客讓得出位子") + (t.ed === "god" ? "・對手可以看你壹張牌" : ""))),
        h("div", { class: "hdo-body" },
          h("div", { class: "hdo-who" }, t.seats.map(x => h("span", { class: "hdo-one" + (x.playing ? "" : " out") }, x.npc ? npcFace(x.uid, x.nick) : faceEl(x.uid), h("b", null, x.nick), x.playing ? null : h("small", null, "（這手沒打）")))),
          wide ? null : act),
        wide ? act : null);
    })));
}
