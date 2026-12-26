// ================================================================
//  佩佩賽跑的時間軸（純函式，決定 0265）：伺服器算好的 view.run → 第幾秒，誰在第幾格、出了什麼事。立體跑道（race_3d.js）照它畫。
//  整場是時間的函式：中途進來、切分頁回來、放慢重看都只是換壹個秒數。
//    raceTime(view) → { B 壹拍幾秒, x(p, t) 第幾格, speed(p, t) 每秒幾格, beat(p, t) 這壹拍走幾格, hits: [{ p, t, at, d, key, by }], trips: [{ p, t }], cross: [五個衝線的秒數|null], order, end 第三名衝線後, slow 重看從哪到哪|null, tie, total }
//  秒數從 run.start（倒數完、閘門打開）起算，倒數是 -3～0
//  落在哪壹格、踩到什麼，讀規則那壹支（shared/casino/race_odds.js 的 casRaceLand）
// ================================================================
import { NUM } from "../../../../shared/core/config.js";
import { casRaceLand, casRaceLane } from "../../../../shared/casino/race_odds.js";

export const SLOW_SEC = 3.6, WIN_SEC = 2.4;
const c01 = v => Math.max(0, Math.min(1, v)), sm = t => t * t * (3 - 2 * t);

export function raceTime(v) {
  const B = v.run.beatMs / 1000, L = v.L, beats = v.run.beats, order = v.run.order, EASE = 0.42, run = [], hits = [], trips = [], cross = [null, null, null, null, null];
  for (let p = 0; p < 5; p++) {
    const things = casRaceLane(v.things, p), base = [v.up === p ? NUM.casino.race.cheerPlus : 0], off = [], r = { base, off, fin: null }; let x = base[0], used = 0;
    for (let b = 0; b < beats.length && !r.fin; b++) {
      const s = beats[b][p], [y, now] = casRaceLand(x, s, things, used), hit = things.filter((_, i) => (now & ~used) >> i & 1); used = now; if (!s) trips.push({ p, t: b * B }); base.push(base[b] + s);
      if (y >= L) r.fin = { b, over: y - L, from: x }; x = y;
      hit.forEach(c => { r.want = (r.want || []).concat({ c, b }); });
    }
    run.push(r);
  }
  // 同壹拍衝線的：衝得遠的先到，壹樣遠的同時到（抽籤的結果差壹點點，看不出來）
  run.forEach((r, p) => { if (r.fin) cross[p] = (r.fin.b + 0.94 - 0.1 * Math.min(5, r.fin.over)) * B + order.indexOf(p) * 0.002; });
  // 中間的格子用平滑的曲線連起來，不會壹拍壹頓；0 格就是停住
  const knots = run.map(r => { const d = r.base.slice(1).map((y, i) => y - r.base[i]), m = [d[0] || 0]; for (let i = 1; i < d.length; i++) m.push(d[i - 1] * d[i] > 0 ? 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]) : 0); m.push(0); return m; });
  const along = (p, t) => { const r = run[p], n = r.base.length - 1; if (t <= 0 || !n) return r.base[0]; const i = Math.floor(t / B); if (i >= n) return r.base[n]; const u = t / B - i, a = r.base[i], b = r.base[i + 1], m = knots[p]; return (2 * u ** 3 - 3 * u * u + 1) * a + (u ** 3 - 2 * u * u + u) * m[i] + (3 * u * u - 2 * u ** 3) * b + (u ** 3 - u * u) * m[i + 1]; };
  const shift = (p, t) => run[p].off.reduce((n, o) => n + o.d * sm(c01((t - o.t) / EASE)), 0);
  run.forEach((r, p) => (r.want || []).forEach(({ c, b }) => { let t = b * B; const last = (b + 1) * B - 0.01; while (t < last && along(p, t) + shift(p, t) < c.at) t += 0.01; r.off.push({ t, d: c.d }); hits.push({ p, t, at: c.at, d: c.d, key: c.key, by: c.by }); }));
  const x = (p, t) => {
    const f = run[p].fin, tc = cross[p]; if (tc == null || t < f.b * B) return along(p, t) + shift(p, t);
    const t0 = f.b * B, from = along(p, t0) + shift(p, t0), v0 = (L - from) / (tc - t0); return t < tc ? from + v0 * (t - t0) : L + Math.min(6, v0) * 0.5 * (1 - Math.exp(-(t - tc) / 0.5)); // 衝過去以後慢慢停
  };
  const third = cross[order[2]], end = (third == null ? beats.length * B : third) + 0.35, win = cross[order[0]] == null ? end : cross[order[0]], slow = v.run.close || v.run.tie ? [win - 0.65, win + 0.25] : null;
  hits.sort((a, b) => a.t - b.t);
  return { B, L, x, cross, hits, trips, order, end, win, slow, tie: !!v.run.tie, total: end + (slow ? SLOW_SEC : 0) + WIN_SEC, speed: (p, t) => (x(p, t + 0.04) - x(p, t - 0.04)) / 0.08, beat: (p, t) => (t < 0 || (cross[p] != null && t > cross[p]) ? null : (beats[Math.floor(t / B)] || [])[p]) };
}
