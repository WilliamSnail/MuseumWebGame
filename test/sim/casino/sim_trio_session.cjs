// 一個館友連玩 3 小時（360 手）跟三位常客打德州，輸光的照真的規則再邀、當場補（決定 0258）：最多贏多少、平均多少、補了多少。
// node test/sim/casino/sim_trio_session.cjs [場數 200]。新舊打法（決定 0259）× 小桌大桌 × 三種打法的館友
const fs = require("fs"), path = require("path");
const { load } = require("../../load_shared.cjs");
const SESSIONS = +process.argv[2] || 200, HANDS = 360, IDS = ["v-jie", "v-wei", "v-bin"], DAY = "2026-12-28";
const DIR = path.join(__dirname, "..", "..", "..", "content", "npc"), LIST = fs.readdirSync(DIR).filter(f => f.endsWith(".json")).map(f => JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")));
const fmt = n => Math.round(n).toLocaleString();
const rank = c => (c % 13 === 0 ? 14 : c % 13 + 1); // 0＝A
function reader(G, t, s, info) { // 看懂三個人習慣的（同 sim_three_refill.cjs）
  const last = [...t.log].reverse().find(x => x.a === "raise" || x.a === "allin"), who = last && last.uid, pre = info.board.length === 0;
  const lv = pre ? G.hdNpcPre(s.hole) : G.hdNpcMade(s.hole, info.board).lv, big = () => ({ a: "raise", to: Math.min(info.maxTo, info.bet + info.toCall + Math.max(info.bb * 4, info.pot)) });
  if (info.toCall > 0 && who === "npc:v-wei" && lv >= (pre ? 2 : 1) && info.maxTo > info.curBet) return big();
  if (info.toCall > 0 && who === "npc:v-bin" && lv < (pre ? 4 : 3)) return { a: "fold", to: 0 };
  const jie = t.seats["npc:v-jie"];
  if (jie && (jie.st === "in" || jie.st === "allin") && lv >= (pre ? 3 : 1) && info.maxTo > info.curBet) return big();
  return G.hdNpcPlan("basic", info);
}
function shove(G, t, s, info) { // 好牌才全下，其他不跟
  const [a, b] = s.hole.map(rank);
  if (info.board.length === 0 && (a === b || a + b >= 23)) return { a: "raise", to: info.maxTo };
  if (info.board.length > 0 && G.hdNpcMade(s.hole, info.board).lv >= 2) return { a: "raise", to: info.maxTo };
  return info.toCall > 0 ? { a: "fold", to: 0 } : { a: "check", to: 0 };
}
const PLAYERS = [["普通打法", (G, t, s, info) => G.hdNpcPlan("basic", info)], ["看懂的人", reader], ["好牌就全下", shove]];
for (const lv of [0, 1]) for (const [who, pick] of PLAYERS) for (const isNew of [false, true]) {
  const G = load({ __realMoney: true });
  const list = isNew ? LIST : LIST.map(n => (n.casino && n.casino.play ? { ...n, casino: { ...n.casino, play: undefined } } : n));
  const units = [...new Set(list.filter(n => IDS.includes(n.id)).map(n => n.budget.refill).filter(Boolean))];
  const bb = G.NUM.casino.holdem.levels[lv][1], gains = [], tops = [];
  let played = 0;
  for (let s = 1; s <= SESSIONS; s++) {
    G.setRng(G.mulberry32(s * 97 + lv));
    const house = G.casHouseFix(G.casHouseNew(), DAY).house; G.whFix(house); G.nwPayday(house, DAY, list);
    const w = G.casWalletFix(G.casWalletNew(), DAY); w.chips = 1e10;
    const ctx = { wallets: { a: w }, house, day: DAY, hlog: [], secret: "s" + s, npcList: list, counters: null, says: [], h0: 0 };
    const vis = G.npcVisitsToday(DAY, ctx.secret, list, null);
    let now = G.npcDayStartMs(DAY) + (Math.max(...IDS.map(id => vis.find(v => v.id === id).start)) + 1) * 60000, hands = 0, top = 0;
    const t = G.casHNew({ pid: "p", lv, now }), unitSum = () => units.reduce((a, u) => a + (G.wuAmounts(house)[u] || 0), 0);
    for (let k = 0, idle = 0; k < HANDS * 40 && hands < HANDS && idle < 300; k++, idle++) {
      if (!t.seats.a || (t.phase !== "play" && t.seats.a.stack < 50 * bb)) { if (t.seats.a) G.casHLeave(t, "a", ctx, now); if (!G.casHBuyin(t, "a", "甲", 100 * bb, w, ctx).ok) break; }
      if (t.phase !== "play") for (const id of IDS) if (!t.seats["npc:" + id]) { const before = unitSum(); G.casHNpcInvite(t, ctx, "a", id, now); top += Math.max(0, before - unitSum()); }
      if (t.phase === "play" && t.toAct === "a") {
        const x = t.seats.a, maxTo = x.bet + Math.max(0, Math.min(x.stack, x.cap - x.put)), toCall = t.curBet - x.bet;
        const info = { hole: x.hole, board: t.board, toCall, pot: Object.values(t.seats).reduce((a, y) => a + y.put, 0), bet: x.bet, curBet: t.curBet, minTo: Math.min(t.curBet + t.lastRaise, maxTo), maxTo, bb };
        const p = pick(G, t, x, info);
        let r = G.casHAct(t, "a", p.a, p.to, ctx, now);
        if (!r.ok) r = G.casHAct(t, "a", toCall > 0 ? "call" : "check", 0, ctx, now);
        if (!r.ok) G.casHAct(t, "a", "fold", 0, ctx, now);
      }
      const hand = t.hand; G.casHAdvance(t, ctx, (now += 3000)); if (t.hand !== hand) { hands++; idle = 0; }
      ctx.says.length = 0; ctx.hlog.length = 0;
    }
    played += hands;
    gains.push(w.chips + (t.seats.a ? t.seats.a.stack + (t.seats.a.put || 0) : 0) - 1e10); tops.push(top);
  }
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length, sorted = [...gains].sort((a, b) => a - b);
  const sd = Math.sqrt(gains.reduce((a, x) => a + (x - mean(gains)) ** 2, 0) / (gains.length - 1));
  console.log(`大盲 ${fmt(bb)}｜${who}｜${isNew ? "新" : "舊"}｜${SESSIONS} 場、平均 ${Math.round(played / SESSIONS)} 手｜館友平均 ${fmt(mean(gains))} ±${fmt(2 * sd / Math.sqrt(gains.length))}、二十分之一的場贏超過 ${fmt(sorted[Math.floor(sorted.length * 0.95)])}、最多 ${fmt(sorted.at(-1))}｜補錢每場平均 ${fmt(mean(tops))}、最多 ${fmt(Math.max(...tops))}`);
}
