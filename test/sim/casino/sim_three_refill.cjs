// 專門贏三位常客被補的錢（決定 0258）：館友每手挑好牌就全下，輸光的旅客當場補、馬上邀回來。node test/sim/casino/sim_three_refill.cjs [手數] [種子]
const fs = require("fs"), path = require("path");
const { load } = require("../../load_shared.cjs");
const HANDS = +process.argv[2] || 3000, SEEDS = +process.argv[3] || 3;
const DIR = path.join(__dirname, "..", "..", "..", "content", "npc"), LIST = fs.readdirSync(DIR).filter(f => f.endsWith(".json")).map(f => JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")));
const DAY = "2026-12-28", SEC = "sim", ID = "v-bin";
const lcg = seed => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const rank = c => { const r = typeof c === "string" ? c[0] : c.r; return "23456789TJQKA".indexOf(r) >= 0 ? "23456789TJQKA".indexOf(r) + 2 : Number(c && c.r) || Number(c) % 13 + 2; };
for (const lv of [0, 1]) {
  for (const [label, pick] of [["每手都全下", () => true], ["好牌才全下", h => { const [a, b] = h.map(rank); return a === b || a + b >= 23; }]]) {
    let gain = 0, hands = 0, tops = 0, topSum = 0;
    for (let seed = 1; seed <= SEEDS; seed++) {
      const G = load({ __realMoney: true }); G.setRng(lcg(seed * 97)); G.NUM.casino.npcCas.surePct = 100;
      const house = G.casHouseFix(G.casHouseNew(), DAY).house; G.whFix(house); G.nwPayday(house, DAY, LIST);
      const w = G.casWalletFix(G.casWalletNew(), DAY); w.chips = 1e9;
      const ctx = { wallets: { a: w }, house, day: DAY, hlog: [], secret: SEC + seed, npcList: LIST, counters: null, says: [], h0: 0 };
      const at0 = G.npcDayStartMs(DAY) + (G.npcVisitsToday(DAY, ctx.secret, LIST, null).find(v => v.id === ID).start + 1) * 60000;
      const n = LIST.find(x => x.id === ID), bb = G.NUM.casino.holdem.levels[lv][1];
      G.npcCasTake(house, ID, Math.max(0, G.npcCasSpare(house, n))); // 早上那筆不算：只量當場補的
      const t = G.casHNew({ pid: "p", lv, now: at0 }); let now = at0;
      assert(G.casHBuyin(t, "a", "甲", 100 * bb, w, ctx).ok);
      let start = w.chips + t.seats.a.stack; const top0 = G.wuAmounts(house)["u-culture"];
      for (let k = 0; k < HANDS * 6 && hands < HANDS * seed * 2; k++) {
        if (!t.seats.a) { if (!G.casHBuyin(t, "a", "甲", 100 * bb, w, ctx).ok) break; }
        if (!t.seats["npc:" + ID]) { const before = G.wuAmounts(house)["u-culture"]; const r = G.casHNpcInvite(t, ctx, "a", ID, at0); if (r.accepted) { const d = before - G.wuAmounts(house)["u-culture"]; if (d > 1000) { tops++; topSum += d; } } }
        if (t.phase === "play" && t.toAct === "a") {
          const s = t.seats.a, go = pick(s.hole);
          let r = go ? G.casHAct(t, "a", "raise", s.bet + s.stack, ctx, now) : G.casHAct(t, "a", t.curBet > s.bet ? "fold" : "check", 0, ctx, now);
          if (!r.ok) r = G.casHAct(t, "a", "call", 0, ctx, now);
          if (!r.ok) G.casHAct(t, "a", "fold", 0, ctx, now);
        }
        const hand = t.hand; G.casHAdvance(t, ctx, (now += 3000)); if (t.hand !== hand) hands++;
      }
      gain += w.chips + (t.seats.a ? t.seats.a.stack + (t.seats.a.put || 0) : 0) - start;
    }
    console.log(`大盲 ${[1000, 10000][lv]}｜${label}：${hands} 手，館友淨贏 ${Math.round(gain)}，每手 ${Math.round(gain / Math.max(1, hands))}，以每小時 120 手算 ${Math.round(gain / Math.max(1, hands) * 120)}；當場補 ${tops} 次、共 ${Math.round(topSum)}`);
  }
}
function assert(x) { if (!x) throw new Error("sim setup"); }
