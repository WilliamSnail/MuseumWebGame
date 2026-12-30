// ================================================================
//  地下的旅客什麼時候開口（決定 0247）。純函式：不寫資料庫、伺服器不用改，網頁拿「這場的編號」當種子挑句子，大家看到的一樣。
//  ・什麼時候：自己打中 hit、說話或還東西沒成功 miss、自己被打到 hurt、隊友被打到 mate、撿到東西 got、推開牠 push、箱子打開 box、看到隊友用帽子的招或換帽子 hat。
//  ・一個人一回合最多一句，全隊一回合最多 NUM.cellarBoard.party.chatMax 句（接的那句算在裡面，接的那句不會再被接）；一場裡同一句不說第二次。
//  ・接話：旅客檔 cellar.reply [{ who, hear, say }]，聽到 who 說的話裡有 hear 就可能接。三位常客有兩位以上同隊時接得更勤。
//    chatNew(種子)                     一場一個
//    chatMoments(log 的一步, s, 旅客的玩家代號們) → [{ by, k }]
//    chatPick(st, 回合, 時機們, team) → [{ by, k, text }]；team：[{ by 玩家代號, id 旅客代號, cellar }]
//    chatSay(st, 回合, by, 一句, team) → 接在一句現成的台詞（進門那種）後面的接話
// ================================================================
import { HAT_ACTS } from "./crew.js";
import { NUM } from "../core/config.js";
import { hashStr, mulberry32 } from "../core/logic_base.js";

export const CHAT_KINDS = ["hit", "miss", "hurt", "mate", "got", "push", "box", "art", "mach", "held", "hat"];
const NAMES = { "v-jie": "杰哥", "v-wei": "阿偉", "v-bin": "彬彬" }, PALS = Object.keys(NAMES);
// 點到別人名字的句子，那個人在隊裡才說
const chatHere = (team, t) => PALS.every(id => !t.includes(NAMES[id]) || team.some(x => x.id === id));
export const chatNew = seed => ({ seed: String(seed), n: 0, used: {}, r: null, all: 0, who: {} });
const chatRand = (st, x) => mulberry32(hashStr(`${st.seed}|${st.n}|${x}`))();
function chatRound(st, round) { if (st.r !== round) { st.r = round; st.all = 0; st.who = {}; } }
const chatFree = (st, by) => st.all < NUM.cellarBoard.party.chatMax && !st.who[by];
function chatTake(st, by, text) { st.used[text] = 1; st.who[by] = 1; st.all++; }
const chatFrom = (st, list, x, team) => { const l = (list || []).filter(t => typeof t === "string" && t && !st.used[t] && chatHere(team, t)); return l.length ? l[Math.floor(chatRand(st, x) * l.length)] : ""; };

// 一步紀錄裡有哪些時機。旅客自己動的看 b.npc，牠們動和真人動的看 b.ev
export function chatMoments(b, s, npcs) {
  const out = [], mine = id => { const u = s.units.find(v => v.id === id); return u && u.side === "us" ? u.owner : null; }, foe = id => (s.units.find(v => v.id === id) || {}).side === "foe";
  const add = (by, k) => { if (by && npcs.includes(by) && !out.some(q => q.by === by && q.k === k)) out.push({ by, k }); };
  const scan = (ev, actor) => (ev || []).forEach(e => {
    if (e.t === "hurt" && foe(e.id)) add(actor, "hit");
    else if (e.t === "hurt" || e.t === "down") { const who = mine(e.id); if (who) { add(who, "hurt"); if (e.t === "hurt" && !(ev || []).some(x => x.t === "down" && x.id === e.id)) add(who, "held"); npcs.filter(n => n !== who).forEach(n => add(n, "mate")); } }
    else if (e.t === "push" || e.t === "shove") add(mine(e.id) || actor, "push");
    else if ((e.t === "text" && e.k === "no") || (e.t === "roll" && !e.ok)) add(actor, "miss");
    else if (e.t === "got" || e.t === "found") (actor && npcs.includes(actor) ? [actor] : npcs).forEach(n => add(n, "got"));
    else if (e.t === "chest") npcs.forEach(n => add(n, "box"));
    else if (e.t === "machine") (actor && npcs.includes(actor) ? [actor] : npcs).forEach(n => add(n, "mach"));
    else if (e.t === "frame" || (e.t === "see" && /畫/.test((s.things.find(v => v.id === e.thing) || {}).name || ""))) (actor && npcs.includes(actor) ? [actor] : npcs).forEach(n => add(n, "art"));
  });
  if (b.a && (b.a.k === "hat" || HAT_ACTS[b.a.k])) npcs.filter(n => n !== b.by).forEach(n => add(n, "hat")); // 隊友的帽子（真人按的那一下）；自己的不講
  (b.npc || []).forEach(x => scan(x.ev, x.id)); scan(b.ev, npcs.includes(b.by) ? b.by : null); (b.side || []).forEach(ev => scan(ev, null));
  return out;
}

// 接話：剛剛 by 說了 text，別的旅客裡有沒有人接得上
function chatBack(st, by, text, team) {
  const from = team.find(x => x.by === by); if (!from) return null;
  const pals = team.filter(x => PALS.includes(x.id)).length > 1 && PALS.includes(from.id), P = NUM.cellarBoard.party;
  if (chatRand(st, "back" + text) * 100 >= (pals ? P.chatPalP : P.chatReplyP)) return null;
  const list = team.filter(x => x.by !== by && chatFree(st, x.by)).map(x => ({ by: x.by, say: chatFrom(st, ((x.cellar || {}).reply || []).filter(r => r.who === from.id && text.includes(r.hear)).flatMap(r => r.say), "say" + x.id, team) })).filter(x => x.say);
  if (!list.length) return null; const x = list[Math.floor(chatRand(st, "who" + text) * list.length)]; chatTake(st, x.by, x.say); return { by: x.by, k: "reply", text: x.say };
}
export function chatSay(st, round, by, text, team) { chatRound(st, round); st.n++; if (!text) return []; if (chatFree(st, by)) chatTake(st, by, text); else st.used[text] = 1; const r = chatBack(st, by, text, team); return r ? [r] : []; }

export function chatPick(st, round, moments, team) {
  chatRound(st, round); st.n++; const out = [];
  const l = moments.map((m, i) => ({ m, at: chatRand(st, "m" + i) })).sort((a, b) => a.at - b.at).map(x => x.m);
  for (const m of l) {
    if (!chatFree(st, m.by)) continue; const who = team.find(x => x.by === m.by), text = who && chatFrom(st, ((who.cellar || {}).lines || {})[m.k], m.by + m.k, team); if (!text) continue;
    chatTake(st, m.by, text); out.push({ by: m.by, k: m.k, text }); const r = chatBack(st, m.by, text, team); if (r) out.push(r);
  }
  return out;
}
