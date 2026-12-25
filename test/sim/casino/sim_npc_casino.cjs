// 旅客上牌桌的模擬（決定 0080、0240、0257）：node test/sim/casino/sim_npc_casino.cjs [天數 30] [每晚幾桌 5]
// 每天先發薪，幾位館友各開壹桌、整晚押最大注、邀得到誰就邀誰。看莊家會不會破產、錢對不對得起來、旅客還剩多少
const heavy = require("../../../tools/dev/heavy.cjs"); heavy.low(); heavy.waitTurn("模擬 sim_npc_casino");
const { load } = require("../../load_shared.cjs"), L = require("../../../tools/content/world/world_lib.cjs");
const days = +process.argv[2] || 30, P = +process.argv[3] || 5;
const G = load({ __realMoney: true }); G.NUM.casino.grants = []; G.NUM.casino.govSweep.on = false; G.NUM.casino.worldDoc.market.on = false; G.NUM.casino.worldDoc.trade.on = false;
const LIST = L.readNpcs(), add = (s, n) => new Date(Date.parse(s + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10), fmt = n => Math.round(n).toLocaleString();
G.setRng(G.mulberry32(3));
const house = G.casHouseFix(G.casHouseNew(), "2026-12-26").house; G.whFix(house);
const W0 = house.bankroll + house.world, sum = o => Object.values(o).reduce((a, b) => a + b, 0);
let member = 0, hands = 0, minBank = house.bankroll, worstDay = 0, bad = 0;
for (let d = 0; d < days; d++) {
  const day = add("2026-12-26", d), at = t => Date.parse(day + "T" + t + ":00+08:00"), b0 = house.bankroll;
  G.nwPayday(house, day, LIST);
  const tables = Array.from({ length: P }, (_, p) => {
    const uid = "u" + p, w = G.casWalletFix(G.casWalletNew(), day); w.chips = 1e9;
    const t = G.casTNew({ pid: "s" + d + "_" + p, now: at("19:00") }); G.casTSit(t, uid, uid); w.tablePid = t.pid;
    return { uid, w, t, ctx: { wallets: { [uid]: w }, house, day, secret: "sim" + d + p, npcList: LIST, counters: null, says: [] }, next: 0 };
  });
  for (let now = at("19:00"); now < at("23:55"); now += 60000) for (const x of tables) {
    if (now >= x.next) { x.next = now + 600000; const who = G.casTNpcWho(x.ctx, now, x.uid, x.t); if (who.length) G.casTNpcInvite(x.t, x.ctx, x.uid, who[Math.floor(G.RNG() * who.length)].id, now); }
    if (x.t.phase === "bet") G.casTBet(x.t, x.uid, "100000", { san: 99, bonusPct: 0 }, x.ctx, now);
    if (x.t.phase === "play" && x.t.turn === x.uid) G.casTAct(x.t, x.uid, "stand", x.t.seq, x.ctx, now);
    if (x.t.phase === "result") { for (const s of Object.values(x.t.seats)) if (s.npc && s.out) hands++; G.casTAdvance(x.t, x.ctx, x.t.deadline + 1); } else G.casTAdvance(x.t, x.ctx, now);
    minBank = Math.min(minBank, house.bankroll);
  }
  for (const x of tables) { G.casTNpcDrop(x.t, x.ctx); member += x.w.chips - 1e9; }
  worstDay = Math.min(worstDay, house.bankroll - b0);
  if (sum(G.wuAmounts(house)) !== house.world || G.wuAmounts(house)["u-wallets"] !== G.nwTotal(house)) bad++;
}
const floor = LIST.filter(n => n.budget && G.nwSeeded(house, n.id)).reduce((a, n) => a + G.npcCasSpare(house, n), 0);
console.log(`${days} 天、每晚 ${P} 桌｜旅客打 ${fmt(hands)} 手`);
console.log(`  莊家：起始後最低 ${fmt(minBank)}、單日最差 ${fmt(worstDay)}、最後 ${fmt(house.bankroll)}；守恆差 ${fmt(house.bankroll + house.world + member - W0)}；帳對不起來的天數 ${bad}`);
console.log(`  最後一天旅客還拿得出打牌的錢合計 ${fmt(floor)}`);
