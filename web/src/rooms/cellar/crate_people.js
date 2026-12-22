// ================================================================
//  地下重造：木箱頁上的「誰壹起下去」（翊文 12-22：「本身那個介面就整合邀請的功能，不必跟單人分開」）。
//    makePeople(o)  o：{ onChange() 人或準備有變、onRun() 開始了 }。沒有邀人就是自己下去，邀到人就是壹起，畫面同壹個。
//      ready()       現在有沒有別人；row() 那壹排人；sheet(host) 找誰壹起下去；quota() 每人帶幾隻；label() 大按鈕要寫什麼；press(team, bag) 按下去
//      net()         走到壹半的那場給 board_ui.js 用：{ me, run, on, send, people, lead }
//  隊伍、邀請跟壹起融合同壹套（shared/social/party.js、functions/coop/party.js），旅客跟舊的合作地下同壹套（coopNpc），這壹場在 functions/coop/board.js。
//  沒登入（自由模式、開發看畫面）也打得開，只是找不了人。
// ================================================================
import { bpQuota } from "../../../../shared/cellar/board_party.js";
import { NUM } from "../../../../shared/core/config.js";
import { fromKey, isFree } from "../../../../shared/core/logic.js";
import { NPC_COOP_ROLE_TEXT } from "../../../../shared/npc/coop.js";
import { PARTY, fixParty, partyMembers } from "../../../../shared/social/party.js";
import { NET } from "../../core/net_firebase.js";
import { P, itemHTML, setChips } from "../../core/ui_core.js";
import { UI, h, note, snd } from "../../core/ui_dom.js";
import { sendInvite } from "../../panels/ui_party.js";
import { travelerHeard } from "../../panels/ui_traveler_talk.js";

export const SEATS = 4, TINT = ["#ffd257", "#7cc4ff", "#ff9ecb", "#b6e06a"]; // 每個人壹種顏色：木箱上的名字、場上腳下的圈、隊員列都壹樣。自己永遠是第壹個（金色），從每個人自己的角度看
const ROLE = { carry: "會幫忙推", lead: "會先看懂牠", calm: "會扶人、安撫" }, may = p => (p >= 75 ? "多半會答應" : p >= 50 ? "可能會答應" : "不太想去");

export function makePeople(o) {
  let pid = null, party = null, offs = [], runOff = null, run = null, heard = new Set(), dead = false, who = null, asked = new Map(), said = null, busy = "", box = null, wantRun = false;
  const me = () => (NET.me && NET.me.id) || "me", online = () => !!(UI.net && NET.loggedIn && NET.me), can = () => online() && !isFree(P);
  const people = () => (party ? partyMembers(party).map(m => ({ id: m.id, name: m.nick, me: m.id === me(), lead: party.leader === m.id, ready: m.ready, pick: m.pick })).concat(Object.entries(party.npcs || {}).map(([id, n]) => ({ id: "npc:" + id, npc: id, name: n.name, role: n.role, ready: true, pick: [] }))) : [{ id: me(), name: "你", me: true, lead: true, ready: true, pick: [] }]).map((x, i, l) => Object.assign(x, { tint: x.me ? TINT[0] : TINT[1 + l.filter((y, j) => j < i && !y.me).length] }));
  const ready = () => people().length > 1, lead = () => !party || party.leader === me(), mine = () => party && party.members[me()], quota = () => (ready() ? bpQuota(partyMembers(party).length, Object.keys(party.npcs || {}).length) : 3);
  const say = e => { snd("error"); note((e && e.message) || "現在不行，再試壹次。", "bad"); }, call = (name, data) => NET.call(name, data);
  const change = () => { if (dead) return; if (box) drawSheet(); o.onChange(); };

  // ---------- 連著哪壹隊 ----------
  function join(id) {
    if (!id || id === pid) return; drop(); pid = id;
    offs.push(NET.watch(`parties/${id}`, v => {
      const p = v ? fixParty(v) : null, was = party && party.phase; if (!p || !p.members[me()]) { const out = was === "running"; if (party) note(out ? "你離線太久，隊伍先走了。" : "隊伍解散了。", out ? "bad" : undefined); drop(); change(); if (out && !dead && o.onOut) o.onOut(); return; } // 走到一半被移出：場景要收掉，不然還以為自己在裡面
      party = p; if (p.phase === "running") listen(); if (p.phase === "lobby" && was === "done") stopRun(); change();
    }));
  }
  function stopRun() { if (runOff) runOff(); runOff = null; run = null; heard.clear(); wantRun = false; }
  function drop() { offs.forEach(f => { try { f(); } catch (e) { /* 已經停了 */ } }); offs = []; stopRun(); pid = null; party = null; who = null; }
  function listen() { if (runOff) return; wantRun = true; runOff = NET.watch(`boardRun/${pid}`, v => { if (!v || !v.j) return; run = JSON.parse(v.j); if (wantRun) { wantRun = false; o.onRun(); } else heard.forEach(f => f(run)); }); }
  async function open() { if (pid) return pid; const r = await call("boardStep", { act: "open" }); join(r.pid); return r.pid; }
  async function leave() { const id = pid; drop(); change(); if (id) await call("partyAction", { pid: id, act: "leave" }).catch(() => {}); }
  const same = (a, b) => a.length === b.length && a.every((k, i) => k === b[i]);
  // 我帶哪幾隻、哪幾樣：排隊送，壹個送完才送下壹個。不然慢的那個晚到，會把「準備好」取消掉
  let line1 = Promise.resolve(); const mineIs = (team, bag) => (line1 = line1.catch(() => {}).then(() => sendMine(team, bag)));
  async function sendMine(team, bag) { const m = mine(); if (!m) return; const t = team.slice(0, quota()); if (!same(m.pick, t)) await call("partyAction", { pid, act: "pick", keys: t }); if (!same(m.bag || [], bag)) await call("boardStep", { pid, act: "bag", data: { bag } }); }

  // ---------- 大按鈕 ----------
  function label(go) { // go：自己下去時寫的字。回傳 { text, cls, sub }
    if (!ready()) return null; if (party.phase === "done") return lead() ? { text: go } : { text: "等隊長回來", off: true }; if (party.phase === "running") return { text: "回到那壹場" };
    const wait = people().filter(x => !x.ready && !x.me).map(x => x.name); if (!lead()) return mine().ready ? { text: "等隊長出發", plain: true, sub: "再按壹次可以換人" } : { text: "我準備好了" };
    return wait.length ? { text: `等 ${wait.join("、")}`, off: true, sub: "他們按了「我準備好了」就能出發" } : { text: go };
  }
  async function press(team, bag) {
    if (busy) return; busy = "go"; change();
    try {
      if (party.phase === "running") { listen(); if (run) o.onRun(); }
      else if (!lead()) { const on = !mine().ready; await line1.catch(() => {}); if (on) await mineIs(team, bag); await call("partyAction", { pid, act: "ready", ready: on }); snd(on ? "submit" : "click"); }
      else { await line1.catch(() => {}); if (party.phase === "done") await call("boardStep", { pid, act: "again" }); await mineIs(team, bag); await call("boardStep", { pid, act: "start" }); }
    } catch (e) { say(e); } busy = ""; change();
  }

  // ---------- 那壹排人 ----------
  const face = x => { const k = x.pick && x.pick[0]; return h("span", { class: "crate-who-f" }, k ? h("span", { html: itemHTML({ kind: "pepe", key: k, pick: fromKey(k) }, { noBg: true }) }) : x.npc ? h("b", null, String(x.name).slice(0, 1)) : h("img", { src: "/cellar/lantern.webp", alt: "" })); };
  function row(host) {
    const l = people(), ask = pending().slice(0, SEATS - l.length), multi = l.length + ask.length > 1; return h("div", { class: "crate-people", "aria-label": "壹起下去的人" }, multi ? l.map(x => h("button", { type: "button", class: "crate-who" + (x.me ? " me" : "") + (x.ready ? "" : " wait"), style: { "--who": x.tint }, "aria-label": `${x.name}${x.me ? "，你" : x.npc ? "，旅客" : x.ready ? "，準備好了" : "，還沒準備好"}`, onClick: () => sheet(host) }, face(x), h("span", { class: "crate-who-t" }, h("b", null, x.me ? "你" : x.name), h("small", null, x.npc ? "旅客" : x.me ? (x.lead ? "隊長" : x.ready ? "好了" : "還沒好") : x.ready ? "好了" : x.lead ? "隊長" : "還沒好")))) : null,
      ask.map(x => h("span", { class: "crate-who ask" }, h("span", { class: "crate-who-f" }, h("b", null, String(x.name).slice(0, 1))), h("span", { class: "crate-who-t" }, h("b", null, x.name), h("small", null, "邀請中")))),
      l.length + ask.length < SEATS ? h("button", { type: "button", class: "crate-ask" + (multi ? " small" : ""), "aria-label": "找人壹起下去", onClick: () => sheet(host) }, h("i", { "aria-hidden": "true" }, "＋"), multi ? null : h("span", null, "找人壹起下去", h("small", null, "館友或旅客，壹起在同壹張地圖上"))) : null);
  }

  // ---------- 找誰壹起下去 ----------
  function sheet(host) { if (box) return; snd("flip"); box = h("div", { class: "crate-sheet crate-asks", onClick: e => { if (e.target === box) close(); } }); host.append(box); document.addEventListener("keydown", key, true); drawSheet(); if (can()) loadWho(); }
  function close() { if (!box) return; box.remove(); box = null; said = null; document.removeEventListener("keydown", key, true); }
  function key(e) { if (e.key === "Escape") { e.stopPropagation(); close(); } }
  async function loadWho() { if (!(NUM.casino.coopNpc && NUM.casino.coopNpc.on)) { who = []; return; } try { await open(); const r = await call("coopNpc", { pid, act: "who" }); who = (r && r.list) || []; } catch (e) { who = []; } if (box) drawSheet(); }
  async function askNpc(x, gift) {
    if (busy) return; busy = x.id; drawSheet();
    try { await open(); const r = await call("coopNpc", { pid, act: "invite", npc: x.id, gift }); said = { id: x.id, name: r.name || x.name, line: r.line || "", ok: !!r.accepted }; travelerHeard(x.id, r.line, "cellar"); if (typeof r.chips === "number") setChips(r.chips); snd(r.accepted ? "submit" : "flip"); who = (who || []).filter(w => w.id !== x.id); } catch (e) { say(e); }
    busy = ""; if (box) drawSheet();
  }
  async function sendAway(x) { if (busy) return; busy = x.id; drawSheet(); try { await call("coopNpc", { pid, act: "dismiss", npc: x.npc }); who = null; } catch (e) { say(e); } busy = ""; if (box) { drawSheet(); if (!who) loadWho(); } }
  // 邀請中的人先排在那壹排（右下角的卡在這壹頁不顯示）。他婉拒、過期就拿掉
  const waiting = id => asked.has(id) && asked.get(id).until > Date.now(), pending = () => [...asked].filter(([id]) => waiting(id) && !(party && party.members[id])).map(([id, x]) => ({ id, name: x.name }));
  async function askFriend(f) { if (waiting(f.id)) return; asked.set(f.id, { until: Date.now() + PARTY.inviteMs, name: f.nick }); change(); await sendInvite(f, "board"); setTimeout(change, PARTY.inviteMs + 500); }
  const closed = NET.on("message", m => { if (!m || m.t !== "invite_closed") return; for (const [id, x] of asked) if (x.name === m.by) asked.delete(id); change(); });
  function drawSheet() {
    const l = people(), full = l.length >= SEATS, friends = can() ? NET.roster.filter(f => !f.me && f.status !== "offline" && !l.some(x => x.id === f.id)) : [], gift = NUM.casino.coopNpc.gift, poor = typeof UI.chips === "number" && UI.chips < gift;
    const line = (a, name, sub, ...btns) => h("li", null, a, h("span", { class: "crate-ask-t" }, h("b", null, name), h("small", null, sub)), h("span", { class: "crate-ask-b" }, btns)), b = (t, fn, cls = "", off = false) => h("button", { type: "button", class: cls, disabled: off || !!busy, onClick: fn }, t), av = t => h("span", { class: "crate-who-f" }, h("b", null, String(t).slice(0, 1)));
    box.replaceChildren(h("div", { class: "crate-sheet-in", role: "dialog", "aria-label": "找誰壹起下去" }, h("h2", null, "找誰壹起下去"),
      l.length > 1 ? h("section", null, h("b", null, `現在這隊 ${l.length}/${SEATS}`), h("ul", { class: "crate-asklist" }, l.map(x => line(face(x), x.me ? "你" : x.name, x.npc ? "旅客・" + (NPC_COOP_ROLE_TEXT[x.role] || "跟著走") : `${x.lead ? "隊長・" : ""}${x.ready ? "準備好了" : "還沒準備好"}`, x.npc ? b(busy === x.npc ? "…" : "請他回去", () => sendAway(x)) : x.me ? b("離開這隊", () => { close(); leave(); }) : null)))) : null,
      !can() ? h("p", { class: "crate-asknone" }, online() ? "要用挑戰模式的參觀者，才能找人壹起下去。" : "登入以後才能找人壹起下去。") : full ? h("p", { class: "crate-asknone" }, "隊伍滿了，最多四個。") : [
        h("section", null, h("b", null, "館友"), friends.length ? h("ul", { class: "crate-asklist" }, friends.map(f => { const w = waiting(f.id); return line(av(f.nick), f.nick, f.status === "away" ? "離開壹下" : "在館裡", b(w ? "等他回覆" : "邀請", () => askFriend(f), w ? "" : "go", w)); })) : h("p", { class: "crate-asknone" }, "現在沒有別的館友在線。")),
        h("section", null, h("b", null, "旅客"), said ? h("p", { class: "crate-asksay" + (said.ok ? " ok" : "") }, h("b", null, said.name + (said.ok ? "　答應了" : "　婉拒了")), `「${said.line}」`) : null, who === null ? h("p", { class: "crate-asknone" }, "看看誰在館裡…") : who.length ? h("ul", { class: "crate-asklist" }, who.map(x => line(av(x.name), x.name, `${ROLE[x.role] || "跟著走，會幫忙推"}・${x.cool > 0 ? "剛婉拒了你" : may(x.chance)}`, x.cool > 0 ? b("等壹下", () => {}, "", true) : [b(busy === x.id ? "…" : "邀請", () => askNpc(x, false), "go"), b(`送 ${gift.toLocaleString("en-US")}`, () => askNpc(x, true), "", poor)]))) : h("p", { class: "crate-asknone" }, "現在沒有旅客邀得動，晚點再看看。"),
          who && who.length ? h("p", { class: "crate-asknone" }, `送他 ${gift.toLocaleString("en-US")} 籌碼比較容易答應；婉拒就不收。`) : null)],
      h("button", { type: "button", class: "crate-go plain", onClick: close }, "好了")));
  }

  // ---------- 走到壹半的那場 ----------
  const net = () => ({ me: me(), run, on(f) { heard.add(f); return () => heard.delete(f); }, send: (act, data = {}) => call("boardStep", { pid, act, data }), people: () => people(), lead: lead(), leave });
  // 隊友斷線太久：請伺服器把他移出去（伺服器自己再確認壹次），不然結束回合要壹直等他
  const gone = new Map(), roster = NET.on("roster", () => {
    if (box) drawSheet(); if (!party) return; for (const x of people()) { if (x.me || x.npc) continue; const f = NET.roster.find(r => r.id === x.id), off = NET.roster.length && (!f || f.status === "offline"); if (!off) { clearTimeout(gone.get(x.id)); gone.delete(x.id); } else if (!gone.has(x.id)) gone.set(x.id, setTimeout(() => { gone.delete(x.id); if (pid && !dead) call("partyAction", { pid, act: "prune", uid: x.id }).catch(() => {}); }, PARTY.offlineWaitMs)); }
  });
  const go = id => { if (ready() && lead() && party.phase === "lobby" && party.scene !== id) { party.scene = id; line1 = line1.catch(() => {}).then(() => call("boardStep", { pid, act: "place", data: { scene: id } })).catch(say); } }; // 隊長選去哪裡，大家的木箱上都看得到
  return { join, leave, go, lead, ready, row, sheet, quota, label, press, net, get pid() { return pid; }, get party() { return party; }, get busy() { return !!busy; }, mineIs: (t, b) => (party && party.phase === "lobby" ? mineIs(t, b).catch(() => {}) : null), close() { dead = true; close(); if (roster) roster(); if (closed) closed(); const id = pid; drop(); if (id) call("partyAction", { pid: id, act: "leave" }).catch(() => {}); } }; // 離開這壹頁＝離開隊伍
}
