// 三位常客整晚被邀（決定 0256）：node test/sim/casino/sim_sure_night.cjs [天數 60]
// 三位館友各開壹桌，20:00 起各邀壹位常客，打到 23:55；走了每 10 分鐘再邀。比「次數有限、待 8～20 分鐘」和「不限、待到 23:50」的壹晚輸贏
const heavy = require("../../../tools/dev/heavy.cjs"); heavy.low(); heavy.waitTurn("模擬 sim_sure_night");
const fs = require("fs"), path = require("path"), repo = path.join(__dirname, "..", "..", "..");
const { load } = require("../../load_shared.cjs");
const days = +process.argv[2] || 60;
const LIST = fs.readdirSync(path.join(repo, "content", "npc")).filter(f => f.endsWith(".json")).map(f => JSON.parse(fs.readFileSync(path.join(repo, "content", "npc", f), "utf8")));
const add = (s, n) => new Date(Date.parse(s + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10), fmt = n => Math.round(n).toLocaleString();
function run(on) {
  const G = load(), C = G.NUM.casino.npcCas, three = C.sure.slice(), B = Math.min(C.betMax, 100000);
  if (!on) C.sure = [];
  G.setRng(G.mulberry32(7));
  const house = G.casHouseFix(G.casHouseNew(), "2026-12-26").house, W0 = house.bankroll + house.world;
  let member = 0, hands = 0, invites = 0, capDays = 0, seatMin = 0, worstOne = 0; const nets = [], bank = [];
  for (let d = 0; d < days; d++) {
    const day = add("2026-12-26", d), at = t => Date.parse(day + "T" + t + ":00+08:00"), b0 = house.bankroll;
    const tables = three.map((id, p) => {
      const uid = "u" + p, w = G.casWalletFix(G.casWalletNew(), day); w.chips = 1e9;
      const t = G.casTNew({ pid: "s" + d + "_" + p, now: at("20:00") }); G.casTSit(t, uid, uid); w.tablePid = t.pid;
      return { id, uid, w, t, ctx: { wallets: { [uid]: w }, house, day, secret: "sim" + d, npcList: LIST, counters: null, says: [] }, next: 0 };
    });
    for (let now = at("20:00"); now < at("23:55"); now += 60000) for (const x of tables) {
      const seated = Object.values(x.t.seats).some(s => s.npc);
      if (seated) seatMin++; else if (now >= x.next) { x.next = now + 600000; const r = G.casTNpcInvite(x.t, x.ctx, x.uid, x.id, now); if (r.ok && r.accepted) invites++; }
      if (x.t.phase === "bet") G.casTBet(x.t, x.uid, "1000", { san: 99, bonusPct: 0 }, x.ctx, now);
      if (x.t.phase === "play" && x.t.turn === x.uid) G.casTAct(x.t, x.uid, "stand", x.t.seq, x.ctx, now);
      if (x.t.phase === "result") { for (const s of Object.values(x.t.seats)) if (s.npc && s.out) hands++; G.casTAdvance(x.t, x.ctx, x.t.deadline + 1); } else G.casTAdvance(x.t, x.ctx, now);
    }
    for (const x of tables) { G.casTNpcDrop(x.t, x.ctx); member += x.w.chips - 1e9; }
    const c = house.npcCas; nets.push(c.net); bank.push(house.bankroll - b0);
    if (Math.abs(c.net) >= C.dayCap) capDays++;
    for (const id of three) worstOne = Math.max(worstOne, Math.abs((c.by[id] || {}).net || 0));
  }
  const avg = a => a.reduce((p, q) => p + q, 0) / a.length;
  console.log(`${on ? "改後" : "改前"}｜每晚邀到 ${(invites / days).toFixed(1)} 次、在桌 ${Math.round(seatMin / days)} 分鐘（三桌合計）、旅客打 ${Math.round(hands / days)} 手`);
  console.log(`  旅客每晚淨輸贏平均 ${fmt(avg(nets))}，最大 ${fmt(Math.max(...nets.map(Math.abs)))}（全館上限 ${fmt(C.dayCap)}，碰到 ${capDays} 天）；壹位最大 ${fmt(worstOne)}`);
  console.log(`  莊家每晚平均 ${fmt(avg(bank))}；守恆差 ${fmt(house.bankroll + house.world + member - W0)}`);
}
run(false); run(true);
