// 三位常客 21 點：旅客一晚輸多少、補幾次、莊家有沒有歪（決定 0259）。node test/sim/casino/sim_trio_bj.cjs [天數] [每晚幾桌]
// 舊＝拿掉 casino.play；新＝照旅客檔。每桌只邀三位常客，館友每局押最小注、停牌
const { load } = require("../../load_shared.cjs"), L = require("../../../tools/content/world/world_lib.cjs");
const days = +process.argv[2] || 30, P = +process.argv[3] || 5, IDS = ["v-jie", "v-wei", "v-bin"];
const add = (s, n) => new Date(Date.parse(s + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10), fmt = n => Math.round(n).toLocaleString();
for (const isNew of [false, true]) {
  const G = load({ __realMoney: true }); G.NUM.casino.grants = []; G.NUM.casino.govSweep.on = false; G.NUM.casino.worldDoc.market.on = false; G.NUM.casino.worldDoc.trade.on = false; G.NUM.casino.npcCas.surePct = 100;
  const LIST = L.readNpcs().map(n => (!isNew && n.casino && n.casino.play ? { ...n, casino: { ...n.casino, play: undefined } } : n));
  G.setRng(G.mulberry32(3));
  const house = G.casHouseFix(G.casHouseNew(), "2026-12-28").house; G.whFix(house);
  const st = Object.fromEntries(IDS.map(id => [id, { hands: 0, bet: 0, net: 0, refill: 0, hit: 0 }]));
  let worstDay = 0, bad = 0; const b00 = house.bankroll;
  for (let d = 0; d < days; d++) {
    const day = add("2026-12-28", d), at = t => Date.parse(day + "T" + t + ":00+08:00"), b0 = house.bankroll;
    G.nwPayday(house, day, LIST);
    const tables = Array.from({ length: P }, (_, p) => {
      const uid = "u" + p, w = G.casWalletFix(G.casWalletNew(), day); w.chips = 1e9;
      const t = G.casTNew({ pid: "s" + d + "_" + p, now: at("19:00") }); G.casTSit(t, uid, uid); w.tablePid = t.pid;
      return { uid, w, t, ctx: { wallets: { [uid]: w }, house, day, secret: "sim" + d + p, npcList: LIST, counters: null, says: [] }, next: 0 };
    });
    for (let now = at("19:00"); now < at("23:55"); now += 60000) for (const x of tables) {
      if (now >= x.next) { x.next = now + 600000; for (const v of G.casTNpcWho(x.ctx, now, x.uid, x.t).filter(v => IDS.includes(v.id))) { const before = G.wuAmounts(house)["u-culture"]; G.casTNpcInvite(x.t, x.ctx, x.uid, v.id, now); if (before - G.wuAmounts(house)["u-culture"] > 1000) st[v.id].refill++; } }
      if (x.t.phase === "bet") G.casTBet(x.t, x.uid, String(G.NUM.casino.minBet), { san: 99, bonusPct: 0 }, x.ctx, now);
      if (x.t.phase === "play" && x.t.turn === x.uid) G.casTAct(x.t, x.uid, "stand", x.t.seq, x.ctx, now);
      if (x.t.phase === "result") {
        for (const s of Object.values(x.t.seats)) if (s.npc && s.out && st[s.npc.id]) { const o = st[s.npc.id]; o.hands++; o.bet += s.bet; o.net += (s.out.payout || 0) - s.bet; o.hit += s.cards.length > 2; }
        G.casTAdvance(x.t, x.ctx, x.t.deadline + 1);
      } else G.casTAdvance(x.t, x.ctx, now);
      x.ctx.says.length = 0;
    }
    for (const x of tables) G.casTNpcDrop(x.t, x.ctx);
    worstDay = Math.min(worstDay, house.bankroll - b0);
    if (Object.values(G.wuAmounts(house)).reduce((a, b) => a + b, 0) !== house.world) bad++;
  }
  console.log(`${isNew ? "新" : "舊"}｜${days} 天、每晚 ${P} 桌｜莊家淨 ${fmt(house.bankroll - b00)}、單日最差 ${fmt(worstDay)}、帳對不起來 ${bad} 天`);
  for (const id of IDS) { const o = st[id]; console.log(`  ${id}：${o.hands} 局、每局平均注 ${fmt(o.bet / Math.max(1, o.hands))}、拿回減下注 ${fmt(o.net)}（每晚每桌 ${fmt(o.net / days / P)}）、要過牌 ${Math.round(o.hit / Math.max(1, o.hands) * 100)}%、補 ${o.refill} 次`); }
}
