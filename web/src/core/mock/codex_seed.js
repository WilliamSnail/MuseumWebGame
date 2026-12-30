// 圖鑑的牆照相用（只在 npm run dev）：#codex:look:new 新玩家（做過 3 隻）、:some 玩壹陣子、:near 快滿（差幾格，有壹整排亮了）。最後加 :card 跳改版那張卡，:star 開著「缺傳說級」的篩選，:last 翻到最後壹頁
import { DEFAULT_PICK, pepeKey } from "../../../../shared/core/logic.js";
import { STARS, lookPages } from "../../../../shared/core/codex.js";
export function seedWall(P, kind) {
  const looks = lookPages().flatMap(p => p.looks); P.pepes = {}; P.made = {}; P.fullRows = {}; P.hall = P.hall.map(() => null);
  const put = (l, i) => { P.pepes[pepeKey(Object.assign({}, DEFAULT_PICK, l, { 稀有度: STARS[i] }))] = { n: 1 + (i === 0 ? 2 : 0) }; };
  looks.forEach((l, i) => {
    const z = (i * 7919 + 13) % 101, r = z < 58 ? 0 : z < 84 ? 1 : z < 95 ? 2 : 3;
    if (kind === "new" ? [21, 23, 100].includes(i) : kind === "near" ? i % 47 !== 5 || l.心情 === "傷心" : z % 3 === 0) { put(l, r); if (z % 4 === 0) put(l, 0); if (kind === "near" && z % 2) put(l, 1); }
    if (kind === "near" && i === 2) [0, 1, 2, 3].forEach(k => put(l, k)); // 照相要看得到壹格四顆收齊的
  });
  if (kind === "near") { const l = looks.find(x => x.心情 === "開心" && x.顏色 === "黃" && x.帽子 === "沒有" && x.姿勢 === "站著"); STARS.slice(1).forEach((q, n) => delete P.pepes[pepeKey(Object.assign({}, DEFAULT_PICK, l, { 稀有度: q }))]); put(l, 0); } // 主題頁照相：只有普通的，要看得到「要稀有」
}
