// ================================================================
//  德州邀人（11-22 邀旅客，數值平衡 PR 956；12-23 館友和旅客合成壹個小視窗，樣子跟同桌 21 點壹套）：
//    館友：送邀請過去（ui_party.js）；旅客：列出現在邀得動的，按「邀他來打」，答應了就坐進桌子（view.seats[].npc），拒絕就說他的拒絕台詞（要等的旅客進下面灰色那幾列；三位常客可以馬上再邀，決定 0258）。
//  伺服器 casinoHoldem 的 npcWho、npcInvite。旅客說的話（答應、婉拒、桌上的話）記進交談紀錄的旅客那本（ui_traveler_talk.js）。
// ================================================================
import { NET } from "../../core/net_firebase.js";
import { closeOnOutside, miniLayer } from "../../core/ui_core.js"; import { btn, h, icon, note, snd } from "../../core/ui_dom.js";
import { npcWhoName } from "../../panels/ui_npc_card.js";
import { sendInvite } from "../../panels/ui_party.js";
import { travelerHeard } from "../../panels/ui_traveler_talk.js";
import { askLine } from "./ui_seat_ask.js";
import { casOffList } from "./ui_npc_off.js";

// 在線、還沒坐在這桌的館友
export const holdemFriends = v => { const at = new Set(v ? v.seats.map(s => s.uid) : []); return (NET.roster || []).filter(p => p && !p.me && (p.status === "online" || p.status === "away") && !at.has(p.id)); };
// now()：德州現在的狀態（要有 pid；離桌了是 null）；after(view)：邀成功後重畫（桌子的 view 會自己從 RTDB 進來）
// gone(r)：伺服器說那桌已經收了，小視窗關掉，讓牌桌回到還沒開桌的畫面
export function openHoldemInvite(now, after, gone) {
  const st = now(), m = miniLayer("邀人壹起打德州", "在線的館友會收到邀請；館裡的旅客，答不答應要看他自己，贏的輸的都算他自己的。"), sent = new Set();
  m.card.classList.add("cas-npcinv"); m.layer.classList.add("sp-top");
  closeOnOutside(m);
  let who = null, off = [], said = null, busy = null, failed = "", askOff = null, askMate = false;
  const draw = () => {
    if (!m.layer.isConnected) return;
    m.card.querySelectorAll(".cas-ni").forEach(e => e.remove());
    const fr = holdemFriends((now() || st).view);
    m.card.append(
      h("h4", { class: "cas-ni cas-ni-h" }, icon("users"), " 館友"),
      fr.length ? h("ul", { class: "cas-ni cas-ni-list" }, fr.map(x => h("li", null, h("span", null, x.nick), btn(sent.has(x.id) ? "邀請送出了" : "邀請同桌", () => { sent.add(x.id); draw(); sendInvite(x, "holdem"); }, "small primary", { disabled: sent.has(x.id) ? true : null }))))
        : h("p", { class: "cas-ni cas-ni-empty" }, "現在沒有別的館友在線。"),
      h("h4", { class: "cas-ni cas-ni-h" }, h("span", { "aria-hidden": "true" }, "♠"), " 館裡的旅客"),
      said ? h("div", { class: "cas-ni cas-ni-say" + (said.ok ? " ok" : "") }, h("b", null, said.reason ? "沒邀成" : said.name + (said.ok ? "答應了" : "拒絕了")), h("p", { class: "cas-bub npc" }, said.reason ? said.line : `${said.name}：${said.line}`)) : null,
      who === null ? h("p", { class: "cas-ni cas-ni-empty" }, "問問看誰在館裡……")
        : who.length ? h("ul", { class: "cas-ni cas-ni-list" }, who.map(x => h("li", null, npcWhoName(x), btn(busy === x.id ? "邀請中……" : "邀他來打", () => invite(x), "small primary", { disabled: busy ? true : null }))))
          : h("p", { class: "cas-ni cas-ni-empty" }, failed || "現在沒有人邀得動：旅客在館裡的時間有限，身上錢不夠的也不會來。晚點再看看。"),
      casOffList(off),
      askLine(askOff, setAsk, askMate),
      h("div", { class: "cas-ni cas-ni-acts" }, btn("關起來", () => m.close(), "ghost")));
  };
  const load = async () => {
    try {
      const r = await NET.call("casinoHoldem", { act: "npcWho", pid: st.pid });
      if (r && r.gone) { m.close(); gone(r); return; }
      who = r && r.ok && Array.isArray(r.who) ? r.who : []; if (r && r.ok) { askOff = r.askOff; askMate = !!r.askMate; off = r.off || []; }
      if (!r || !r.ok) failed = (r && r.reason) || "現在問不到。";
    } catch (e) { who = []; failed = (e && e.message) || "現在問不到。"; }
    draw();
  };
  async function setAsk(off) {
    try { const r = await NET.call("casinoHoldem", { act: "npcAskOff", pid: st.pid, off }); if (r && r.gone) { m.close(); gone(r); return; } if (r && r.ok) { askOff = !!r.askOff; after(r.view); } else note((r && r.reason) || "沒改成。", "bad"); } catch (e) { note((e && e.message) || "沒改成。", "bad"); }
    draw();
  }
  async function invite(x) {
    if (busy) return;
    busy = x.id; draw();
    try {
      const r = await NET.call("casinoHoldem", { act: "npcInvite", pid: st.pid, npc: x.id });
      if (r && r.gone) { m.close(); gone(r); return; }
      if (r && r.ok && r.invite) {
        said = { name: r.invite.name || x.name, line: r.invite.line || "", ok: !!r.invite.accepted };
        travelerHeard(x.id, r.invite.line, "casino");
        if (r.invite.accepted) who = who.filter(w => w.id !== x.id); // 答應了＝坐下
        else await load(); // 拒絕：能不能馬上再邀照伺服器（留在名單上，或進灰色那幾列）
        snd(r.invite.accepted ? "coin" : "error");
        if (r.view && after) after(r.view);
      } else { said = { name: x.name, line: (r && r.reason) || "邀不了。", ok: false, reason: true }; snd("error"); }
    } catch (e) { said = { name: x.name, line: (e && e.message) || "邀不了。", ok: false, reason: true }; snd("error"); }
    busy = null; draw();
  }
  draw(); load();
}
