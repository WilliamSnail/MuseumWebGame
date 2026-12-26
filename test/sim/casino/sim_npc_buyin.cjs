// 旅客帶上桌的籌碼改之前、之後（決定 0261）：同一批種子，一個館友跟三位常客打德州 360 手（三小時），旅客不在就邀。
// node test/sim/casino/sim_npc_buyin.cjs [場數 200]。改之前＝npcBuyMatch 設成 [0, 0]（只帶打法的最少數）。
// 第二個參數＝只跑館友帶幾個大盲的那一種（拆開同時跑用）。
// TOP=400000 node …：只量大盲 1 萬的桌，「輸光補 5 萬」和「補到 TOP」並排（旅客不到 2 個大盲就補），兩邊都是新的帶法。
// 印：館友淨輸贏平均、同種子前後差、最多、文化部當場補、館友和旅客多久輸光一次、旅客帶的不到館友六成的次數；最後列各級桌實際帶得出多少。
const fs = require("fs"), path = require("path");
const { load } = require("../../load_shared.cjs");
const SESSIONS = +process.argv[2] || 200, HANDS = 360, IDS = ["v-jie", "v-wei", "v-bin"], DAY = "2026-12-28";
const DIR = path.join(__dirname, "..", "..", "..", "content", "npc"), LIST = fs.readdirSync(DIR).filter(f => f.endsWith(".json")).map(f => JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")));
const fmt = n => Math.round(n).toLocaleString();
const mean = a => a.reduce((x, y) => x + y, 0) / a.length, se2 = a => 2 * Math.sqrt(a.reduce((s, x) => s + (x - mean(a)) ** 2, 0) / (a.length - 1) / a.length);
function fresh(G, seed) {
  const house = G.casHouseFix(G.casHouseNew(), DAY).house; G.whFix(house); G.nwPayday(house, DAY, LIST);
  const w = G.casWalletFix(G.casWalletNew(), DAY); w.chips = 1e10;
  return { house, w, ctx: { wallets: { a: w }, house, day: DAY, hlog: [], secret: "s" + seed, npcList: LIST, counters: null, says: [], h0: 0 } };
}
const TOP = +process.env.TOP || 0; // 有設：比補錢額，不比帶法
for (const lv of TOP ? [1] : [0, 1]) for (const buy of process.argv[3] ? [+process.argv[3]] : [60, 100, 200]) {
  const before = [];
  for (const isNew of [false, true]) {
    const G = load({ __realMoney: true });
    if (!isNew && !TOP) G.NUM.casino.holdem.npcBuyMatch = [0, 0];
    if (isNew && TOP) Object.assign(G.NUM.casino.npcCas, { refillTop: TOP, refillLow: 2 * G.NUM.casino.holdem.levels[lv][1] });
    const units = [...new Set(LIST.filter(n => IDS.includes(n.id)).map(n => n.budget.refill).filter(Boolean))];
    const bb = G.NUM.casino.holdem.levels[lv][1], gains = [], tops = [];
    let played = 0, myBust = 0, npcBust = 0, brought = 0, short = 0;
    for (let s = 1; s <= SESSIONS; s++) {
      G.setRng(G.mulberry32(s * 97 + lv));
      const { house, w, ctx } = fresh(G, s);
      const vis = G.npcVisitsToday(DAY, ctx.secret, LIST, null);
      let now = G.npcDayStartMs(DAY) + (Math.max(...IDS.map(id => vis.find(v => v.id === id).start)) + 1) * 60000, hands = 0, top = 0;
      const t = G.casHNew({ pid: "p", lv, now }), unitSum = () => units.reduce((a, u) => a + (G.wuAmounts(house)[u] || 0), 0);
      assert(G.casHBuyin(t, "a", "甲", buy * bb, w, ctx).ok);
      for (let k = 0, idle = 0; k < HANDS * 40 && hands < HANDS && idle < 300; k++, idle++) {
        if (t.phase !== "play") {
          if (t.seats.a && t.seats.a.stack < 2 * bb) { myBust++; G.casHBuyin(t, "a", "甲", buy * bb - t.seats.a.stack, w, ctx); }
          if (!t.seats.a && !G.casHBuyin(t, "a", "甲", buy * bb, w, ctx).ok) break;
          for (const id of IDS) if (!t.seats["npc:" + id]) {
            const u = unitSum(), r = G.casHNpcInvite(t, ctx, "a", id, now); top += Math.max(0, u - unitSum());
            const x = t.seats["npc:" + id];
            if (r.accepted && x) { brought++; const me = t.seats.a; if (x.stack + x.put < 0.6 * (me.stack + (t.phase === "play" ? me.put : 0))) short++; }
          }
        }
        if (t.phase === "play" && t.toAct === "a") {
          const x = t.seats.a, maxTo = x.bet + Math.max(0, Math.min(x.stack, x.cap - x.put)), toCall = t.curBet - x.bet;
          const p = G.hdNpcPlan("basic", { hole: x.hole, board: t.board, toCall, pot: Object.values(t.seats).reduce((a, y) => a + y.put, 0), bet: x.bet, curBet: t.curBet, minTo: Math.min(t.curBet + t.lastRaise, maxTo), maxTo, bb });
          let r = G.casHAct(t, "a", p.a, p.to, ctx, now);
          if (!r.ok) r = G.casHAct(t, "a", toCall > 0 ? "call" : "check", 0, ctx, now);
          if (!r.ok) G.casHAct(t, "a", "fold", 0, ctx, now);
        }
        const npcs = IDS.filter(id => t.seats["npc:" + id]).map(id => t.seats["npc:" + id]), hand = t.hand;
        G.casHAdvance(t, ctx, (now += 3000)); if (t.hand !== hand) { hands++; idle = 0; }
        for (const x of npcs) if (!t.seats[x.uid] && x.stack < 2 * bb) npcBust++;
        ctx.says.length = 0; ctx.hlog.length = 0;
      }
      played += hands;
      gains.push(w.chips + (t.seats.a ? t.seats.a.stack + (t.seats.a.put || 0) : 0) - 1e10); tops.push(top);
    }
    if (!isNew) before.push(...gains);
    const sorted = [...gains].sort((a, b) => a - b), every = n => (n ? `每 ${fmt(played / n)} 手一次` : "沒有");
    console.log(`大盲 ${fmt(bb)}｜館友帶 ${buy}｜${TOP ? (isNew ? "補到 " + fmt(TOP) : "補 5 萬") : isNew ? "改後" : "改前"}｜${SESSIONS} 場、平均 ${fmt(played / SESSIONS)} 手｜每小時 ${fmt(mean(gains) / played * SESSIONS * 120)}｜三小時平均 ${fmt(mean(gains))} ±${fmt(se2(gains))}、最多 ${fmt(sorted.at(-1))}｜補錢平均 ${fmt(mean(tops))}、最多 ${fmt(Math.max(...tops))}｜館友輸光 ${every(myBust)}、旅客（三位合計）${every(npcBust)}｜旅客帶不到館友六成 ${fmt(100 * short / Math.max(1, brought))}%（${fmt(brought)} 次）`
      + (isNew ? `｜同種子 後−前 ${fmt(mean(gains.map((g, i) => g - before[i])))} ±${fmt(se2(gains.map((g, i) => g - before[i])))}` : ""));
  }
}
// 實際帶得出多少：早上發完收入、館友帶 200 個大盲時；以及輸光當場補完以後
if (TOP) process.exit(0);
const G = load({ __realMoney: true }), who = [...IDS, "v-weima"];
for (const [lv, [, bb]] of G.NUM.casino.holdem.levels.entries()) for (const id of who) {
  const n = LIST.find(x => x.id === id), want = 200 * bb, bring = house => Math.min(want, G.npcCasSpare(house, n), G.NUM.casino.holdem.buyMax);
  const a = fresh(G, 1).house; G.npcCasTop(a, n);
  const b = fresh(G, 1).house; G.npcCasTake(b, id, G.npcCasSpare(b, n)); G.npcCasTop(b, n);
  console.log(`帶得出｜大盲 ${fmt(bb)}｜${n.name}｜早上 ${fmt(bring(a))}｜輸光補完 ${fmt(bring(b))}（館友帶 200 個大盲＝${fmt(want)}）`);
}
function assert(x) { if (!x) throw new Error("sim setup"); }
