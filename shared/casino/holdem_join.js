// ================================================================
//  德州：看得到開著的桌、可以要求加入（決定 0267）。純函式；讀寫在 functions/casino/holdem.js。
//  t.join ＝ 正在問這一桌的那一位 { uid, nick, until }（一桌一次一位）；t.joinNo[uid] ＝ 被婉拒後，幾點以後才能再問
// ================================================================
import { NUM } from "../core/config.js";
import { casHBuyLimits, casHSeats } from "./holdem.js";
import { casYield } from "./seat_yield.js";

const hjSeated = t => casHSeats(t).filter(s => !s.leaving);
const hjHumans = t => hjSeated(t).filter(s => !s.npc);
// 還坐得下館友嗎（旅客會讓位，決定 0246；排隊的館友也算位子）
const hjRoom = t => hjHumans(t).length + casYield(t).length < NUM.casino.holdem.seats;
export const casHJoinPending = (t, now) => (t.join && now < t.join.until ? t.join : null);
// 公開給全館看的那一份：不放籌碼、牌、輸贏。hidden＝隱身的館友 uid（不列出來）。回 null ＝這桌不列
export function casHPublic(t, hidden = new Set()) {
  const seats = hjSeated(t).filter(s => s.npc || !hidden.has(s.uid)).map(s => ({ uid: s.uid, nick: s.nick, npc: !!s.npc, playing: s.stack + s.put > 0 }));
  if (!seats.some(s => !s.npc)) return null; // 沒有看得見的館友
  return { bl: t.bl.slice(), min: casHBuyLimits(t).min, free: Math.max(0, NUM.casino.holdem.seats - t.order.length - casYield(t).length), open: hjRoom(t), seats };
}
// 公開那份會不會變：座位、盲注、誰籌碼用完、換手（換手時再看一次誰隱身）
export const casHSig = t => (t ? JSON.stringify([t.bl, t.hand, casYield(t).length, casHSeats(t).map(s => [s.uid, !!s.leaving, s.stack + s.put > 0])]) : "");
// 問。chips＝問的人錢包裡的籌碼
export function casHJoinAsk(t, uid, nick, chips, now) {
  const no = reason => ({ ok: false, write: false, reason });
  if (t.seats[uid]) return no("你已經在這桌了。");
  if (!hjHumans(t).length) return no("這桌已經收了。");
  if (!hjRoom(t)) return no("這桌坐滿了。");
  const min = casHBuyLimits(t).min;
  if (!(chips >= min)) return no(`籌碼不夠：最少要帶 ${min.toLocaleString("en-US")}。`);
  const wait = ((t.joinNo || {})[uid] || 0) - now;
  if (wait > 0) return no(`剛剛被婉拒，${Math.ceil(wait / 60000)} 分鐘後再問。`);
  const cur = casHJoinPending(t, now);
  if (cur && cur.uid !== uid) return no("有人正在問這桌，等一下。");
  t.join = { uid, nick, until: cur ? cur.until : now + NUM.casino.holdem.joinMs };
  return { ok: true, until: t.join.until };
}
export function casHJoinCancel(t, uid) {
  if (!t.join || t.join.uid !== uid) return { ok: true, write: false };
  delete t.join;
  return { ok: true };
}
// 桌上的館友 by 回答 uid。兩個人同時按只算第一個
export function casHJoinAnswer(t, by, uid, yes, now) {
  const no = reason => ({ ok: false, write: false, reason });
  if (!hjHumans(t).some(s => s.uid === by)) return no("你不在這桌。");
  const q = casHJoinPending(t, now);
  if (!q || q.uid !== uid) return no("已經有人回答，或他不等了。");
  delete t.join;
  if (!yes) {
    const k = t.joinNo || {};
    for (const id of Object.keys(k)) if (k[id] <= now) delete k[id];
    t.joinNo = Object.assign(k, { [uid]: now + NUM.casino.holdem.joinCoolMs });
    return { ok: true, yes: false, asker: q };
  }
  if (!hjRoom(t)) return { ok: true, yes: false, full: true, asker: q };
  return { ok: true, yes: true, asker: q };
}
// 桌上的館友畫面要出的小卡
export function casHJoinView(t, uid, now) {
  const q = casHJoinPending(t, now);
  return q && hjHumans(t).some(s => s.uid === uid) ? { join: Object.assign({}, q) } : {};
}
