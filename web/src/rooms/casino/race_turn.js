// ================================================================
//  賽馬的隨機賽道轉方向（美術統籌 12-26）：最後直線是最好看的時候，電腦讓它橫的往右衝，手機讓它直的往上衝。
//    turnTrack(casTrackMake 做的賽道, 是不是窄畫面)   整條轉 90 度的倍數，回壹條轉好的（at、lane 都轉好了）。格數、坡、彎都不動
//  立體跑道（race_course.js）和小圖（race_minimap.js）都用這支，方向才會壹樣。同壹條賽道決定過就記著，中途改視窗大小不會跟著轉。
// ================================================================
const chosen = new Map(), wide = () => (typeof innerWidth === "number" ? innerWidth : 1366);
export function turnTrack(t, small = wide() < 560) {
  const id = [t.seed, t.L].join(); if (!chosen.has(id)) { if (chosen.size > 40) chosen.clear(); chosen.set(id, small); }
  const want = chosen.get(id) ? -Math.PI / 2 : 0, k = ((Math.round((want - t.lane(t.L, 2).方向角) / (Math.PI / 2)) % 4) + 4) % 4;
  if (!k) return t;
  const [c, s] = [[1, 0], [0, 1], [-1, 0], [0, -1]][k], go = q => ({ ...q, x: q.x * c - q.y * s, y: q.x * s + q.y * c, 方向角: q.方向角 + k * Math.PI / 2 });
  return { ...t, at: d => go(t.at(d)), lane: (d, i) => go(t.lane(d, i)) };
}
