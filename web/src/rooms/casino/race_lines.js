// 賽馬的「我這場怎樣」幾行字：同壹隻、同壹種押法分幾次押的合成壹行（翊文 12-26 玩到同壹隻寫了 6 行）。
// 只算字，不碰畫面；名字、金額的寫法由呼叫的人給。
import { casRaceHit } from "../../../../shared/casino/race.js";
import { casSbPay } from "../../../../shared/casino/side_bets.js";

export const RACE_LINES_MAX = 5; // 結算卡最多幾行
const odd = m => Math.floor(m * 10 + 1e-6) / 10; // 跟畫面壹樣取壹位往下捨

// [{ k, p, q（猜兩隻的才有）, amt 加起來, m 開跑時的賠率, was 押的時候看到的（每筆不壹樣就是 null）, moved 有沒有哪筆變過 }]
export function groupBets(bets) {
  const out = new Map();
  for (const b of bets) {
    const id = `${b.k}|${b.p}|${b.q}`, was = b.m0 === undefined ? odd(b.m) : odd(b.m0);
    const g = out.get(id);
    if (!g) out.set(id, { k: b.k, p: b.p, ...(b.q === undefined ? null : { q: b.q }), amt: b.amt, m: b.m, was, moved: was !== odd(b.m), list: [b] });
    else { g.amt += b.amt; g.moved = g.moved || was !== odd(b.m); if (g.was !== was) g.was = null; g.list.push(b); }
  }
  return [...out.values()];
}
// 「×3.4 → ×3.1」；每筆押的時候不壹樣就只寫開跑的
export const movedText = g => (g.was === null ? `開跑時 ×${odd(g.m)}` : `×${g.was} → ×${odd(g.m)}`);

// 同樣的句子合成壹行加「×3」
export function fold(lines) {
  const n = new Map();
  for (const t of lines) n.set(t, (n.get(t) || 0) + 1);
  return [...n].map(([t, k]) => (k > 1 ? `${t} ×${k}` : t));
}

// 兩隻的沒中：差在哪
function missWhy(g, order) {
  if (g.q === undefined) return null;
  const n = [g.p, g.q].filter(p => order.slice(0, 2).includes(p)).length;
  return n === 1 ? "只中壹隻" : n === 2 && g.k === "order" ? "順序反了" : null;
}
// 輸贏：中的排前面，拿回多的在前（列不下時最大的那筆不能被收掉）。[{ g（groupBets 那壹組）, hit 中了沒, pay 拿回多少 }]；怎麼畫在 race_result.js
export function resultRows(bets, order) {
  return groupBets(bets).map(g => {
    const hit = casRaceHit(g, order);
    return { g, hit, pay: hit ? g.list.reduce((a, b) => a + casSbPay(b.amt, b.m), 0) : 0, why: hit ? null : missWhy(g, order) };
  }).sort((a, b) => b.hit - a.hit || b.pay - a.pay);
}
export const movedLines = (bets, name) => groupBets(bets).filter(g => g.moved).map(g => `賠率變過：${name(g)} ${movedText(g)}`);

// 超過 max 行：照傳進來的順序（重要的在前）留前面的
export const capLines = (lines, max = RACE_LINES_MAX) => lines.filter(Boolean).slice(0, max);

// 這壹隻上我押了多少、按了幾次（照押法分開）。waiting：按了、伺服器還沒回的，先算進去
export function stakeOf(bets, waiting, p) {
  return ["first", "two", "pair", "order"].map(k => {
    const list = [...bets, ...waiting].filter(b => (b.p === p || b.q === p) && b.k === k); // 猜兩隻的兩張卡都算
    return { k, n: list.length, amt: list.reduce((a, b) => a + b.amt, 0), units: list.map(b => b.amt) };
  }).filter(x => x.n);
}
