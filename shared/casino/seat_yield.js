// ================================================================
//  滿桌時旅客讓位給館友（決定 0246，翊文 12-25：「要讓位」）。21 點（table.js）、德州（holdem.js）共用。純函式：只改傳進來的桌子 t 和 o 給的東西。
//  兩手之間：馬上讓。打到一半：先記下來，這手打完、下壹手開始前旅客走、館友坐下。
//  記在桌子上：t.yield [{ uid, nick, npc 要走的那個位子, until 等到什麼時候, seen 最後壹次回報「還在等」, amount 德州要帶多少 }]，照按的先後排。
//    t.gave [{ n, npc, line, nick, to, at }] 這 20 秒的讓位（畫面寫那句話）；t.yieldNo { uid: { n, reason, at } } 沒坐成的原因。
//  排隊的人也算位子：別人、旅客的邀請、「可以坐嗎」都要用 casYieldFull。
//  錢：排隊不扣錢；真的坐下（o.sit）才扣。
//  o（兩種桌子各自給）：{ seats 壹桌幾人, npcs() 還在座的旅客座位（照入座順序）, check(q) 坐不了的原因或 null, sit(q) 讓他坐下, go(座位, 話) 讓旅客走, tidy() 先收掉已經離桌的空殼 }
//  數字：NUM.casino.yieldMs。
// ================================================================
import { NUM } from "../core/config.js";
import { secretSeed } from "../core/logic_base.js";

export const CAS_YIELD_LINES = ["你坐吧，我去走走。", "位子讓你。", "我坐夠了，換你。"]; // 每句最多 10 個字（草稿，Yuga 可以改）
const SY_NOTE_MS = 60000; // 「沒坐成」的原因留多久

export const casYield = t => (Array.isArray(t.yield) ? t.yield : []);
export const casYieldFull = (t, seats) => t.order.length + casYield(t).length >= seats;
const syFind = (t, uid) => casYield(t).find(q => q.uid === uid);
const syDrop = (t, uid) => { t.yield = casYield(t).filter(q => q.uid !== uid); if (!t.yield.length) delete t.yield; };
function syNo(t, uid, reason, now) {
  t.yn = (t.yn | 0) + 1;
  t.yieldNo = Object.assign(Object.fromEntries(Object.entries(t.yieldNo || {}).filter(([, x]) => now - x.at < SY_NOTE_MS)), { [uid]: { n: t.yn, reason, at: now } });
}
const syGave = (t, now) => (Array.isArray(t.gave) ? t.gave : []).filter(g => now - g.at < 20000);
// 坐最久、還沒指定讓給別人的旅客（本來打完就要走的先挑）
function syPick(t, o) {
  const taken = casYield(t).map(q => q.npc), l = o.npcs().filter(s => !taken.includes(s.uid));
  return l.find(s => s.npc.bye) || l[0] || null;
}
// 要讓的那位自己走了：換壹位
function syRetarget(t, o) {
  for (const q of casYield(t)) if (!o.npcs().some(s => s.uid === q.npc)) { q.npc = null; const s = syPick(t, o); q.npc = s ? s.uid : null; }
}

// 處理排隊的人。kick：現在可以請旅客走（兩手之間）；不給＝只把空出來的位子給排隊的人。回傳有沒有改
export function casYieldRun(t, o, ctx, now, kick) {
  if (!casYield(t).length) return false;
  let moved = false;
  if (kick && o.tidy) o.tidy();
  for (const q of casYield(t).slice()) {
    if (t.seats[q.uid]) { syDrop(t, q.uid); moved = true; continue; }
    if (now - q.seen > NUM.casino.yieldSeenMs) { syDrop(t, q.uid); syNo(t, q.uid, "離開太久了，沒有幫你坐下。", now); moved = true; continue; } // 關網頁、斷線的人不能扣他的籌碼
    if (now >= q.until) { syDrop(t, q.uid); syNo(t, q.uid, "等太久了，這次沒坐成。", now); moved = true; continue; }
    const free = t.order.length < o.seats;
    if (!free && !kick) continue;
    if (now - q.seen > NUM.casino.yieldFreshMs) continue; // 好一陣子沒回報：先留位子，不換人
    syRetarget(t, o);
    const s = free ? null : o.npcs().find(x => x.uid === q.npc) || null, no = !free && !s ? "這桌坐滿了。" : o.check(q);
    if (no) { syDrop(t, q.uid); syNo(t, q.uid, no, now); moved = true; continue; } // 坐不了：旅客不用走
    if (s) {
      const line = CAS_YIELD_LINES[secretSeed(`${ctx.secret || ""}|${ctx.day}|${t.pid}|${s.uid}|${now}|yield`, ctx.day) % CAS_YIELD_LINES.length];
      t.asked = Object.assign({}, t.asked, { [s.npc.id]: now }); // 剛讓位：過壹陣子才會再走過來問
      t.gn = (t.gn | 0) + 1;
      t.gave = syGave(t, now).concat({ n: t.gn, npc: s.uid, nick: s.nick, to: q.nick, line, at: now });
      o.go(s, line);
    }
    o.sit(q); syDrop(t, q.uid); moved = true;
  }
  if (casYield(t).length) syRetarget(t, o);
  return moved;
}
// 館友 uid 想坐滿桌。回傳 { ok, seated 坐下了 }、{ ok, waiting 在等 } 或 { ok: false, reason }
export function casYieldAsk(t, o, ctx, uid, nick, amount, now, kick) {
  const full = { ok: false, reason: "這桌坐滿了。" };
  if (now == null) return full;
  let q = syFind(t, uid);
  const s = q ? null : syPick(t, o);
  if (!q && !s && casYieldFull(t, o.seats)) { // 沒有旅客可讓；空殼收掉說不定就有位子
    if (!(kick && o.tidy)) return full;
    o.tidy(); if (casYieldFull(t, o.seats)) return full;
  }
  const next = { uid, nick, npc: q ? q.npc : s ? s.uid : null, until: q ? q.until : now + NUM.casino.yieldMs, seen: now };
  if (amount != null) next.amount = amount;
  const no = o.check(next);
  if (no) { if (q) syDrop(t, uid); return { ok: false, reason: no }; }
  if (q) Object.assign(q, next); else t.yield = casYield(t).concat(next);
  casYieldRun(t, o, ctx, now, kick);
  if (t.seats[uid]) return { ok: true, seated: true };
  if (syFind(t, uid)) return { ok: true, waiting: true };
  const n = (t.yieldNo || {})[uid];
  return n ? { ok: false, reason: n.reason } : full;
}
// 排隊的人回報「還在等」
export function casYieldSeen(t, uid, now) { const q = syFind(t, uid); if (!q) return false; q.seen = now; return true; }
// 不等了、離桌。回傳本來有沒有在排
export function casYieldOff(t, uid) { if (!syFind(t, uid)) return false; syDrop(t, uid); return true; }
// 給畫面的：wait 我在等誰讓、no 我沒坐成的原因、canSit 我現在按坐下有沒有用、gave 剛剛誰讓位
export function casYieldView(t, uid, now, o) {
  const q = syFind(t, uid), s = q && t.seats[q.npc], n = (t.yieldNo || {})[uid], g = syGave(t, now);
  return {
    wait: q && now < q.until ? { name: s ? s.nick : "旅客", npc: q.npc, until: q.until } : null,
    no: n && now - n.at < SY_NOTE_MS ? { n: n.n, reason: n.reason } : null,
    queue: casYield(t).filter(x => x.uid !== uid).map(x => x.nick), // 桌上的人看得到誰在等
    canSit: !t.seats[uid] && !q && (!casYieldFull(t, o.seats) || !!syPick(t, o)),
    gave: g.length ? g.map(x => Object.assign({}, x)) : null,
  };
}
