// trio：三位常客打法有沒有改到玩家贏多少（決定 0259）。node test/sim/casino/sim_three_refill.cjs trio [手數] [種子數]
// 專門贏三位常客被補的錢（決定 0258）：館友每手挑好牌就全下，輸光的旅客當場補、馬上邀回來。node test/sim/casino/sim_three_refill.cjs [手數] [種子]
const fs = require("fs"), path = require("path");
const { load } = require("../../load_shared.cjs");
const HANDS = +process.argv[2] || 3000, SEEDS = +process.argv[3] || 3;
const DIR = path.join(__dirname, "..", "..", "..", "content", "npc"), LIST = fs.readdirSync(DIR).filter(f => f.endsWith(".json")).map(f => JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")));
const DAY = "2026-12-28", SEC = "sim", ID = "v-bin";
const lcg = seed => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const rank = c => { const r = typeof c === "string" ? c[0] : c.r; return "23456789TJQKA".indexOf(r) >= 0 ? "23456789TJQKA".indexOf(r) + 2 : Number(c && c.r) || Number(c) % 13 + 2; };
if (process.argv[2] === "trio") trio(+process.argv[3] || 20000, +process.argv[4] || 3);
else for (const lv of [0, 1]) {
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
// 兩種玩家 × 舊打法／新打法 × 一對一、對三位。normal ＝ 真的那支 hdNpcPlan("basic")；reader ＝ 同一支，加上看懂三個人的習慣
function trio(N, S) {
  const IDS = ["v-jie", "v-wei", "v-bin"], WEIMA = "v-weima";
  const S0 = +process.env.SEED0 || 1; // 分批跑：SEED0 從第幾個種子開始
  const reader = (G, t, s, info) => {
    const last = [...t.log].reverse().find(x => x.a === "raise" || x.a === "allin"), who = last && last.uid, pre = info.board.length === 0;
    const lv = pre ? G.hdNpcPre(s.hole) : G.hdNpcMade(s.hole, info.board).lv, big = () => ({ a: "raise", to: Math.min(info.maxTo, info.bet + info.toCall + Math.max(info.bb * 4, info.pot)) });
    if (info.toCall > 0 && who === "npc:v-wei" && lv >= (pre ? 2 : 1) && info.maxTo > info.curBet) return big();
    if (info.toCall > 0 && who === "npc:v-bin" && lv < (pre ? 4 : 3)) return { a: "fold", to: 0 };
    const jie = t.seats["npc:v-jie"];
    if (jie && (jie.st === "in" || jie.st === "allin") && lv >= (pre ? 3 : 1) && info.maxTo > info.curBet) return big();
    return G.hdNpcPlan("basic", info);
  };
  const GROUPS = [["對傑哥", [IDS[0]]], ["對阿偉", [IDS[1]]], ["對彬彬", [IDS[2]]], ["對三位", IDS], ["對阿嬤", [WEIMA]], ["傑偉嬤", [IDS[0], IDS[1], WEIMA]], ["傑彬嬤", [IDS[0], IDS[2], WEIMA]], ["偉彬嬤", [IDS[1], IDS[2], WEIMA]]];
  for (const [label, ids] of GROUPS) for (const who of ["normal", "reader"]) {
    if (process.env.ONLY && !process.env.ONLY.split(",").includes(label)) continue;
    const out = [];
    for (const isNew of process.env.NEWONLY ? [true] : [false, true]) {
      let net = 0, hands = 0, stuck = 0;
      for (let seed = S0; seed < S0 + S; seed++) {
        const was = { net, hands };
        const G = load({ __realMoney: true }); G.setRng(lcg(seed * 97)); G.NUM.casino.npcCas.surePct = 100;
        if (process.env.PLAY) for (const [k, v] of Object.entries(JSON.parse(process.env.PLAY))) G.NUM.casino.npcCas.play[k] = v; // 調機率時用
        const list = isNew ? LIST : LIST.map(n => (n.casino && n.casino.play ? { ...n, casino: { ...n.casino, play: undefined } } : n));
        const house = G.casHouseFix(G.casHouseNew(), DAY).house; G.whFix(house); G.nwPayday(house, DAY, list);
        const w = G.casWalletFix(G.casWalletNew(), DAY); w.chips = 1e9;
        const ctx = { wallets: { a: w }, house, day: DAY, hlog: [], secret: SEC + seed, npcList: list, counters: null, says: [], h0: 0 };
        const vis = G.npcVisitsToday(DAY, ctx.secret, list, null), at0 = G.npcDayStartMs(DAY) + (Math.max(...ids.map(id => vis.find(v => v.id === id).start)) + 1) * 60000;
        const bb = G.NUM.casino.holdem.levels[0][1], t = G.casHNew({ pid: "p", lv: 0, now: at0 }); let now = at0, done = 0;
        for (let k = 0, idle = 0; k < N * 40 && done < N && idle < 300; k++, idle++) {
          // 旅客的錢輸光、邀不到人時牌局會停住：停 300 次就收
          if (!t.seats.a || (t.phase !== "play" && t.seats.a.stack < 50 * bb)) { if (t.seats.a) G.casHLeave(t, "a", ctx, now); if (!G.casHBuyin(t, "a", "甲", 100 * bb, w, ctx).ok) break; }
          if (t.phase !== "play") for (const id of ids) if (!t.seats["npc:" + id]) G.casHNpcInvite(t, ctx, "a", id, at0);
          if (t.phase === "play" && t.toAct === "a") {
            const s = t.seats.a, maxTo = s.bet + Math.max(0, Math.min(s.stack, s.cap - s.put)), toCall = t.curBet - s.bet;
            const info = { hole: s.hole, board: t.board, toCall, pot: Object.values(t.seats).reduce((a, x) => a + x.put, 0), bet: s.bet, curBet: t.curBet, minTo: Math.min(t.curBet + t.lastRaise, maxTo), maxTo, bb };
            const p = who === "reader" ? reader(G, t, s, info) : G.hdNpcPlan("basic", info);
            let r = G.casHAct(t, "a", p.a, p.to, ctx, now);
            if (!r.ok) r = G.casHAct(t, "a", toCall > 0 ? "call" : "check", 0, ctx, now);
            if (!r.ok) { G.casHAct(t, "a", "fold", 0, ctx, now); stuck++; }
          }
          const hand = t.hand; G.casHAdvance(t, ctx, (now += 3000)); if (t.hand !== hand) { done++; idle = 0; }
          ctx.says.length = 0; ctx.hlog.length = 0;
        }
        hands += done; net += w.chips + (t.seats.a ? t.seats.a.stack + (t.seats.a.put || 0) : 0) - 1e9;
        if (process.env.OUT) fs.appendFileSync(process.env.OUT, JSON.stringify({ label, who, isNew, seed, bb100: (net - was.net) / bb / Math.max(1, hands - was.hands) * 100, hands: hands - was.hands }) + "\n");
      }
      out.push({ per100: net / 1000 / Math.max(1, hands) * 100, hour: net / Math.max(1, hands) * 120, hands, stuck });
    }
    if (process.env.NEWONLY) { console.log(`${label}｜${who}｜新 ${out[0].per100.toFixed(0)}`); continue; }
    console.log(`${label}｜${who === "reader" ? "看懂的人" : "普通打法"}｜舊 ${out[0].per100.toFixed(1)} 大盲/百手（每小時 ${Math.round(out[0].hour)}）→ 新 ${out[1].per100.toFixed(1)}（每小時 ${Math.round(out[1].hour)}）｜手數 ${out[0].hands}/${out[1].hands}、卡住 ${out[0].stuck + out[1].stuck}`);
  }
}
