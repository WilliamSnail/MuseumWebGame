// 全館持有上限（NUM.art.heldPct）夠不夠放珍藏、孤品（Issue 1722）：node test/sim/casino/sim_art_held.cjs
// 一般的畫走真的 casArtBuy／casArtSell；稀有的畫照拍賣得標的記法（底價加進 house.art.paid），得標的人一直留著（最壞情形）。
// 假設：莊家的錢＝NUM.casino.houseStart（不變動）；3 個人常買，每人 6 天買 1 幅尋常或少見、放 30 天賣回（穩定下來約占莊家 26%，跟 12-24 正式站的估計接近）。
"use strict";
const { load } = require("../../load_shared.cjs");

const DAYS = 180, PLAYERS = 3, EVERY = 6, HOLD = 30;
const add = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const START = "2027-01-04";

// stay：畫款留在莊家（莊家跟著變有錢，上限跟著變大）；false＝莊家的錢固定（別的地方把它花掉，最壞情形）
function run(heldPct, rare, stay, days) {
  const G = load(); G.NUM.art.heldPct = heldPct; G.NUM.art.walkSd = 0; G.NUM.art.hoaxPct = 0;
  const house = G.casHouseFix(G.casHouseNew(), START).house; house.bankroll = G.NUM.casino.houseStart; G.casArtHouse(house);
  const ps = Array.from({ length: PLAYERS }, () => { const w = G.casWalletFix(G.casWalletNew(), START); w.chips = 1e10; return { w, P: {}, mine: [] }; });
  let tries = 0, blocked = 0, first = null, peak = 0;
  for (let i = 0; i < days; i++) {
    const day = add(START, i), bank = house.bankroll;
    ps.forEach((p, k) => {
      p.mine = p.mine.filter(x => !(i >= x.at + HOLD && G.casArtSell(p.w, house, p.P, x.id, day).ok));
      if ((i + k * 2) % EVERY) return;
      const id = `${day}/p${k}`, r = G.casArtBuy(p.w, house, p.P, { id, date: day, tier: (i + k) % 2, title: "模擬" }, day);
      tries++;
      if (r.ok) p.mine.push({ id, at: i });
      else if (/放不下/.test(r.reason)) { blocked++; if (first === null) first = day; }
      else throw new Error("買畫失敗：" + r.reason);
    });
    // 稀有的畫：第 14、28…天珍藏；第 60、120…天孤品
    [[2, 14, rare >= 1], [3, 60, rare >= 2]].forEach(([tier, gap, on]) => { if (on && i && i % gap === 0) { const c = G.NUM.art.tiers[tier].base; house.art.paid += c; if (stay) house.bankroll += c; } });
    if (!stay) house.bankroll = bank;
    peak = Math.max(peak, house.art.paid / house.bankroll);
  }
  return { blockedPct: tries ? Math.round(blocked / tries * 100) : 0, first, peakPct: Math.round(peak * 100) };
}

console.log(`${DAYS} 天、${PLAYERS} 人。「擋下」＝一般的畫因為放不下買不到的比例`);
for (const stay of [true, false]) {
  console.log(`\n${stay ? "畫款留在莊家" : "莊家的錢固定（最壞情形）"}\n上限  稀有的畫        90 天擋下  180 天擋下  第一次擋下   持有最高（占莊家）`);
  for (const pct of [40, 60]) ["不出", "只出珍藏", "珍藏＋孤品"].forEach((name, rare) => {
    const q = run(pct, rare, stay, 90), r = run(pct, rare, stay, DAYS);
    console.log(`${pct}%   ${name.padEnd(8, "　")}  ${String(q.blockedPct).padStart(5)}%  ${String(r.blockedPct).padStart(8)}%   ${r.first || "沒有      "}   ${r.peakPct}%`);
  });
}
