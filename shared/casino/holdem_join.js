// ================================================================
//  德州：看得到開著的桌、可以要求加入（決定 0267）。純函式；讀寫在 functions/casino/holdem.js。
//  t.join ＝ 正在問這一桌的那一位 { uid, nick, until, seen, leave }（一桌一次一位）；t.joinNo[uid] ＝ 被婉拒、取消後，幾點以後才能再問
//  問的人要每隔一陣子再送一次 joinAsk（seen），關掉網頁就作廢
// ================================================================
import { NUM } from "../core/config.js";
import { casHBuyLimits, casHSeats } from "./holdem.js";
import { casYield } from "./seat_yield.js";

const hjSeated = t => casHSeats(t).filter(s => !s.leaving);
const hjHumans = t => hjSeated(t).filter(s => !s.npc);
// 還坐得下館友嗎（旅客會讓位，決定 0246；排隊的館友也算位子）
const hjRoom = t => hjHumans(t).length + casYield(t).length < NUM.casino.holdem.seats;
export const casHJoinPending = (t, now) => (t.join && now < t.join.until && now - t.join.seen < NUM.casino.holdem.joinSeenMs ? t.join : null);
const hjNo = (t, uid, until, now) => {
  const k = t.joinNo || {};
  for (const id of Object.keys(k)) if (k[id] <= now) delete k[id];
  t.joinNo = Object.assign(k, { [uid]: until });
};
// 公開給全館看的那一份：不放籌碼、牌、輸贏。hidden＝隱身的館友 uid（不列出來）。回 null ＝這桌不列
export function casHPublic(t, hidden = new Set()) {
  // 隱身的當作不在：名字不列，空位、問不問得了也照看得見的算（真的滿了由 casHJoinAsk 擋）
  const hide = casHSeats(t).filter(s => !s.npc && hidden.has(s.uid)).length;
  const seats = hjSeated(t).filter(s => s.npc || !hidden.has(s.uid)).map(s => ({ uid: s.uid, nick: s.nick, npc: !!s.npc, playing: s.stack + s.put > 0 }));
  if (!seats.some(s => !s.npc)) return null; // 沒有看得見的館友
  const N = NUM.casino.holdem.seats, open = seats.filter(s => !s.npc).length + casYield(t).length < N;
  return { ...(NUM.casino.holdem.items.on && t.ed === "god" ? { ed: "god" } : {}), bl: t.bl.slice(), min: casHBuyLimits(t).min, free: Math.max(0, N - (t.order.length - hide) - casYield(t).length), open, at: t.at, seats };
}
// 給一個人的畫面晚到的不能蓋掉新的：版本號大的新；一樣大看他自己安靜動作的次數（q，決定 0272）
export const casHViewStale = (cur, r, q = 0) => !!cur && (cur.r > r || (cur.r === r && (cur.q || 0) > q));
// 公開那份會不會變：座位、盲注、誰籌碼用完、換手（換手時再看一次誰隱身）
export const casHSig = t => (t ? JSON.stringify([t.bl, t.hand, casYield(t).length, casHSeats(t).map(s => [s.uid, !!s.leaving, s.stack + s.put > 0])]) : "");
// 問。chips＝問的人錢包裡的籌碼
export function casHJoinAsk(t, uid, nick, chips, now, leave = false, until = 0) {
  const no = reason => ({ ok: false, write: false, reason });
  if (t.seats[uid]) return no("你已經在這桌了。");
  if (!hjHumans(t).length) return no("這桌已經收了。");
  if (!hjRoom(t)) return no("這桌剛好滿了。");
  const min = casHBuyLimits(t).min;
  if (!(chips >= min)) return no(`籌碼不夠：最少要帶 ${min.toLocaleString("en-US")}。`);
  const wait = ((t.joinNo || {})[uid] || 0) - now;
  if (wait > 0) return no(`剛剛才問過，${wait > 60000 ? Math.ceil(wait / 60000) + " 分鐘" : Math.ceil(wait / 1000) + " 秒"}後再問。`);
  const cur = casHJoinPending(t, now);
  if (cur && cur.uid !== uid) return no("有人正在問這桌，等一下。");
  t.join = { uid, nick, until: cur ? cur.until : until || now + NUM.casino.holdem.joinMs, seen: now, leave: !!leave };
  return { ok: true, until: t.join.until };
}
export function casHJoinCancel(t, uid, now) {
  if (!t.join || t.join.uid !== uid) return { ok: true, write: false };
  delete t.join;
  hjNo(t, uid, now + NUM.casino.holdem.joinCancelMs, now);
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
    hjNo(t, uid, now + NUM.casino.holdem.joinCoolMs, now);
    return { ok: true, yes: false, asker: q };
  }
  if (!hjRoom(t)) return { ok: true, yes: false, full: true, asker: q };
  return { ok: true, yes: true, asker: q };
}
// ---------- 答應以後、寫公開表時的判斷（讀寫在 functions/casino/holdem.js） ----------
// 能不能把他移過來。other＝他在別桌的樣子 { busy?: 原因, seat?: 說明 } 或 null；leave＝他問的時候有沒有同意離開
export function casHJoinMoveNo(other, leave, members, member) {
  if (other && other.busy) return other.busy;
  if (other && other.seat && !leave) return "他剛在別桌坐下，沒問過他，先不移。";
  if (!member && members >= NUM.casino.holdem.seats) return "那桌剛好滿了。"; // 滿了不能先把他拉出舊桌
  return null;
}
// 一次只能問一桌：cur 是他現在記著的那一筆。回傳 cur 是不是指著 pid
export const casHAskIs = (cur, pid) => !!cur && cur.pid === pid;
export const casHAskBusy = (cur, pid, now) => !!cur && cur.pid !== pid && cur.until > now;
// 要記下的那一筆：同一桌、還沒過期就沿用原本的 until（重送不會一直往後推）
export const casHAskClaim = (cur, pid, now) => ({ pid, until: cur && cur.pid === pid && cur.until > now ? cur.until : now + NUM.casino.holdem.joinMs });
// 取消的回答。had＝有沒有收到那一筆；inHere＝他已經在這桌的隊伍裡
export const casHCancelReply = (had, inHere) => (had ? { ok: true } : { ok: false, reason: inHere ? "對方已經答應了。" : "這次詢問已經結束。" });
// 公開表：掛著的比較新才不寫
export const casHTableStale = (cur, r) => !!cur && cur.r > r;
// 寫完再看一次桌子：收掉了要刪掉；座位又變了要照新的再寫
export function casHTableAfter(latest, written) {
  if (!latest) return "remove";
  return (latest.rev || 0) > (written.rev || 0) && casHSig(latest) !== casHSig(written) ? "again" : "done";
}
// 桌子還能不能問：有館友在線就能（自己一個人等很久也算）
export const casHTableGone = (t, online) => !t || !online;
// 桌上的館友畫面要出的小卡
export function casHJoinView(t, uid, now) {
  const q = casHJoinPending(t, now);
  return q && hjHumans(t).some(s => s.uid === uid) ? { join: Object.assign({}, q) } : {};
}
