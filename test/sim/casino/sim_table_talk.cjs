// 牌桌旅客說話的量（決定 0255）：node test/sim/casino/sim_table_talk.cjs [bj|hd] [show]
// 量三種桌（三位常客、另外三位、一位），30 桌、每桌 20 局：每局幾句、沒人說話的局、20 局裡說過的又說、第幾局開始重複。
const { load } = require("../../load_shared.cjs");
const DAY = "2026-12-25", J = o => JSON.parse(JSON.stringify(o));
const lcg = s => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
const TABLES = [["三位常客", ["傑哥", "阿偉", "彬彬"]], ["其他三位", ["阿茶", "金水嬸", "公車司機"]], ["一位", ["阿茶"]]];
function base() {
  const G = load({ __realMoney: true });
  Object.assign(G.NUM.casino.npcCas, { dayCap: 1e12 });
  const list = J(G.NPC_ROSTER.filter(x => x.kind !== "trace" && G.npcCasTable(x))).map(x => Object.assign(x, { budget: { perDay: 9e11 } })), house = G.casHouseFix(G.casHouseNew(), DAY).house, w = G.casWalletFix(G.casWalletNew(), DAY);
  w.chips = 1e10; house.world = 1e12; house.bankroll = 1e12;
  return { G, list, house, w };
}
function stat(H) {
  const all = H.flat(), seen = new Set(); let rep = 0, first = 0;
  H.forEach((hand, i) => hand.forEach(x => { const k = x.nick + x.text; if (seen.has(k)) { rep++; if (!first) first = i + 1; } seen.add(k); }));
  return { per: all.length / H.length, quiet: H.filter(b => !b.length).length / H.length * 100, rep: all.length ? rep / all.length * 100 : 0, first: first || H.length + 1 };
}
function report(title, run, show) {
  console.log("== " + title);
  for (const [label, names] of TABLES) {
    const a = []; for (let s = 1; s <= 30; s++) a.push(stat(run(names, s, 20)));
    const m = k => a.reduce((x, y) => x + y[k], 0) / a.length;
    console.log(label, "：每局", m("per").toFixed(2), "句；沒人說話", m("quiet").toFixed(1) + "%；說過的又說", m("rep").toFixed(1) + "%；第", m("first").toFixed(1), "局開始重複");
    if (show) run(names, 11, 10).forEach((b, i) => console.log("  第" + (i + 1) + "局", b.map(x => x.nick + "「" + x.text + "」").join(" ") || "（沒人說話）"));
  }
}
function bj(names, seed, rounds) {
  const { G, list, house, w } = base(); G.setRng(G.mulberry32(seed)); w.tablePid = "p" + seed;
  const ctx = { wallets: { a: w }, house, day: DAY, secret: "s" + seed, npcList: list, counters: null, says: [], now: 0 }, t = G.casTNew({ pid: "p" + seed, now: 1000 });
  G.casTSit(t, "a", "你", ctx, 1000);
  names.map(n => list.find(x => x.name === n)).forEach(n => { const u = "n~" + n.id; t.seats[u] = { uid: u, nick: n.name, bet: 0, cards: [], st: "idle", san: 99, bonusPct: 0, allin: false, out: null, gone: false, idle: 0, timedOut: false, npc: { id: n.id, style: G.npcCasStyle(n), host: "a", until: 9e15, said: 0, first: true } }; t.order.push(u); });
  let now = 2000; const H = [], take = buf => { ctx.says.forEach(x => buf.push({ nick: x.name, text: x.text })); ctx.says = []; };
  for (let i = 0; i < rounds; i++) {
    const buf = []; ctx.says = [];
    const r = G.casTBet(t, "a", "1000", { san: 80 }, ctx, now); if (!r || !r.ok) throw new Error("下注 " + JSON.stringify(r));
    for (let g = 0; t.phase === "play" && g < 40; g++) {
      if (t.turn !== "a") { now += 1000; G.casTAdvance(t, ctx, now); if (t.turn !== "a" && t.phase === "play") now = t.deadline + 1; continue; }
      const me = G.casTView(t, "a", now).seats.find(x => x.uid === "a"), q = G.casTAct(t, "a", ((me && me.total) || 15) < 16 && t.seats.a.cards.length < 3 ? "hit" : "stand", t.seq, ctx, now);
      if (!q.ok) throw new Error("動作 " + JSON.stringify(q));
    }
    take(buf); H.push(buf); now = t.deadline + 1; G.casTAdvance(t, ctx, now); ctx.says = []; now += 500;
  }
  return H;
}
function hd(names, seed, hands) {
  const { G, list, house, w } = base(); G.setRng(lcg(seed));
  const ctx = { wallets: { H: w }, house, day: DAY, hlog: [], secret: "s" + seed, npcList: list, counters: null }, t = G.casHNew({ pid: "p" + seed, lv: 0, now: 1 });
  G.casHBuyin(t, "H", "你", 100000, w, ctx);
  names.map(n => list.find(x => x.name === n)).forEach(x => { const uid = "npc:" + x.id; t.seats[uid] = { uid, nick: x.name, stack: 60000, put: 0, bet: 0, cap: 0, st: "idle", acted: false, hole: [], s0: 0, timeouts: 0, npc: { id: x.id, style: G.npcCasStyle(x), host: "H", until: 9e15, said: 0, recent: [] } }; t.order.push(uid); });
  const rnd = lcg(seed * 7 + 3); let now = 1000, seen = 0, buf = [], done = 0; const H = [], take = () => t.talk && t.talk.forEach(x => { if (x.n > seen) { seen = x.n; buf.push({ nick: x.nick, text: x.text }); } });
  for (let k = 0; k < hands * 60 && done < hands; k++) {
    if (t.phase !== "play") { t.order.forEach(u => { const s = t.seats[u]; if (s.stack < 40000) s.stack = 60000; }); now += 12000; G.casHAdvance(t, ctx, now); take(); if (!t.order.some(u => t.seats[u].npc)) break; continue; }
    const leg = G.casHView(t, "H", now, ctx).legal, r = rnd(), a = r < 0.2 ? "fold" : r < 0.36 && leg.canRaise ? "raise" : r < 0.38 ? "allin" : leg.check ? "check" : "call", res = G.casHAct(t, "H", a, leg.minTo, ctx, now);
    if (!res.ok) throw new Error(res.reason); take(); if (res.finished) { done++; H.push(buf); buf = []; }
  }
  return H;
}
const which = process.argv[2], show = process.argv.includes("show");
if (which !== "hd") report("21 點", bj, show);
if (which !== "bj") report("德州", hd, show);
