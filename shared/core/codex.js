// ================================================================
//  圖鑑室的牆（12-24，翊文選「甲加乙」）：壹種長相壹格，稀有度變成格子上的星星。
//    長相＝心情 × 顏色 × 帽子 × 姿勢，320 種；分成 16 小頁（心情 × 顏色），壹頁 20 格。
//    亮不亮、有哪幾顆星，都照 madeKeys：做過就算，換帽子換來的不算（決定 0231、0234）。沒有新的存檔欄位。
//  「收藏」（codexCount）還是數星星，壹顆都不會少：館友證、榜單、整排獎勵、策展人結局照舊用它。
// ================================================================
import { CORE_CATS, DECO_CATS, DEFAULT_PICK, ROLLED, baseOpts, fromKey, isBasePick, madeKeys } from "./logic_base.js";

export const LOOK_CATS = CORE_CATS.filter(c => c !== ROLLED);
export const LOOK_TOTAL = LOOK_CATS.reduce((n, c) => n * baseOpts(c).length, 1);
export const STARS = baseOpts(ROLLED); // 普通、稀有、超稀有、傳說級稀有：第 1 顆到第 4 顆
export const lookKey = pick => LOOK_CATS.map(c => pick[c]).join("|");
export const PAGE_CATS = ["心情", "顏色"];

// 16 小頁：[{ id, 心情, 顏色, looks: [壹種長相的 pick（稀有度先放普通）] }]
export function lookPages() {
  const out = [];
  baseOpts("心情").forEach(m => baseOpts("顏色").forEach(c => {
    const looks = [];
    baseOpts("帽子").forEach(hat => baseOpts("姿勢").forEach(pose => {
      looks.push(Object.assign({}, Object.fromEntries(DECO_CATS.map(d => [d, DEFAULT_PICK[d]])), { [ROLLED]: STARS[0], 心情: m, 顏色: c, 帽子: hat, 姿勢: pose }));
    }));
    out.push({ id: `${m}|${c}`, 心情: m, 顏色: c, looks });
  }));
  return out;
}
// 亮的長相：Map 長相 → { stars: 有哪幾級（Set）, best: 最高那級 }。ok(pick)：只算符合的（圖鑑的背景、手上拿的篩選）
export function madeLooks(P, ok) {
  const out = new Map();
  madeKeys(P).forEach(k => {
    const p = fromKey(k); if (!p || !isBasePick(p) || (ok && !ok(p))) return;
    const id = lookKey(p), r = p[ROLLED]; if (!out.has(id)) out.set(id, { stars: new Set(), best: r });
    const e = out.get(id); e.stars.add(r); if (STARS.indexOf(r) > STARS.indexOf(e.best)) e.best = r;
  });
  return out;
}
export const lookCount = P => madeLooks(P).size;
// 整排（心情、顏色、帽子、姿勢的某壹個）的長相都亮了，可是星星還沒收滿：還缺幾顆。照缺的少到多排。獎勵照舊要四顆星全收（progressEvents）
export function rowsLeft(P) {
  const made = madeLooks(P), rows = new Map();
  made.forEach((e, id) => id.split("|").forEach((v, i) => {
    const k = `${LOOK_CATS[i]}:${v}`, r = rows.get(k) || { cat: LOOK_CATS[i], opt: v, looks: 0, stars: 0 };
    r.looks++; r.stars += e.stars.size; rows.set(k, r);
  }));
  return [...rows.values()].map(r => { const all = LOOK_TOTAL / baseOpts(r.cat).length; return { cat: r.cat, opt: r.opt, full: r.looks === all, left: all * STARS.length - r.stars }; })
    .filter(r => r.full && r.left > 0).sort((a, b) => a.left - b.left);
}
