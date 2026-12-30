// ================================================================
//  地下重造：木箱頁上的「誰壹起下去」（翊文 12-22：「本身那個介面就整合邀請的功能，不必跟單人分開」）。
//    makePeople(o)  o：{ onChange() 人或準備有變、onRun() 開始了 }。沒有邀人就是自己下去，邀到人就是壹起，畫面同壹個。
//      ready()       現在有沒有別人（走到一半的那場只剩你一個也算，不然重新整理會被當成自己下去）；row() 四個位子（人站在展台上，空的放壹盞燈）；sheet(host) 找誰壹起下去；quota() 每人帶幾隻；label() 大按鈕要寫什麼；press(team, bag) 按下去
//      lent()        借來的那壹隻（決定 0224；自己下去才有，有人壹起就先還）：佔壹格，自己帶兩隻加牠
//      net()         走到壹半的那場給 board_ui.js 用：{ me, run, on, send, people, lead }
//  隊伍、邀請跟壹起融合同壹套（shared/social/party.js、functions/coop/party.js），旅客跟舊的合作地下同壹套（coopNpc），這壹場在 functions/coop/board.js。
//  沒登入（自由模式、開發看畫面）也打得開，只是找不了人。
// ================================================================
import { bpQuota } from "../../../../shared/cellar/board_party.js";
import { BD_TEXT } from "../../../../shared/cellar/board_text.js";
import { crewCall, crewRole, crewUnit, crewWords } from "../../../../shared/cellar/crew.js";
import { crateLent } from "../../../../shared/cellar/pay.js";
import { lendList, lendWhen, lentNews } from "../../../../shared/coop/trace.js";
import { NUM } from "../../../../shared/core/config.js";
import { describePepe, fromKey, isFree, nowMs, todayStr } from "../../../../shared/core/logic.js";
import { PARTY, fixParty, partyMembers } from "../../../../shared/social/party.js";
import { NET } from "../../core/net_firebase.js";
import { P, itemHTML, setChips } from "../../core/ui_core.js";
import { UI, h, note, snd } from "../../core/ui_dom.js";
import { sendInvite } from "../../panels/ui_party.js";
import { inviteFriends } from "../../../../shared/social/invites.js";
import { travelerHeard } from "../../panels/ui_traveler_talk.js";
import { lentHow, lentName } from "./crate_marks.js";
import { npcBust, npcShort } from "../../panels/npc_bust.js";

export const SEATS = 4, TINT = ["#ffd257", "#7cc4ff", "#ff9ecb", "#b6e06a"]; // 每個人壹種顏色：木箱上的名字、場上腳下的圈、隊員列都壹樣。自己永遠是第壹個（金色），從每個人自己的角度看
const ROLE = { carry: "會幫忙推", lead: "會先看懂牠", calm: "會扶人、安撫" }, LT = BD_TEXT.lend, LEND_SHOW = 2, fill = (t, o) => Object.entries(o).reduce((a, [k, v]) => a.split("{" + k + "}").join(String(v)), t), may = p => (p >= 75 ? "多半會答應" : p >= 50 ? "可能會答應" : "不太想去");

// 邀過的人進隊了就不再等他：不刪的話，壹分鐘內他離開，位子上又會寫「邀請中」
export const askedIn = (asked, members) => Object.keys(members || {}).forEach(id => asked.delete(id));

export function makePeople(o) {
  let whoWhy = "", pid = null, party = null, offs = [], runOff = null, run = null, heard = new Set(), dead = false, who = null, off = [], asked = new Map(), said = null, busy = "", box = null, wantRun = false;
  const me = () => (NET.me && NET.me.id) || "me", online = () => !!(UI.net && NET.loggedIn && NET.me), can = () => online() && !isFree(P);
  const people = () => (party ? partyMembers(party).map(m => ({ id: m.id, name: m.nick, me: m.id === me(), lead: party.leader === m.id, ready: m.ready, pick: m.pick })).concat(Object.entries(party.npcs || {}).map(([id, n]) => ({ id: "npc:" + id, npc: id, name: n.name, role: n.role, ready: true, pick: [] }))) : [{ id: me(), name: "你", me: true, lead: true, ready: true, pick: [] }]).map((x, i, l) => Object.assign(x, { tint: x.me ? TINT[0] : TINT[1 + l.filter((y, j) => j < i && !y.me).length] }));
  const ready = () => people().length > 1 || !!(party && party.phase === "running"), lead = () => !party || party.leader === me(), mine = () => party && party.members[me()], quota = () => (ready() ? bpQuota(partyMembers(party).length, Object.keys(party.npcs || {}).length) : lent() ? bpQuota(1, 1) : 3); // 借來的佔壹格：跟邀壹位旅客壹樣，自己帶兩隻
  let loan = null, pool = null, mineOut = [], poolAll = false; const lent = () => (loan && !ready() ? loan : null), used = () => crateLent(P, todayStr()), mayLend = () => !ready() && !loan && !!(pool && pool.length) && !used(); // 壹天借壹次；沒有東西可以借就不寫「或借」
  const say = e => { snd("error"); note((e && e.message) || "現在不行，再試壹次。", "bad"); }, call = (name, data) => NET.call(name, data);
  const change = () => { if (dead) return; if (loan && ready()) { loan = null; note(LT.party); } if (box) drawSheet(); o.onChange(); };

  // ---------- 連著哪壹隊 ----------
  function join(id) {
    if (!id || id === pid) return; drop(); pid = id;
    offs.push(NET.watch(`parties/${id}`, v => {
      const p = v ? fixParty(v) : null, was = party && party.phase; if (!p || !p.members[me()]) { const out = was === "running"; if (party) note(out ? "你離線太久，隊伍先走了。" : "隊伍解散了。", out ? "bad" : undefined); drop(); change(); if (out && !dead && o.onOut) o.onOut(); return; } // 走到一半被移出：場景要收掉，不然還以為自己在裡面
      party = p; askedIn(asked, p.members); if (p.phase === "running") listen(); if (p.phase === "lobby" && was === "done") stopRun(); change();
      if (p.phase === "done" && !was && o.onLate) NET.read(`boardRun/${id}`).then(v => { if (!dead && pid === id && v && v.j) o.onLate(JSON.parse(v.j)); }).catch(() => {}); // 回來的時候已經走完了：該拿的補給他
    }));
  }
  function stopRun() { if (runOff) runOff(); runOff = null; run = null; heard.clear(); wantRun = false; }
  function drop() { offs.forEach(f => { try { f(); } catch (e) { /* 已經停了 */ } }); offs = []; stopRun(); pid = null; party = null; who = null; }
  function listen() { if (runOff) return; wantRun = true; runOff = NET.watch(`boardRun/${pid}`, v => { if (!v || !v.j) return; run = JSON.parse(v.j); if (wantRun) { wantRun = false; o.onRun(); } else heard.forEach(f => f(run)); }); }
  // 走完壹場以後隊伍停在「走完了」，要先重新準備才能再邀人（只有隊長做得到；12-22 正式站有人連續五次叫不到旅客）
  const again = async () => { if (party && party.phase === "done" && lead()) await call("boardStep", { pid, act: "again" }); };
  async function open() { if (pid) { await again(); return pid; } const r = await call("boardStep", { act: "open" }); join(r.pid); return r.pid; }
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

  // ---------- 四個位子：人站在展台上，名字刻在銅牌；準備好的展台會亮，空的放壹盞沒點的燈（翊文 12-22 看過樣圖） ----------
  const petCall = k => crewCall(describePepe(fromKey(k)).title);
  let myKey = ""; // 我自己站的那壹隻：這次帶的第壹隻
  const pet = k => h("span", { class: "crate-pet", html: itemHTML({ kind: "pepe", key: k, pick: fromKey(k) }, { noBg: true }) }), face = x => { const k = x.me ? myKey || (x.pick && x.pick[0]) : x.pick && x.pick[0]; return k ? pet(k) : x.me ? h("img", { class: "crate-lamp lit", src: "/cellar/lantern.webp", alt: "" }) : npcBust(x.npc, x.name); };
  const stateOf = x => (x.npc ? "旅客" : !ready() ? "自己下去" : x.lead ? "隊長" : x.ready ? "好了" : "還沒好");
  const seat = (tag, cls, more, pic, name, sub) => h(tag, Object.assign({ class: "crate-seat " + cls }, more), h("span", { class: "crate-seat-f" }, pic), h("i", { class: "crate-ped", "aria-hidden": "true" }), h("b", { class: "crate-plate" }, name), h("small", null, sub));
  // host：按下去打開「找誰壹起下去」；沒有 host（已經在那壹頁）就只是看的
  function seats(host) {
    const l = people(), own = lent() ? 1 : 0, ask = pending().slice(0, SEATS - l.length - own), tag = host ? "button" : "span", go = label => (host ? { type: "button", "aria-label": label, onClick: () => sheet(host) } : {});
    return l.map(x => { const st = stateOf(x), on = x.npc || x.ready || (x.me && !ready()) || x.lead; return seat(tag, "crate-who" + (on ? " ready" : " wait"), Object.assign(go(`${x.me ? "你" : x.name}，${st}`), { style: { "--who": x.tint } }), face(x), x.me ? "你" : x.npc ? npcShort(x.name) : x.name, st); })
      .concat(own ? [seat(tag, "lent ready", go(fill(LT.plate, { nick: loan.nick }) + petCall(loan.key)), pet(loan.key), fill(LT.plate, { nick: loan.nick }), LT.tag)] : [], ask.map(x => seat(tag, "wait asked", go(`${x.name}，邀請中`), npcBust(null, x.name), x.name, "邀請中")), Array.from({ length: SEATS - l.length - own - ask.length }, (_, i) => seat(tag, "crate-ask empty" + (i || !host || !mayLend() ? "" : " or"), go(i || !mayLend() ? "找人壹起下去" : "找人壹起下去，或借壹隻館友的佩佩"), h("img", { class: "crate-lamp", src: "/cellar/lantern.webp", alt: "" }), !host ? "空的" : i || !mayLend() ? "找人" : LT.or, "")));
  }
  const seatBox = (attrs, kids) => { const el = h("div", attrs, kids), two = el.children[1]; el.classList.toggle("alone", !two || two.classList.contains("empty")); return el; }; // 第二個位子沒人：不寫小字
  const row = (host, key) => { myKey = key || ""; return seatBox({ class: "crate-seats", role: "group", "aria-label": "壹起下去的人" }, seats(host)); };

  // ---------- 找誰壹起下去 ----------
  function sheet(host) { if (box && !box.isConnected) close(); if (box) return; snd("flip"); // 畫面被整頁換掉的話，單子已經不在了，要當成關掉（12-23：以前「找人」會壹直按不動）
    box = h("div", { class: "crate-asks", onClick: e => { if (e.target === box) close(); } }); host.append(box); document.addEventListener("keydown", key, true); poolAll = false; drawSheet(); if (can()) { loadWho(); loadLend(); } }
  function close() { if (!box) return; box.remove(); box = null; said = null; document.removeEventListener("keydown", key, true); }
  function key(e) { if (e.key === "Escape") { e.stopPropagation(); close(); } }
  async function loadWho() { if (!(NUM.casino.coopNpc && NUM.casino.coopNpc.on)) { who = []; return; } whoWhy = ""; if (party && party.phase === "done" && !lead()) { who = []; whoWhy = "等隊長回來，才能再邀旅客。"; drawSheet(); return; } try { await open(); const r = await call("coopNpc", { pid, act: "who" }); who = (r && r.list) || []; off = (r && r.off) || []; } catch (e) { who = []; whoWhy = (e && e.message) || ""; } if (box) drawSheet(); }
  // 借得到的：館友這幾天帶下去走過的（別人留下來的影子，本來就公開）。連不上就當作沒有
  async function loadLend() { const id = me(), [f, m] = await Promise.all([NET.read("traces/floors").catch(() => null), NET.read(`traces/lent/${id}`).catch(() => null)]); pool = lendList(f, id, nowMs()); mineOut = lentNews(m, nowMs()); if (dead) return; if (box) drawSheet(); o.onChange(); }
  if (can()) loadLend(); // 進來就先讀：空位上要不要寫「或借」
  const lend = x => { loan = x; snd(x ? "submit" : "flip"); change(); };
  // 走完了、或要去看自己三隻的地方：先還。沒過的不還，帶著牠再試壹次
  const giveBack = why => { if (!loan) return; const x = loan; loan = null; if (why) note(fill(why, { nick: x.nick })); change(); };
  function lendBox(card, b, none) {
    if (ready() || !pool) return null; const on = x => loan && loan.id === x.id && loan.key === x.key, l = used() ? [] : poolAll ? pool : pool.filter((x, i) => i < LEND_SHOW || on(x));
    return h("section", { class: "crate-lend" }, h("b", null, LT.head), none(used() ? LT.done : pool.length ? LT.say : LT.none), l.length ? h("ul", { class: "crate-asklist" }, l.map(x => { const it = { key: x.key, pick: fromKey(x.key) }, u = crewUnit(it); return card(h("span", { class: "crate-lend-pic" }, pet(x.key)), describePepe(fromKey(x.key)).title, [h("span", null, fill(LT.row, { nick: x.nick, when: lendWhen(x.at, nowMs()), floor: x.floor })), h("span", null, [fill(LT.what, { role: crewRole(u).name, n: u.pw })].concat(crewWords(it)).join("・"))], on(x) ? b(LT.back, () => lend(null)) : b(LT.take, () => lend(x), "go")); })) : null,
      l.length && pool.length > l.length ? b(fill(LT.all, { n: pool.length - l.length }), () => { poolAll = true; drawSheet(); }) : null, mineOut.slice(0, 1).map(x => none(fill(LT.mine, { nick: x.nick, when: lendWhen(x.at, nowMs()), t: lentName(x.key), floor: x.floor, how: lentHow(x) }))));
  }
  async function askNpc(x, gift) {
    if (busy) return; busy = x.id; drawSheet();
    try { await open(); const r = await call("coopNpc", { pid, act: "invite", npc: x.id, gift }); said = { id: x.id, name: r.name || x.name, line: r.line || "", ok: !!r.accepted }; travelerHeard(x.id, r.line, "cellar"); if (typeof r.chips === "number") setChips(r.chips); snd(r.accepted ? "submit" : "flip"); if (r.accepted) who = (who || []).filter(w => w.id !== x.id); else await loadWho(); /* 拒絕：能不能馬上再邀照伺服器 */ } catch (e) { say(e); }
    busy = ""; if (box) drawSheet();
  }
  async function sendAway(x) { if (busy) return; busy = x.id; drawSheet(); try { await call("coopNpc", { pid, act: "dismiss", npc: x.npc }); who = null; } catch (e) { say(e); } busy = ""; if (box) { drawSheet(); if (!who) loadWho(); } }
  // 邀請中的人先排在那壹排（右下角的卡在這壹頁不顯示）。他婉拒、過期就拿掉
  const waiting = id => asked.has(id) && asked.get(id).until > Date.now(), pending = () => [...asked].filter(([id]) => waiting(id) && !(party && party.members[id])).map(([id, x]) => ({ id, name: x.name }));
  async function askFriend(f) { if (waiting(f.id)) return; asked.set(f.id, { until: Date.now() + PARTY.inviteMs, name: f.nick }); change(); await again().catch(() => {}); if (!(await sendInvite(f, "board"))) { asked.delete(f.id); change(); return; } setTimeout(change, PARTY.inviteMs + 500); }
  const closed = NET.on("message", m => { if (!m || m.t !== "invite_closed") return; for (const [id, x] of asked) if (x.name === m.by) asked.delete(id); change(); });
  function drawSheet() {
    const old = box.querySelector(".crate-asks-in"), top = old ? old.scrollTop : 0, l = people(), full = l.length >= SEATS, friends = can() ? inviteFriends(NET.roster, l.map(x => x.id)) : [], gift = NUM.casino.coopNpc.gift, poor = typeof UI.chips === "number" && UI.chips < gift, npcs = l.filter(x => x.npc);
    const b = (t, fn, cls = "", off = false) => h("button", { type: "button", class: cls, disabled: off || !!busy, onClick: fn }, t), none = t => h("p", { class: "crate-asknone" }, t);
    const card = (pic, name, sub, ...btns) => h("li", null, pic, h("span", { class: "crate-ask-t" }, h("b", null, name), h("small", null, sub)), h("span", { class: "crate-ask-b" }, btns));
    const heard = said ? h("div", { class: "crate-asksay" + (said.ok ? " ok" : "") }, npcBust(said.id, said.name), h("p", null, h("b", null, said.name, h("em", null, said.ok ? "答應了" : "婉拒了")), `「${said.line}」`)) : null; // 他說的話：從他的頭像冒出來
    box.replaceChildren(h("div", { class: "crate-board", role: "dialog", "aria-modal": "true", "aria-label": "找誰壹起下去" }, h("h2", { class: "crate-plate" }, "找誰壹起下去"), seatBox({ class: "crate-seats small" }, seats(null)),
      ready() ? h("div", { class: "crate-asks-out" }, npcs.map(x => b(busy === x.npc ? "…" : `請${x.name}回去`, () => sendAway(x))), b("離開這隊", () => { close(); leave(); })) : null,
      h("div", { class: "crate-asks-in" }, !can() ? [none(online() ? "要用挑戰模式的參觀者，才能找人壹起下去。" : "登入以後才能找人壹起下去。"), lendBox(card, b, none)] : [full ? none("隊伍滿了，最多四個。") : h("section", null, h("b", null, "館友"), friends.length ? h("ul", { class: "crate-asklist" }, friends.map(f => { const w = waiting(f.id); return card(npcBust(null, f.nick), f.nick, f.status === "away" ? "離開壹下" : "在館裡", b(w ? "等他回覆" : "邀請", () => askFriend(f), w ? "" : "go", w)); })) : none("現在沒有別的館友在線。")), lendBox(card, b, none),
        full && !heard ? null : h("section", null, h("b", null, "旅客"), heard, full ? null : who === null ? none("看看誰在館裡…") : who.length ? h("ul", { class: "crate-asklist" }, who.map(x => card(npcBust(x.id, x.name), x.name, x.cool > 0 ? `剛婉拒你，${Math.ceil(x.cool / 60000)} 分鐘後再邀` : `${ROLE[x.role] || "跟著走，會幫忙推"}・${may(x.chance)}`, x.cool > 0 ? b("等壹下", () => {}, "", true) : [b(busy === x.id ? "…" : "邀請", () => askNpc(x, false), "go"), b(`送 ${gift.toLocaleString("en-US")}`, () => askNpc(x, true), "", poor)]))) : none(whoWhy || "現在沒有旅客邀得動，晚點再看看。"), full || !off.length ? null : h("ul", { class: "crate-asklist", "aria-label": "現在邀不到的旅客" }, off.map(x => h("li", { class: "off" }, npcBust(x.id, x.name), h("span", { class: "crate-ask-t" }, h("b", null, x.name), h("small", null, x.why))))))]),
      can() && !full && who && who.length ? none(`送他 ${gift.toLocaleString("en-US")} 籌碼${who.some(x => x.giftChance > x.chance) ? "比較容易答應" : "當心意"}；婉拒就不收。`) : null, h("button", { type: "button", class: "crate-go", onClick: close }, "好了")));
    const now = box.querySelector(".crate-asks-in"); if (now) now.scrollTop = top;
  }

  // ---------- 走到壹半的那場 ----------
  const net = () => ({ me: me(), run, on(f) { heard.add(f); return () => heard.delete(f); }, send: (act, data = {}) => call("boardStep", { pid, act, data }), people: () => people(), off: () => [...gone].filter(([, g]) => nowMs() - g.at > NUM.cellarBoard.party.offMs).map(([id]) => id), gone: id => gone.has(id), lead: lead(), leave });
  // 隊友斷線太久：請伺服器把他移出去（伺服器自己再確認壹次），不然結束回合要壹直等他
  //   走到一半的多等一下（goneMs）：手機切出去回個訊息，回來還在隊伍裡。伺服器說還不行就過一會再問，最多 6 次
  const gone = new Map(), offline = id => !!NET.roster.length && (f => !f || f.status === "offline")(NET.roster.find(r => r.id === id)), forget = id => { const g = gone.get(id); if (g) clearTimeout(g.t); gone.delete(id); };
  const prune = (id, g) => { if (dead || !pid || !party || !party.members[id] || !offline(id)) { forget(id); return; } g.t = setTimeout(() => prune(id, g), 5000); if (nowMs() - g.at < waitOf() || (party.phase === "done" && party.leader !== id)) return; /* 走完了：隊員留著等他回來拿；隊長照移，不然大家卡在等他 */ if (++g.n > 6) { clearTimeout(g.t); return; } call("partyAction", { pid, act: "prune", uid: id }).catch(() => {}); };
  const waitOf = () => (party && party.phase !== "lobby" ? NUM.cellarBoard.party.goneMs : PARTY.offlineWaitMs); // 走完了也等一分鐘：隊長剛好那時候斷線，回來才拿得到
  const roster = NET.on("roster", () => {
    if (box) drawSheet(); if (!party) return; for (const x of people()) { if (x.me || x.npc) continue; if (!offline(x.id)) forget(x.id); else if (!gone.has(x.id)) { const g = { at: nowMs(), n: 0, t: 0 }; gone.set(x.id, g); g.t = setTimeout(() => prune(x.id, g), PARTY.offlineWaitMs); } }
  });
  const go = id => { if (ready() && lead() && party.phase === "lobby" && party.scene !== id) { party.scene = id; line1 = line1.catch(() => {}).then(() => call("boardStep", { pid, act: "place", data: { scene: id } })).catch(say); } }; // 隊長選去哪裡，大家的木箱上都看得到
  // 沒等回覆就自己下去：邀請收掉（重新整理過的話 asked 是空的，所以連線著就叫一次）
  function alone() { asked.clear(); if (online()) call("boardStep", { act: "alone" }).catch(() => {}); }
  if (import.meta.env.DEV && UI.crateLend) { pool = lendList(UI.crateLend, "me", nowMs()); mineOut = lentNews({ c: Object.assign({}, UI.crateLend[1].wisps.a, { floor: 2, how: "push" }) }, nowMs()); if (UI.crateLoan) loan = pool[0]; } // 開發用：#crate:lend、#crate:lent
  if (import.meta.env.DEV && UI.crateAsked) UI.crateAsked.forEach((name, i) => asked.set("dev" + i, { until: Infinity, name })); // 開發用：#crate:asked
  return { lent, giveBack, get pool() { return pool; }, alone, join, leave, go, lead, ready, row, sheet, shut: close, quota, label, press, net, get pid() { return pid; }, get party() { return party; }, get busy() { return !!busy; }, mineIs: (t, b) => (party && party.phase === "lobby" ? mineIs(t, b).catch(() => {}) : null), close() { dead = true; close(); [...gone.keys()].forEach(forget); if (roster) roster(); if (closed) closed(); const id = pid; drop(); if (id) call("partyAction", { pid: id, act: "leave" }).catch(() => {}); } }; // 離開這壹頁＝離開隊伍
}
