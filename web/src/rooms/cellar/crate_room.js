// ================================================================
//  地下收藏庫：每週多出來的房間、本週異狀、試煉（翊文 12-22：「這兩個點進去怎麼還是舊的玩法?」）
//    openRoomCard(host, { begin, art, got, title, mates, onClose })
//      begin() 開始這壹間（startStoryRoom／startTrial），回傳 { ok, reason }；art 那個地方的圖；got 走過來的路上扣掉的（試煉有擋路的）；title 試煉的名字；mates 還有幾位館友壹起（每個人各開各的卡片、各選各的）；onClose() 回到地面
//  走到那個地方、按「看看」以後打開：上面是那裡的字，下面是原本的選擇。字、選項、擲骰、獎勵全照原本的規則（systems.js 的 cellarResolve、cellarApply），這裡只換畫面。
//  還沒走到就離開、關掉網頁：什麼都沒開始，下次再來就好。
// ================================================================
import { NUM } from "../../../../shared/core/config.js";
import { cellarDarkLoss, skillOf, traitHits, traitTag } from "../../../../shared/core/legacy.js";
import { clampN, teamItems } from "../../../../shared/core/logic_base.js";
import { cellarAdvance, cellarApply, cellarResolve, currentRoom, limitedFx, teamPower } from "../../../../shared/core/systems.js";
import { BD_TEXT } from "../../../../shared/cellar/board_text.js";
import { trialHelp } from "../../../../shared/core/shop.js";
import { pickText } from "../../../../shared/story/choice.js";
import { FX } from "../../fx/fx.js";
import { P, actionTick, itemTitle, lossFlow, persist, sanFlow, sanShort, showEvents, updateStatus } from "../../core/ui_core.js";
import { h, note, snd } from "../../core/ui_dom.js";
import { crateIcon } from "./board_icons.js";
import { brokeSay, gotView } from "./crate_got.js";

const X = BD_TEXT.room, fill = (s, o) => Object.entries(o).reduce((a, [k, v]) => a.split("{" + k + "}").join(String(v)), s);
const ICON = c => (c.type === "power" ? "push" : c.type === "san" ? "see" : c.type === "skill" ? (c.skill === "說服" ? "talk" : "look") : "walk");
const darkWhy = () => { const l = traitHits(P, "cellarSan"); return l.length === 1 ? l[0].name : l.map(traitTag).join("、"); };

export function openRoomCard(host, o) {
  const st = o.begin(); if (!st.ok) { if (o.mates) { host.replaceChildren(h("div", { class: "crate-res crate-room", role: "dialog", tabindex: "-1", "aria-modal": "true", "aria-label": o.title }, h("h2", { class: "crate-plate" }, o.title), h("div", { class: "crate-card" }, h("p", null, fill(X.watch, { t: st.reason }))), h("div", { class: "crate-res-btns" }, h("button", { type: "button", class: "crate-go", onClick: o.onClose }, X.back)))); host.className = "crate-veil r-win"; host.hidden = false; return; } snd("error"); note(st.reason, "bad"); o.onClose(); return; } const help = trialHelp(P, o.mates || 0); persist(); // 陪朋友來、自己不能練的：說壹聲就好
  const run = P.cellar.run, room = currentRoom(P), team = teamItems(P, run.team), tp = teamPower(P, team, room), src = `cellar:${run.floor}:${room.id}`; let busy = false;
  const chance = c => clampN(skillOf(P, c.skill) + (c.mod || 0) + (team.some(t => t.pick.帽子 === "紳士帽") ? NUM.cellarFx.gent : 0) + limitedFx(team).skill, 1, 99);
  const tag = c => (c.type === "power" ? fill(X.power, { p: clampN((tp.total + 11 - c.target) * 10, 0, 100) }) : c.type === "skill" ? `${c.skill} ${chance(c)}%` : c.type === "san" ? fill(X.san, { t: sanShort(c.spec) }) : X.safe);
  const list = h("div", { class: "crate-room-l" }, room.choices.map((c, i) => h("button", { type: "button", class: "crate-choice", onClick: () => pick(i) }, crateIcon(ICON(c.check)), h("span", null, h("b", null, c.label), h("small", null, tag(c.check))))));
  const body = h("div", { class: "crate-card" }, room.intro ? h("p", null, pickText(P, room.intro)) : null, (room.lines || []).map(t => h("p", null, pickText(P, t))), help ? h("p", { class: "crate-card-s" }, X.help) : null);
  const box = h("div", { class: "crate-res crate-room", role: "dialog", tabindex: "-1", "aria-modal": "true", "aria-label": room.title }, h("div", { class: "crate-room-pic", "aria-hidden": "true", style: { backgroundImage: `url(/${o.art})` } }), h("h2", { class: "crate-plate" }, room.title), body, list);
  host.replaceChildren(box); host.className = "crate-veil r-win"; host.hidden = false; box.focus();

  async function pick(i) {
    if (busy) return; busy = true; list.querySelectorAll("button").forEach((b, k) => { b.disabled = true; b.classList.toggle("on", k === i); });
    const res = cellarResolve(P, i); if (!res) { busy = false; return; } let sanOk = null;
    const again = res.rerolled ? X.again : "";
    if (res.type === "power") { snd("drum"); await FX.rollOverlay({ title: X.powerT, sub: fill(X.powerS, { n: res.power, t: res.target }), spec: "1D10", result: res.roll, outcome: { text: `${res.power} ＋ ${res.roll.total} ＝ ${res.total}　${res.success ? "過了" : "不夠"}${again}`, tone: res.success ? "good" : "bad" } }); }
    else if (res.type === "skill") await FX.rollOverlay({ title: `${res.skill}檢定`, sub: `擲出 ≤ ${res.target} 就成功${again}`, spec: "d100", result: res.roll, outcome: { text: res.success ? "成功" : "失敗", tone: res.success ? "good" : "bad" } });
    else if (res.type === "san") { // 探險燈先少扣；怕黑另外多扣（跟 ui_rooms_play.js 的 resolveFlow 壹樣）
      const s = await sanFlow(res.sanSpec, src, room.title, { anchor: body, noInvoluntary: true, adjust: l => l + Math.min(0, cellarDarkLoss(P, l)) }); if (P.dark) return; sanOk = s ? s.r.success : true;
      const dark = s ? Math.max(0, cellarDarkLoss(P, s.loss)) : 0; if (dark) { note(`${darkWhy()}：在地下多扣 ${dark} 點理智`, "bad"); await lossFlow(dark, src, { anchor: body }); if (P.dark) return; }
    }
    if (!host.isConnected) return; res.notes.filter(n => /皇冠|紳士帽/.test(n)).forEach(n => note(n, "good"));
    const fx = cellarApply(P, res, sanOk), T = BD_TEXT.got, lines = [], add = (k, t, n, s, bad) => lines.push({ k, t, n, s, bad });
    if (fx.insp) add("insp", T.insp, "+" + fx.insp); if (fx.trial) add("unlock", fx.trial.skill, `${fx.trial.before} → ${fx.trial.after}`, fx.trial.boost ? `限時活動 ×${fx.trial.boost.mult}` : X.trial); if (fx.myth) add("book", X.myth, "+" + fx.myth); if (fx.sanGain) add("san", T.san, "+" + fx.sanGain, fx.rested || "");
    if (fx.sanLoss) add("san", T.san, "−" + fx.sanLoss, fx.dark ? darkWhy() : fx.blocked.join("、"), true); if (fx.injured) add("hurt", fill(X.hurt, { t: itemTitle(fx.injured) }), fill(T.days, { n: fx.injureDays }), "", true);
    (o.got ? o.got.lines : []).filter(x => x.bad).forEach(x => lines.push(x)); if (fx.blocked.length) snd("block"); else if (fx.injured) snd("hurt"); else snd(fx.success ? "fanfare" : "sanBad");
    host.className = "crate-veil " + (fx.success ? "r-win" : "r-cold"); list.remove(); body.replaceChildren(h("p", null, pickText(P, fx.text) || (fx.success ? X.ok : X.no)), brokeSay(o.got && o.got.worn), lines.length || (o.got && (o.got.worn || []).length) ? gotView(lines, { head: X.head, worn: o.got && o.got.worn }) : null);
    const go = h("button", { type: "button", class: "crate-go", onClick: () => { if (go.disabled) return; cellarAdvance(P); persist(); o.onClose(); } }, X.back); go.disabled = true; box.append(h("div", { class: "crate-res-btns" }, go));
    persist(); if (fx.sanLoss) { await lossFlow(fx.sanLoss, src, { anchor: body }); if (P.dark) return; } await showEvents(fx.events); actionTick(); updateStatus(); persist(); go.disabled = false; if (host.isConnected) go.focus({ preventScroll: true });
  }
}
