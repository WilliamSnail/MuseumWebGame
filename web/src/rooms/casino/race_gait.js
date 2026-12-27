// ================================================================
//  賽馬：佩佩在賽道哪壹格要怎麼跑（純函式）：上坡吃力、下坡順。只管樣子，跑多快、在第幾格照 race_time.js。race_3d.js 用。
//    makeGait(track) → 照賽道的 slopes 先算好壹張表
//      .at(d)     { climb 在爬 0～1, top 快到頂 0～1, worn 這段坡爬了多少 0～1, fall 在下坡 0～1, crest 剛上到頂鬆壹口氣 0～1, land 剛到底踩穩 0～1 }，前後都慢慢換，不會壹格就變
//    stepsOf(sp, g, tired, was, dt) → { rate 壹秒跨幾輪（左右腳各壹步算壹輪）, long 壹步是平路的幾倍長 }：sp 壹秒跑幾格，g 是上面 .at(d)
//                 上坡壹秒跨的步數明顯比平路少，越爬越慢，快到頂最慢；跑多遠是規則定的，步數少了，每壹步就跨大壹點，腳才不會滑。was、dt 是上壹格的 rate 和過了幾秒：進坡、出坡慢慢換，不會突然像卡住
//    tiredOf(p)   第 p 隻爬坡多喘 0～1：讀能力，只影響演出
//    OOPS         0 格的那壹拍演哪個：第壹拍絆倒，連著的拍灰、甩頭輪流
// ================================================================
import { NUM } from "../../../../shared/core/config.js";

const c01 = v => Math.max(0, Math.min(1, v)), sm = t => t * t * (3 - 2 * t), hop = u => Math.sin(Math.PI * c01(u)), FLAT = { climb: 0, top: 0, worn: 0, fall: 0, crest: 0, land: 0 };
export const OOPS = n => (n ? 2 - n % 2 : 0); // 0 絆倒、1 拍灰、2 甩頭
export const tiredOf = p => c01((5.5 - NUM.casino.race.pepe[p].climb) / 4);
const PER = 1.6 * 0.72, FLOOR = 1.5; // 平路跑壹格跨幾輪；幾乎沒前進的時候原地小步，壹秒最少幾輪
const pace = () => { const C = NUM.casino.race, n = C.base.reduce((a, b) => a + b, 0); return C.base.reduce((a, b, k) => a + b * k, 0) / n / C.beatMs * 1000; }; // 平路壹秒平均跑幾格
export function stepsOf(sp, g, tired = 0, was = null, dt = 0) {
  const flat = Math.max(FLOOR, PER * sp * (1 - 0.26 * g.fall)), full = PER * pace(); // 上坡：看平路的平均步數打幾折，這壹拍跑得快只多跨壹點點，剩下的靠步子大
  const up = full * (0.84 - 0.09 * tired - 0.1 * g.worn - 0.06 * g.top) * Math.min(1, 0.7 + 0.3 * sp / pace()), want = flat + (up - flat) * g.climb, rate = was == null ? want : was + (want - was) * (1 - Math.exp(-dt / 0.17));
  return { rate, long: 1 + (Math.max(0.8, Math.min(1.5, PER * sp / rate)) - 1) * g.climb };
}
export function makeGait(track) {
  const N = 4, list = Array.from({ length: Math.ceil((track.L + 8) * N) + 1 }, (_, k) => {
    const d = k / N, o = { ...FLAT }; for (const s of track.slopes || []) {
      const u = d - s.from, n = s.cells, on = sm(c01(u / 0.8 + 0.3)) * sm(c01((n - u) / 0.8 + 0.2)), after = u - n;
      if (s.dir > 0) { if (on > o.climb) { o.climb = on; o.worn = on * c01(u / n); o.top = on * sm(c01((u - n + 3) / 2)); } if (after > 0) o.crest = Math.max(o.crest, hop(after / 2)); }
      else { o.fall = Math.max(o.fall, on); if (after > 0) o.land = Math.max(o.land, hop(after / 1.4)); }
    } return o;
  });
  const spot = d => { const x = Math.max(0, Math.min(list.length - 1.001, d * N)), i = Math.floor(x); return [i, x - i]; };
  return {
    at(d) { const [i, k] = spot(d), a = list[i], b = list[i + 1], o = {}; for (const key in FLAT) o[key] = a[key] + (b[key] - a[key]) * k; return o; },
  };
}
