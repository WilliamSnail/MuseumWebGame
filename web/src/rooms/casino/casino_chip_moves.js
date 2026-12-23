// ================================================================
//  德州的籌碼怎麼動（12-23）：比桌子重畫前後差在哪，算出要演哪幾段。跟牌的 compare 同壹個想法：畫面只管照現在的樣子畫，不用另外喊動畫。
//    readChips(桌子)      現在桌上的籌碼：底池、每個人手邊的、下注圈裡的、還沒開桌時的四疊盲注
//    chipMoves(上次, 現在) 要演的：bet 下注、pot 收進底池、win 贏家收走、away 有人離桌、tidy 收走四疊盲注
//    heapOf(籌碼, 大盲)    幾萬換成幾疊幾枚，給 data-chips 用
//  桌子上要標的（畫面檔負責）：
//    .seats 加 data-round="第幾手.第幾輪"：換輪的時候，下注圈裡的才會收進底池
//    籌碼堆 <span class="seats-heap" data-chips="顏色:幾枚 顏色:幾枚">：底池加 data-heap="pot"，四疊盲注是 data-heap="lv0"～"lv3"，手邊的不用標（照坐在哪個 .cas-seat 認）
//    贏家的 .cas-seat 加 .win（有人贏了，底池就當作空的）
//  不碰 three.js、不碰伺服器，測試在 test/web/casino_chip_moves.test.cjs。
// ================================================================
export const parseChips = s => String(s || "").trim().split(/\s+/).filter(Boolean).map(x => x.split(":").map(Number)).filter(([c, n]) => c >= 0 && n > 0);
export const seatKey = el => { const s = el.closest(".cas-seat"); return !s ? "" : s.classList.contains("me") ? "me" : "u-" + s.dataset.uid; };
export const heapKey = el => el.dataset.heap || seatKey(el);
const colorOf = el => +(/\bc(\d)/.exec(el.className) || [0, 0])[1];
const MOST = 14; // 壹疊最多幾枚
// 好幾堆合成壹堆：同壹色疊在壹起
export function mergeChips(...lists) { const sum = new Map(); lists.flat().forEach(([c, n]) => sum.set(c, (sum.get(c) || 0) + n)); return [...sum].map(([c, n]) => [c, Math.min(MOST, n)]); }
const asHeap = discs => mergeChips(discs.map(c => [c, 1]));
// 看得出誰多誰少就好，不是真的面額：每多壹倍多幾枚，最多三疊
export function heapOf(chips, bb) {
  if (!(chips > 0)) return ""; const n = Math.max(1, Math.min(27, Math.round(Math.log2(1 + chips / Math.max(1, bb)) * 3)));
  return n <= 4 ? `0:${n}` : n <= 12 ? `0:${Math.ceil(n / 2)} 1:${Math.floor(n / 2)}` : `1:${Math.ceil(n / 3)} 2:${Math.ceil((n - 1) / 3)} 0:${Math.floor(n / 3)}`;
}

export function readChips(root) {
  const heaps = new Map(), bets = new Map(), seats = [...root.querySelectorAll(".cas-seat")];
  root.querySelectorAll(".seats-heap").forEach(el => heaps.set(heapKey(el), parseChips(el.dataset.chips)));
  root.querySelectorAll(".blackjack-ring").forEach(el => { const l = [...el.querySelectorAll(".blackjack-disc")].map(colorOf); if (l.length) bets.set(seatKey(el), l); });
  const win = seats.filter(s => s.classList.contains("win")).map(seatKey); if (win.length && heaps.has("pot")) heaps.set("pot", []);
  return { on: [...heaps.keys()].some(k => k === "pot" || /^lv/.test(k)), round: root.dataset.round || "", seats: seats.map(seatKey), heaps, bets, win };
}
export function chipMoves(was, now) {
  if (!was || (!was.on && !now.on)) return []; // 21 點的籌碼有自己的演法
  const out = [], pot = was.heaps.get("pot") || [], hand = r => r.split(".")[0], fresh = was.round !== now.round, into = [];
  for (const [who, l] of was.bets) if (now.heaps.has("pot") && (fresh || !now.bets.has(who))) into.push({ who, chips: l }); // 換輪了，或是那個人不在了：他下的注還是底池的
  if (into.length && (now.win.length || now.heaps.get("pot").length)) out.push({ kind: "pot", from: into, before: pot, after: mergeChips(pot, asHeap(into.flatMap(x => x.chips))) });
  if (now.win.length && (!was.win.length || hand(was.round) !== hand(now.round))) { const all = mergeChips(pot, asHeap(into.flatMap(x => x.chips))); if (all.length) out.push({ kind: "win", to: now.win, chips: all }); }
  for (const [who, l] of now.bets) { const old = fresh ? 0 : (was.bets.get(who) || []).length; if (l.length > old && was.seats.includes(who)) out.push({ kind: "bet", who, chips: l.slice(old), keep: old }); }
  for (const [k, l] of was.heaps) { if (!l.length || now.heaps.has(k)) continue; if (/^lv/.test(k)) out.push({ kind: "tidy", key: k, chips: l }); else if (k !== "pot" && !now.seats.includes(k)) out.push({ kind: "away", key: k, chips: l }); }
  return out;
}
