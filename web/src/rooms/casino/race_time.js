// ================================================================
//  佩佩賽跑的時間軸（純函式，決定 0265）：伺服器算好的 view.run → 第幾秒，誰在第幾格、出了什麼事。立體跑道（race_3d.js）照它畫。
//  整場是時間的函式：中途進來、切分頁回來、放慢重看都只是換壹個秒數。
//    raceTime(view) → { B 壹拍幾秒, x(p, t) 第幾格, speed(p, t) 每秒幾格, beat(p, t) 這壹拍走幾格, hits: [{ p, t, at, d, key, by }], trips: [{ p, t }], surges: [{ p, t, by }] 喊加油喊到衝壹下的（決定 0271，多的那壹格已經算在 beats 裡）, cross: [五個衝線的秒數|null], order 還沒全部抽完是 null, lead 最先衝線的|null, end 第三名衝線後, slow 重看從哪到哪|null（重看會來不及在結算前演完就跳過）, waits(t) 牠們到了、還在等名次, tie, total }
//      跑的時候分段給（決定 0268）：beats 只有前幾拍也能算，還沒給的那幾拍就慢慢停在原地；還沒有名次的時候 end、total 是無限，重看和宣布等有了才演
//      hits 裡 live 的是跑的時候丟的：那壹拍壹開始就碰到，沒有 at，有 beat
//    raceJoin(舊的, 新的, t) → 新的，但是第 t 秒從舊的那個位置接過去。新的壹段晚到的時候，才不會跳壹下
//  秒數從 run.start（倒數完、閘門打開）起算，倒數是 -3～0
//  落在哪壹格、踩到什麼，讀規則那壹支（shared/casino/race_odds.js 的 casRaceLand）
// ================================================================
import { NUM } from "../../../../shared/core/config.js";
import { casRaceLand, casRaceLane } from "../../../../shared/casino/race_odds.js";

export const SLOW_SEC = 3.6, WIN_SEC = 2.4;
const WAIT = 1.5; // 下壹段晚到的時候，幾秒內慢下來
export const COUNT = 3; // 倒數幾秒（race_room.js 的 RACE_COUNTDOWN_MS）：第壹拍在跑的那壹步開始後這麼久
const c01 = v => Math.max(0, Math.min(1, v)), sm = t => t * t * (3 - 2 * t);

// 平面跑道的 standing()：欄位跟立體跑道（race_3d.js）一樣，少了小圖和名次欄會丟錯（12-27）
export const flatStanding = (now, L) => ({ at: now.map(Math.floor), pos: now.slice(), home: now.map(x => x >= L), order: now.map((x, p) => p).sort((a, b) => now[b] - now[a] || a - b) });

export function raceTime(v) {
  const B = v.run.beatMs / 1000, L = v.L, beats = v.run.beats, order = v.run.order, C = NUM.casino.race, EASE = 0.42, run = [], hits = [], trips = [], cross = [null, null, null, null, null];
  for (let p = 0; p < 5; p++) {
    const things = casRaceLane(v.things, p), live = v.things.filter(c => c.p === p && c.beat != null), base = [v.up === p ? C.cheerPlus : 0], off = [], r = { base, off, fin: null, want: [] }; let x = base[0], used = 0;
    for (let b = 0; b < beats.length && !r.fin; b++) {
      const was = used; for (const c of live) if (c.beat === b) { [x, used] = casRaceLand(x, c.d, things, used); off.push({ t: b * B, d: c.d }); hits.push({ p, t: b * B, at: null, beat: b, live: true, d: c.d, key: c.key, by: c.by }); } // 跟 casRaceRunSeg 壹樣：先推，再走
      const s = beats[b][p], [y, now] = casRaceLand(x, s, things, used), hit = things.filter((_, i) => (now & ~was) >> i & 1); used = now; if (!s && x < L) trips.push({ p, t: b * B }); base.push(base[b] + s);
      if (y >= L) r.fin = { b, over: y - L, from: x }; x = y;
      hit.forEach(c => r.want.push({ c, b }));
    }
    // 下壹段還沒到：不停在原地，照自己平均的壹半速度慢慢收，最多多跑兩格多，不碰還沒踩到的東西、不過線
    const room = Math.min(L - 1, ...things.filter((c, i) => !(used >> i & 1) && c.at > x).map(c => c.at - 0.3)) - x;
    r.drift = order || r.fin || !beats.length || base.length < 2 || base[base.length - 1] === base[base.length - 2] ? 0 : Math.max(0, Math.min(room, (base[base.length - 1] - base[0]) / beats.length / 2 / B * WAIT));
    run.push(r);
  }
  // 同壹拍衝線的：衝得遠的先到，壹樣遠的同時到（抽籤的結果差壹點點，看不出來）
  run.forEach((r, p) => { if (r.fin) cross[p] = (r.fin.b + 0.94 - 0.1 * Math.min(5, r.fin.over)) * B + (order ? order.indexOf(p) : p) * 0.002; });
  // 中間的格子用平滑的曲線連起來，不會壹拍壹頓；0 格就是停住
  const knots = run.map(r => { const d = r.base.slice(1).map((y, i) => y - r.base[i]), m = [d[0] || 0]; for (let i = 1; i < d.length; i++) m.push(d[i - 1] * d[i] > 0 ? 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]) : 0); m.push(Math.min(r.drift / WAIT * B, 3 * (d[d.length - 1] || 0))); return m; });
  const along = (p, t) => { const r = run[p], n = r.base.length - 1; if (t <= 0 || !n) return r.base[0]; const i = Math.floor(t / B); if (i >= n) return r.base[n] + r.drift * (1 - Math.exp(-(t - n * B) / WAIT)); const u = t / B - i, a = r.base[i], b = r.base[i + 1], m = knots[p]; return (2 * u ** 3 - 3 * u * u + 1) * a + (u ** 3 - 2 * u * u + u) * m[i] + (3 * u * u - 2 * u ** 3) * b + (u ** 3 - u * u) * m[i + 1]; };
  const shift = (p, t) => run[p].off.reduce((n, o) => n + o.d * sm(c01((t - o.t) / EASE)), 0);
  run.forEach((r, p) => r.want.forEach(({ c, b }) => { let t = b * B; const last = (b + 1) * B - 0.01; while (t < last && along(p, t) + shift(p, t) < c.at) t += 0.01; r.off.push({ t, d: c.d }); hits.push({ p, t, at: c.at, d: c.d, key: c.key, by: c.by }); }));
  const x = (p, t) => {
    const f = run[p].fin, tc = cross[p]; if (tc == null || t < f.b * B) return along(p, t) + shift(p, t);
    const t0 = f.b * B, from = along(p, t0) + shift(p, t0), v0 = (L - from) / (tc - t0); return t < tc ? from + v0 * (t - t0) : L + Math.min(6, v0) * 0.5 * (1 - Math.exp(-(t - tc) / 0.5)); // 衝過去以後慢慢停
  };
  // 名次要到最後壹段抽的時候（那壹段開始前 lockSec 秒）才知道，前三名早就到了的話，要等到那時候才能重看；多留壹秒給網路。用算的，每個人看到的才會壹樣
  const came = [0, 1, 2, 3, 4].filter(p => cross[p] != null).sort((a, b) => cross[a] - cross[b]), first = came[0], lead = order ? order[0] : first == null ? null : first, known = v.run.seg ? (Math.ceil(beats.length / v.run.seg) - 1) * v.run.seg * B - C.lockSec + 1 : 0;
  const end = order ? Math.max((cross[order[2]] == null ? beats.length * B : cross[order[2]]) + 0.35, known) : Infinity, win = lead == null || cross[lead] == null ? end : cross[lead], slow = order && (v.run.close || v.run.tie) && end + SLOW_SEC + WIN_SEC <= (v.runSec || 35) - COUNT ? [win - 0.65, win + 0.25] : null;
  hits.sort((a, b) => a.t - b.t);
  // 宣布第壹名的時候，後面兩隻要跑完（等牠們，但不等到結算以後）
  const back = end + (slow ? SLOW_SEC : 0), tail = order ? Math.max(...cross.map(c => c || 0)) - end + 1 : 0, total = Math.max(back + WIN_SEC, Math.min(back + tail, (v.runSec || 35) - COUNT));
  // 等名次：第三名到了以後。看得出要等超過 1.5 秒的，半秒就先寫，才不會閃壹下
  const ripe = came.length > 2 ? cross[came[2]] + 0.35 : Infinity, plan = order ? end : beats.length * B - C.lockSec + 1, waits = t => t < end && t > ripe + (plan - ripe > 1.5 ? 0.5 : 1.5);
  const surges = (v.run.surge || []).filter(s => s.beat < beats.length).map(s => ({ p: s.p, t: s.beat * B, by: s.by || [] }));
  return { B, L, x, cross, hits, trips, surges, order, lead, end, win, slow, waits, tie: !!v.run.tie, total, speed: (p, t) => (x(p, t + 0.04) - x(p, t - 0.04)) / 0.08, beat: (p, t) => (t < 0 || (cross[p] != null && t > cross[p]) ? null : (beats[Math.floor(t / B)] || [])[p]) };
}

export function raceJoin(was, next, t) {
  const gap = [0, 1, 2, 3, 4].map(p => was.x(p, t) - next.x(p, t)); if (gap.every(g => Math.abs(g) < 0.01)) return next;
  const hold = [0, 1, 2, 3, 4].map(p => [was.x(p, t), next.x(p, t)]);
  const x = (p, s) => { const g = gap[p]; if (g > 0 && s >= t) { const y = next.x(p, s); return Math.max(y, hold[p][0], Math.min(next.L - 0.05, hold[p][0] + 0.3 * Math.max(0, y - hold[p][1]))); } /* 等的時候跑過頭了：慢慢走，等真的追上來，不倒退 */ const k = c01((s - t) / Math.max(0.5, Math.abs(g) * 0.3)); return next.x(p, s) + (s < t ? 0 : g * (1 - k) ** 2); }; // 落後越多，追越久
  return { ...next, x, speed: (p, s) => (x(p, s + 0.04) - x(p, s - 0.04)) / 0.08 };
}
