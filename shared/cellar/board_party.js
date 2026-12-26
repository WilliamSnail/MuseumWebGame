// ================================================================
//  地下重造（決定 0209 之後）：幾個人壹起下同壹場。純函式：伺服器（functions/coop/board.js）跑，畫面只拿來算名額；規則本身還是 board.js。
//  翊文 12-22：「應該和邀請玩家和旅客合在一起做」「本身那個介面就整合邀請的功能，不必跟單人分開」
//  ・大家同時動，誰先按誰先做。每個人只動自己的燈和佩佩。
//  ・壹個人按了「結束回合」，其他人還有 NUM.cellarBoard.party.endMs；時間到，畫面叫 tick，伺服器幫他結束。還沒按的人都斷線了就不用等（offMs）；斷線超過 goneMs 才移出隊伍。
//  ・旅客等真人都做完才動（用 board_ai.js 的腦袋）：會推、會撞、會扶人、會看，但是不搶著收尾，也不碰牠缺的東西。逛的時候跟著帶頭的人走。
//  ・旅客聽得懂短句（bpHear）：先別動、壹起推、快扶人、看這裡，這回合就照做，回你一句。他不安的時候聽不進去；你理智低，別人聽到的字會變（伺服器決定，畫面改不了）。
//    bpQuota(真人幾個, 旅客幾位)   每個真人帶幾隻
//    bpRunId(隊伍, 毫秒)、bpRunAt(編號)   這場的編號；從編號看幾點出發的
//    bpDay(編號)                  這場是哪壹天出發的（早上五點換日）
//    bpDone(run)                  這壹場走完了的真人是誰
//    bpSeaDay(run, 編號, 誰, 場景, 今天)  昨天出發、過了五點才走完的：海底撈照哪壹天找場景
//    bpEvent(活動, 出發, 種類)    這壹場算哪壹場限時活動（看出發的時間）
//    bpOpen(場景, o)              開場；o：{ id, members: [{ id, name, san, skills, bag, crew }], npcs: [{ npc, name, role, san, skills, crew, lines }], seed }
//    bpStep(run, 誰, 動作, 資料, 現在)  動作：act { id, a, nonce }、end { off }、undo、leave、tick、say { i 第幾句, x, y 指哪壹格 }、chat { c 第幾句心情 }。回傳 { ok, why, noop }，做了什麼放在 run.log
//  run ＝ { v, id, scene, s 那壹場, n 第幾步, log 最近幾步 [{ n, by, k, ev, side, npc [{ id, ev, ask 照誰說的做 }], ended, nonce, low 說的人理智低, re 旅客回的話 { id, k } }], due 還沒按結束的人剩到幾點, undo, ask 旅客這回合聽到什麼, lines }。整份存成壹段 JSON，每個隊員都看得到（裡面沒有祕密）
// ================================================================
import { NUM } from "../core/config.js";
import { addDays, taipeiDay } from "../core/logic_base.js";
import { aiStep } from "./board_ai.js";
import { bdAct, bdDist, bdEnd, bdFollow, bdGet, bdLeave, bdMain, bdReach, bdTile, bdUs } from "./board.js";
import { BD_TEXT } from "./board_text.js";
import { scOpen } from "./scene.js";
import { eventLive } from "../story/events.js";

const BP_LOG = 8, BP_ACTS = ["walk", "push", "big", "shove", "calm", "cheer", "rally", "cap", "lamp", "encore", "seeds", "ask", "look", "talk", "use", "give", "help", "see", "item", "bag", "hat", "machine"], BP_PLAN = { carry: "push", lead: "mix", calm: "push" };
// 走完以後要告訴旅客那邊的（functions/coop/npc.js 的 coopNpcEnd）：旅客剩幾點理智；真的走完（牠安靜了）才帶上真人的名字，好感度才會加
//   keep：理智要不要真的扣。over 是 "done" 才算壹起走完（12-22 抓到：以前壹律寫 "board"，所以好感度壹次都沒加過）
export function bpBack(run, keep = true) {
  const won = run.s.over === "win" || !!run.s.settled, l = run.s.players;
  return { id: run.id, over: won ? "done" : "board", members: l.filter(p => p.npc).map(p => ({ npc: p.npc, san: keep ? p.san : p.san0 })).concat(won ? l.filter(p => !p.npc && !p.away).map(p => ({ id: p.id })) : []) };
}
// 走完這壹場的真人（牠安靜的那壹刻在場的）：限時活動的籌碼，伺服器照這個給（functions/coop/gift.js）。沒走完回空的
export const bpDone = run => { const s = run && run.s; return s && (s.over === "win" || s.settled) && Array.isArray(s.there) ? s.there.slice() : []; };
export const bpQuota = (humans, npcs = 0) => (humans + npcs <= 1 ? 3 : Math.max(1, Math.min(2, Math.floor((4 - npcs) / Math.max(1, humans)))));
export const bpNpcId = npc => "npc:" + npc;
// 這場的編號：隊伍:伺服器的時間（毫秒）。編號裡就有幾點出發，斷線回來補算也查得到（限時活動看出發，決定 0041）。拿不到回 null，當作沒有活動
export const bpRunId = (pid, t) => `${pid}:${t}`;
export const bpRunAt = id => { const m = typeof id === "string" ? /:(\d{13})$/.exec(id) : null; return m ? +m[1] : null; };
// 哪壹天出發的：過了早上五點才走完、才回來補算，場景和箱子上的日期都要照這天（shared/cellar/scene_day.js 的 scOfDay）。看不出來回 null
export const bpDay = id => { const t = bpRunAt(id); return t ? taipeiDay(t) : null; };
// 海底撈照哪壹天找場景（伺服器用，functions/coop/gift.js 的 seaDay）：昨天出發、過了早上五點才走完或才回來的，照出發那天。
//   run 是伺服器自己記的那壹場：編號、場景要對，走完的人裡要有他；不是昨天的不認。回那壹天，不認回 null（照今天）
export const bpSeaDay = (run, id, uid, scene, today) => { const d = bpDay(id); return d && d === addDays(today, -1) && run && run.id === id && run.scene === scene && bpDone(run).includes(uid) ? d : null; };
// 這場算哪壹場限時活動：看出發的時間，不看走完（翊文 12-24）。結算、寶箱、試煉、伺服器給籌碼都問這壹支，不要各寫壹份
//   list 活動（events.js 的 eventsFromWeeks）；start 壹起下去的給場次編號，自己下去的給進場那壹刻（毫秒）；kinds 算哪幾種活動，前面的先。沒有活動、不知道幾點出發回 null
export const bpEvent = (list, start, kinds) => { const t = typeof start === "string" ? bpRunAt(start) : start; return t ? kinds.map(k => eventLive(list, k, t)).find(Boolean) || null : null; };

export function bpOpen(scene, o) {
  const npcs = o.npcs || [], q = bpQuota(o.members.length, npcs.length), players = [], crew = []; let n = 0;
  const add = (id, m, max) => { players.push({ id, name: m.name, san: m.san, skills: m.skills, bag: m.bag || [], pocket: m.pocket || [], rack: m.rack || [] }); (m.crew || []).slice(0, max).forEach(u => crew.push(Object.assign({}, u, { id: "p" + ++n, owner: id }))); };
  o.members.forEach(m => add(m.id, m, q)); npcs.forEach(m => add(bpNpcId(m.npc), m, 1));
  const s = scOpen(scene, { players, crew, seed: o.seed }); s.players.forEach(p => { const m = npcs.find(x => bpNpcId(x.npc) === p.id); if (m) { p.npc = m.npc; p.role = m.role || null; if ((((scene.mate || {})[m.npc]) || {}).when === "push") p.nopush = true; /* 他反對推，自己也不推 */ } });
  const more = 1 + NUM.cellarBoard.party.hp * (o.members.length - 1) + NUM.cellarBoard.party.npcHp * npcs.length; bdMain(s).forEach(f => { f.hp = f.hpMax = Math.round(f.hpMax * more); }); // 人多，牠比較難安靜
  s.max += Math.round(NUM.cellarBoard.party.rounds * (o.members.length + npcs.length - 1)); // 人多，多給一點時間
  return { v: 1, id: o.id, scene: scene.id, s, n: 0, log: [], due: null, undo: null, lines: Object.fromEntries(npcs.map(m => [bpNpcId(m.npc), m.lines || {}])) };
}
export const bpHumans = s => s.players.filter(p => !p.npc && !p.away);
const bpNpcs = s => s.players.filter(p => p.npc && !p.away), bpYou = (s, who) => s.units.find(u => u.kind === "you" && u.owner === who && !u.gone);

export function bpStep(run, who, act, data = {}, now = 0) {
  const s = run.s, p = s.players.find(x => x.id === who && !x.npc && !x.away), W = BD_TEXT.why, no = why => ({ ok: false, why, noop: false }), out = { by: who, k: act, ev: [], side: [], npc: [] };
  const done = () => { run.n++; run.log.push(Object.assign({ n: run.n }, out)); run.log = run.log.slice(-BP_LOG); return { ok: true, why: "", noop: false }; };
  if (!p) return no(W.none); if (s.over) return no(W.over);
  if (act === "act") {
    const a = bpClean(data.a), id = String(data.id || ""); if (!a) return no(W.none); if (a.k === "item" && !p.bag.concat((p.found || []).map(x => x.id)).includes(a.item)) return no(W.none);
    const was = a.k === "walk" && s.mode === "turn" ? JSON.stringify(s) : null, r = bdAct(s, who, id, a); if (!r.ok) return no(r.why);
    out.id = id; out.a = a; out.ev = r.ev; if (data.nonce) out.nonce = String(data.nonce).slice(0, 24);
    run.undo = was && !r.ev.some(e => e.t !== "move") ? { by: who, s: was } : null; p.done = false; bpIdle(run); // 按了結束又想動：算還沒結束。有的道具會讓隊友也變成還沒結束，沒有人按著就不倒數
    if (a.k === "walk" && s.mode === "walk" && id === (bpYou(s, who) || {}).id) { // 逛的時候：自己的佩佩跟上；帶頭的人走，旅客也跟上
      const lead = bpHumans(s)[0], follow = [who].concat(lead && lead.id === who ? bpNpcs(s).map(x => x.id) : []);
      for (const w of follow) for (const m of bdFollow(s, w, id)) { if (s.mode !== "walk") break; const q = bdAct(s, w, m.id, { k: "walk", x: m.x, y: m.y }); if (q.ok) out.side.push(q.ev); }
    }
    if (s.over) run.due = null; return done();
  }
  if (act === "say") { // 固定的短句、指壹格給大家看：不影響這壹場，也不會擋掉別人的復原
    const i = data.i; if (!Number.isInteger(i) || !BD_TEXT.say[i]) return no(W.none); if (p.said && now - p.said < NUM.cellarBoard.party.sayMs) return no(W.soon); const at = i === BD_TEXT.say.length - 1; if (at && !(bdTile(s, data.x, data.y) !== "#" && Number.isInteger(data.x) && Number.isInteger(data.y))) return no(W.none);
    p.said = now; out.i = i; if (at) { out.x = data.x; out.y = data.y; } if (data.nonce) out.nonce = String(data.nonce).slice(0, 24);
    if (p.san < NUM.cellarBoard.party.sayLow) out.low = true; const re = bpHear(run, p, i, out); if (re) out.re = re; return done();
  }
  if (act === "chat") { // 不指揮的短句（決定 0254）。另外一種紀錄：舊網頁看不懂就什麼都不顯示，不會說錯
    const c = data.c; if (!Number.isInteger(c) || !BD_TEXT.mood[c]) return no(W.none); if (p.said && now - p.said < NUM.cellarBoard.party.sayMs) return no(W.soon);
    p.said = now; out.c = c; if (data.nonce) out.nonce = String(data.nonce).slice(0, 24);
    const l = bpNpcs(s); if (l.length) out.re = { id: l[run.n % l.length].id, k: BP_MOOD[c >> 1] }; return done();
  }
  if (act === "undo") { if (!run.undo || run.undo.by !== who) return no(W.later); run.s = JSON.parse(run.undo.s); run.undo = null; run.s.players.forEach(x => { if (x.id === who) x.done = false; }); return done(); } // 復原是想重走：不算按過結束，不然變成「按了，但沒有倒數」
  run.undo = null;
  if (act === "end") {
    if (s.mode !== "turn") return no(W.later);
    if (data.off) { p.done = false; bpIdle(run); return done(); }
    p.done = true; if (bpHumans(s).some(x => !x.done)) { run.due = run.due || now + NUM.cellarBoard.party.endMs; return done(); }
    bpRound(run, out); return done();
  }
  if (act === "tick") { // 有人按了結束，其他人時間到；還沒按的人全部斷線了，就不用等
    const wait = bpHumans(s).filter(x => !x.done), off = Array.isArray(data.off) ? wait.filter(x => data.off.includes(x.id)) : []; if (!run.due || s.mode !== "turn" || (now < run.due && off.length < wait.length)) return { ok: true, why: "", noop: true };
    wait.forEach(x => { x.done = true; }); bpRound(run, out, off); return done();
  }
  if (act === "leave") {
    const was = s.round, r = bdLeave(s, who); out.ev = r.ev; const left = bpHumans(s); if (s.over || s.round !== was) { run.due = null; out.ended = !s.over; } // 只剩他沒按：bdLeave 已經讓牠們動了
    if (!s.over && !left.length) bpNpcs(s).forEach(x => { out.ev.push(...bdLeave(s, x.id).ev); }); // 真人都上去了，旅客也上去
    else if (!s.over && s.mode === "turn" && left.every(x => x.done)) bpRound(run, out); // 還有旅客沒動：真人都按了，照順序來
    if (!s.over) bpIdle(run); return done(); // 按了結束的人走了：還在的人沒有一個按著，就不要繼續倒數
  }
  return no(W.none);
}
// 還在場的人沒有一個按著「結束回合」：倒數停掉（走掉的人按過的不算）
function bpIdle(run) { if (!bpHumans(run.s).some(x => x.done)) run.due = null; }
// 旅客聽到短句：回一句（輪流回，不要大家一起說），回合制的時候這回合照做。不安的聽不進去
const BP_MOOD = ["praise", "laugh", "fear"];
const BP_HEAR = ["guard", "push", "hold", "pick", "help", "wait", "end", "go"];
function bpHear(run, p, i, at) {
  const s = run.s, l = bpNpcs(s), low = x => x.san < NUM.cellarBoard.party.sayLow; if (!l.length) return null; const x = l[run.n % l.length], turn = s.mode === "turn", k = BP_HEAR[i], down = bdUs(s).filter(u => u.down);
  if (turn && (k !== "help" || down.length)) for (const q of l) if (!low(q) && ["push", "hold", "help", "go"].includes(k) && !(k === "push" && q.nopush)) (run.ask = run.ask || {})[q.id] = { k, r: s.round, x: at.x, y: at.y }; // 不放在 s 裡：復原會把 s 整份換回去，他就忘了
  const there = turn && k === "go" && bdUs(s).some(u => u.owner === x.id && !u.down && bdDist(u, at) <= 1), stuck = turn && ((k === "push" && !bpNear(s, x.id, bdMain(s).filter(f => !f.gone))) || (k === "help" && down.length && !bpNear(s, x.id, down)) || (k === "go" && !there && !bpGo(s, x.id, { x: at.x, y: at.y })));
  const re = !turn ? (k === "go" ? "see" : "walk") : k === "push" && x.nopush ? "nopush" : k === "help" && !down.length ? "up" : stuck ? "stuck" : there ? "here" : k; // 做不到的照實說；做得到、但你的話變了樣，他先愣一下
  return { id: x.id, k: low(x) ? "lost" : p.san < NUM.cellarBoard.party.sayLow && (!turn || re === k) ? "odd" : re };
}
// 叫他過去看：他的人裡面離那壹格最近的，走到走得到的最近一格
function bpGo(s, who, ask) {
  const far = u => bdDist(u, ask), u = bdUs(s).filter(v => v.owner === who && !v.down && !v.moved).sort((a, b) => far(a) - far(b))[0]; if (!u) return null;
  const p = bdReach(s, u).filter(q => !s.things.some(t => t.take && !t.held && !t.gone && t.x === q.x && t.y === q.y)).sort((a, b) => far(a) - far(b))[0]; return p && far(p) < far(u) ? { id: u.id, a: { k: "walk", x: p.x, y: p.y } } : null;
}
// 他的人這回合走得到誰旁邊嗎：做不到就老實說「我過不去」
const bpNear = (s, who, l) => bdUs(s).filter(u => u.owner === who && !u.down).some(u => l.some(t => t.id !== u.id && (bdDist(u, t) === 1 || bdReach(s, u).some(q => bdDist(q, t) === 1))));
// 真的照做了嗎（橫幅寫「照你說的做」用）：叫他推就要有推到主要的那隻，叫他扶就要有人站起來
const bpDid = (k, ev, main) => (k === "push" ? ev.some(e => e.t === "push" && main.includes(e.to)) : k === "help" && ev.some(e => e.t === "up"));
// 這個人的佩佩自己動，動到沒有值得做的為止
function bpAuto(s, o) {
  const ev = []; for (let k = 0; k < 6 && !s.over && !s.settled; k++) { const seq = aiStep(s, o); if (!seq) break; let any = false; for (const [id, a] of seq) { const r = bdAct(s, o.who, id, a); if (r.ok) { any = true; ev.push(...r.ev); } } if (!any) break; }
  return ev;
}
// 真人都做完了：旅客動，然後輪到牠們
//   off：斷線的真人。他的佩佩先照旅客的動法自己動（不搶收尾、不用他的道具），不然蹲在那裡挨打，回來一看全倒了
function bpRound(run, out, off = []) {
  const s = run.s; run.due = null;
  for (const x of off) { const ev = bpAuto(s, { who: x.id, plan: "push", helper: true, nobag: true }); if (ev.length) out.npc.push({ id: x.id, ev, off: true }); }
  for (const x of bpNpcs(s)) {
    const ev = [], main = bdMain(s).map(f => f.id), was = (run.ask || {})[x.id], ask = was && was.r === s.round ? was : {}, C = NUM.cellarBoard.party, like = ask.k === "push" ? { push: C.askPush, big: C.askPush } : ask.k === "help" ? { help: C.askHelp } : null;
    if (ask.k === "hold") { x.done = true; out.npc.push({ id: x.id, ev, ask: "hold" }); continue; } const go = ask.k === "go" && !s.over && !s.settled && bpGo(s, x.id, ask); if (go) { const r = bdAct(s, x.id, go.id, go.a); if (r.ok) ev.push(...r.ev); }
    ev.push(...bpAuto(s, { who: x.id, plan: BP_PLAN[x.role] || "push", helper: true, nopush: !!x.nopush, like }));
    if (ev.length) out.npc.push(Object.assign({ id: x.id, ev }, (go || bpDid(ask.k, ev, main)) && { ask: ask.k })); x.done = true;
  }
  run.ask = null;
  if (!s.over && s.mode === "turn") { const last = s.players.find(x => !x.away); out.ev = bdEnd(s, last.id).ev; }
  out.ended = true; if (s.over) return;
  for (const x of bpNpcs(s)) if (x.san <= NUM.cellarBoard.party.npcLeave) { const you = bpYou(s, x.id); out.say = { id: x.id, unit: you ? you.id : null, k: "scared" }; out.ev.push(...bdLeave(s, x.id).ev); } // 理智太低，他先上去
}
// 畫面送來的動作：只留認得的欄位
function bpClean(a) {
  if (!a || typeof a !== "object" || !BP_ACTS.includes(a.k)) return null;
  if (a.k === "machine" && a.way !== undefined && ![0, 1, 2, 3].includes(a.way)) return null; // 方向亂寫的不收，不要默默當成往對面
  const o = { k: a.k }; if (typeof a.to === "string") o.to = a.to.slice(0, 24); ["x", "y", "way"].forEach(k => { if (Number.isInteger(a[k])) o[k] = a[k]; }); if (typeof a.item === "string") o.item = a.item.slice(0, 24); if (a.k === "item" && a.got === true) o.got = true; if (a.k === "hat") o.hat = typeof a.hat === "string" ? a.hat.slice(0, 24) : ""; if (a.k === "bag") o.list = (Array.isArray(a.list) ? a.list : []).filter(k => typeof k === "string").slice(0, 8).map(k => k.slice(0, 24));
  return a.k === "walk" && !(Number.isInteger(o.x) && Number.isInteger(o.y)) ? null : o;
}
// 這位旅客說什麼（沒有就空字串）；unit 是他站在地圖上的那盞燈
export const bpLine = (run, id, k) => (run.lines[id] || {})[k] || "";
export const bpUnitOf = (s, who) => (bpYou(s, who) || bdGet(s, "you") || {}).id;
