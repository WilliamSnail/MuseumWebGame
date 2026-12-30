// ================================================================
//  打贏以後在燈下聊一段（翊文 12-25：休息聊天跟回復分開）。純函式：只改傳進來的 P
//    restTalk(P, team, day, seed)  team ＝還在隊裡的旅客編號。回 { id, say: [[旅客, 一句]] }；沒有能聊的回 null
//  段子在 content/cellar/rest_talk.json。說話的人全在隊裡才播；只有一位旅客時挑他自己跟你說的。
//  聊天不給任何東西，跟回理智（chest.js 的 restOf，一天一次）沒有關係。今天聽過的先不重複
//  存檔 P.cellar.talk { date, ids }（只加不刪）
// ================================================================
import { hashStr } from "../core/logic_base.js";
import { REST_TALK } from "./rest_talk.js";

const rcWho = t => [...new Set(t.say.map(x => x[0]))];
export function restTalkPool(team) {
  const solo = REST_TALK.filter(t => rcWho(t).length === 1 && team.includes(rcWho(t)[0]));
  if (team.length < 2) return solo;
  const multi = REST_TALK.filter(t => rcWho(t).length > 1 && rcWho(t).every(id => team.includes(id)));
  return multi.length ? multi : solo; // 湊在一起沒有段子的兩位：各自跟你說
}
export function restTalk(P, team, day, seed = 0) {
  if (!P || !P.cellar) return null; const pool = restTalkPool(team || []); if (!pool.length) return null;
  const old = P.cellar.talk, m = old && old.date === day && Array.isArray(old.ids) ? old : (P.cellar.talk = { date: day, ids: [] });
  let fresh = pool.filter(t => !m.ids.includes(t.id));
  if (!fresh.length) { m.ids = m.ids.filter(id => !pool.some(t => t.id === id)); fresh = pool; }
  const t = fresh[hashStr(`talk:${day}:${seed}:${m.ids.length}`) % fresh.length]; m.ids.push(t.id); return t;
}
