// 股票走勢「7日／30日」的假資料（act stockHist，形狀照 docs 交接檔：days 最多 60 天、bars 最近 7 天，不含今天）。
// 隨便生：每支從 10000 起走，固定的鋸齒，畫面看得出 K 棒和紅綠就好。?mock&hist=few 只給 3 天（看資料不滿的樣子），?mock&hist=none 完全沒有。
import { NUM } from "../../../../shared/core/config.js";
import { todayStr } from "../../../../shared/core/logic_base.js";

const dayBefore = (n) => { const t = new Date(todayStr() + "T00:00:00Z"); t.setUTCDate(t.getUTCDate() - n); return t.toISOString().slice(0, 10); };
const wave = (seed, i) => Math.sin(i * 0.9 + seed) * 0.03 + Math.sin(i * 0.31 + seed * 2) * 0.05;
export function stockHistMock(list, mk, mode) {
  const ids = [...new Set((list || []).filter(x => x.market === mk).map(x => x.id).concat(NUM.casino.mf.funds.filter(f => f.mk === mk).flatMap(f => f.ids)))], days = {}, bars = {}, w = mk === "tw" ? 60 : 120, slots = mk === "tw" ? 4 : 3;
  const total = mode === "none" ? 0 : mode === "few" ? 3 : 45;
  for (let n = 1, k = 0; k < total; n++) {
    const d = dayBefore(n), wd = new Date(d + "T00:00:00Z").getUTCDay();
    if (wd === 0 || wd === 6) continue;
    k++;
    days[d] = {}; if (k <= 7) bars[d] = { w };
    ids.forEach((id, j) => {
      const seed = j * 1.7, px = 10000 * (1 + wave(seed, 60 - k)), o = Math.round(px * (1 + wave(seed, 61 - k) * 0.8)), c = Math.round(px), hi = Math.round(Math.max(o, c) * 1.012), lo = Math.round(Math.min(o, c) * 0.988);
      days[d][id] = [o, hi, lo, c];
      if (k <= 7) bars[d][id] = Array.from({ length: slots }, (_, b) => { const a = o + (c - o) * b / slots, e = o + (c - o) * (b + 1) / slots; return [b + (b > 1 ? 1 : 0), Math.round(a), Math.round(Math.max(a, e) * 1.006), Math.round(Math.min(a, e) * 0.994), Math.round(e)]; });
    });
  }
  return { ok: true, mk, days, bars };
}
// 集團股「近幾天收盤」：錄下來的資料是第壹天，沒有歷史，走勢圖不會出現；補十天，照圖才看得到正式站的樣子（12-24）
export function fillGrpHist(o) {
  if (!o || typeof o !== "object") return o;
  if (typeof o.id === "string" && o.id.startsWith("g-") && Array.isArray(o.hist) && !o.hist.length && o.price) o.hist = Array.from({ length: 10 }, (_, i) => (i === 9 ? o.price : Math.round(o.price * (1 + wave(o.id.length, i)) * 100) / 100));
  Object.values(o).forEach(v => fillGrpHist(v));
  return o;
}
