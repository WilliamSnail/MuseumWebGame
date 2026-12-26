// 旅客走到牌桌旁問「可以坐嗎？」（決定 0241）：node test/casino/seat_ask.test.cjs（npm test 也會跑）。規則 shared/casino/seat_ask.js，21 點、德州共用。
// 只有人就在賭場的旅客會來、兩手之間、一桌一次一個、按好才坐、第一個按的算數、先不要就今天不再來、不扣好感度、同一位不會同時在兩桌問、額度坐不了的不來。
const assert = require("assert"), fs = require("fs"), path = require("path");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load(); try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 5).join("\n    ")); } finally { G.setRng(null); } };
const DAY = "2026-11-16", SEC = "祕密", DIR = path.join(__dirname, "..", "..", "content", "npc"), MIN = 60000;
const LIST = fs.readdirSync(DIR).filter(f => f.endsWith(".json")).map(f => JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")));
const C = G => G.NUM.casino.npcCas, A = G => C(G).ask;
const mk = (G, game, n = 1, now = 1000, pid = "p1", house = G.casHouseFix(G.casHouseNew(), DAY).house, lv = 0) => {
  G.setRng(G.mulberry32(7));
  const t = game === "hd" ? G.casHNew({ pid, lv, now }) : G.casTNew({ pid, now }), wallets = {}, ctx = { wallets, house, day: DAY, secret: SEC, npcList: LIST, counters: null, says: [], hlog: [], now };
  ["a", "b", "c"].slice(0, n).forEach(id => { wallets[id] = G.casWalletFix(G.casWalletNew(), DAY); wallets[id].chips = 200000000; if (game === "hd") assert.ok(G.casHBuyin(t, id, "館友" + id, 50 * G.NUM.casino.holdem.levels[lv][1], wallets[id], ctx).ok); else G.casTSit(t, id, "館友" + id); });
  return { t, ctx, house, wallets };
};
// 有預算、今天會去牌桌那壹站的旅客，和他到了以後 5 分鐘的那壹刻
const atBj = (G, day = DAY) => G.npcVisitsToday(day, SEC, LIST, null).filter(v => v.place === "bj" && LIST.find(n => n.id === v.id && n.budget && n.budget.perDay > 0)).map(v => ({ id: v.id, at: G.npcDayStartMs(day) + (v.start + 5) * MIN }));
const sure = G => { Object.assign(A(G), { p: { careful: 100, basic: 100, bold: 100, wild: 100 } }); };
const ask = (G, m, at, game) => (game === "hd" ? G.casHAdvance(m.t, m.ctx, at) : G.casTFinish(m.t, m.ctx, at));
// 有人來問的那壹刻（德州在等人、21 點剛結算）
const come = (G, game, n = 2) => { sure(G); for (const x of atBj(G)) { const m = mk(G, game, n, x.at - 10 * MIN); if (game === "hd") { m.t.phase = "wait"; for (const s of G.casHSeats(m.t).slice(1)) s.stack = 0; } ask(G, m, x.at, game); if (m.t.ask) return Object.assign(m, { at: x.at }); } throw new Error("沒有人來問"); };
const say = (G, m, game, uid, yes, at = m.at + 5000) => (game === "hd" ? G.casHAskAnswer : G.casTAskAnswer)(m.t, m.ctx, uid, m.t.ask ? m.t.ask.id : m.id, yes, at);
const seat = (m, id) => m.t.seats["n~" + id] || m.t.seats["npc:" + id];

for (const game of ["bj", "hd"]) {
  const g = game === "hd" ? "德州" : "21 點";
  T(g + "：按了好卻坐不下（被別桌請走）：卡收掉、要寫得進去；只是自己帶滿了就留給別人", G => {
    const m = come(G, game), id = m.id = m.t.ask.id;
    m.house.npcCas.at = Object.assign({}, m.house.npcCas.at, { [id]: { pid: "別桌", until: m.at + 60 * MIN } }); assert.ok(G.npcCasAway(m.house, m.at + 5000).has(id), "假裝他被別桌請走");
    const r = say(G, m, game, "a", true); assert.strictEqual(r.ok, false); assert.notStrictEqual(r.write, false); assert.ok(!m.t.ask);
    const r2 = say(G, m, game, "b", true); assert.strictEqual(r2.reason, "他已經走開了。");
    const n = come(G, game); n.id = n.t.ask.id; G.NUM.casino.npcCas.perHost = 0.5; n.t.seats["x"] = { uid: "x", npc: { host: "a" }, st: "idle", bet: 0, cards: [], stack: 0, put: 0 }; n.t.order.push("x");
    const r3 = say(G, n, game, "a", true); delete n.t.seats["x"]; n.t.order.pop(); assert.strictEqual(r3.ok, false); assert.ok(n.t.ask, "自己帶滿了：他還在"); assert.strictEqual(r3.write, false);
  });
  T(g + "：剛拒絕過桌上某位邀請的旅客，不會自己走過來", G => {
    const m = come(G, game), id = m.t.ask.id, at = m.at, again = mk(G, game, 2, at - 10 * MIN);
    G.casHouseFix(again.house, DAY); again.house.npcCas = Object.assign({}, again.house.npcCas, { day: again.house.npcCas && again.house.npcCas.day || DAY, cool: { ["b|" + id]: at + 30 * MIN } });
    if (game === "hd") { again.t.phase = "wait"; }
    ask(G, again, at, game); assert.ok(!again.t.ask || again.t.ask.id !== id);
  });
}
// 晚上去賭場的旅客（stay.night）：機制先上了、旅客檔還沒寫，用假的幾位確認「走過來問」的名單讀得到
const NIGHT = Array.from({ length: 6 }, (_, i) => ({ id: "x-n" + i, name: "晚客" + i, kind: "visitor", likes: [], route: { hall: 3, auction: 5 }, budget: { tier: "collector", perDay: 2000000, max: 1000000 }, stay: { night: true } }));
for (const game of ["bj", "hd"]) {
  T((game === "hd" ? "德州" : "21 點") + "：晚上去賭場的旅客到了賭場，也會走過來問", G => {
    sure(G); const tonight = G.npcNightSet(DAY, SEC, NIGHT); let asked = null;
    for (let h = 20; h <= 23.5 && !asked; h += 0.25) {
      const at = G.npcDayStartMs(DAY) + (h - 5) * 60 * MIN, here = G.npcCasHere(DAY, at, SEC, NIGHT, null); if (!here.size) continue;
      const m = mk(G, game, 1, at - 10 * MIN); m.ctx.npcList = NIGHT; if (game === "hd") m.t.phase = "wait";
      ask(G, m, at, game); if (m.t.ask) asked = m.t.ask.id;
    }
    assert.ok(asked && tonight.has(asked), "晚上 8 點到 11 點半有人來問，是今晚輪到的：" + asked);
  });
}

for (const game of ["bj", "hd"]) {
  const g = game === "hd" ? "德州" : "21 點";
  T(g + "：來問的人現在就在賭場，邀得動但在別的地方的不會來", G => {
    sure(G); let n = 0;
    for (let k = 0; k < 24 * 6; k++) { const now = G.npcDayStartMs(DAY) + k * 10 * MIN, m = mk(G, game, 1, now - 10 * MIN); ask(G, m, now, game); const here = G.npcCasHere(DAY, now, SEC, LIST, null); if (m.t.ask) { n++; assert.ok(here.has(m.t.ask.id), m.t.ask.name + "不在賭場"); assert.ok(m.t.ask.line.length <= 14); } }
    assert.ok(n > 0, "壹整天都沒有人來");
  });
  T(g + "：按好就坐下，算按的人邀的；第二個人再按不會多坐壹位", G => {
    const m = come(G, game), id = m.id = m.t.ask.id, n = m.t.order.length, r = say(G, m, game, "b", true);
    assert.deepStrictEqual([r.ok, r.sat], [true, true]); assert.strictEqual(seat(m, id).npc.host, "b"); assert.strictEqual(m.t.order.length, n + 1); assert.ok(!m.t.ask); assert.ok(G.npcCasAway(m.house, m.at).has(id));
    const r2 = say(G, m, game, "a", true); assert.strictEqual(r2.ok, false); assert.ok(r2.late); assert.strictEqual(m.t.order.length, n + 1);
    if (game === "hd") assert.ok(seat(m, id).stack + seat(m, id).put >= 2 * G.NUM.casino.holdem.levels[0][1]);
  });
  T(g + "：先不要：回壹句就走，不扣好感度，今天不再來問桌上的人；明天可以", G => {
    const m = come(G, game), id = m.id = m.t.ask.id, rel = JSON.stringify([m.wallets.a.npcRel, m.wallets.b.npcRel]), r = say(G, m, game, "a", false);
    assert.deepStrictEqual([r.ok, r.sat, m.t.ask.done], [true, false, true]); assert.ok(m.t.ask.line && m.t.ask.line.length <= 14); assert.strictEqual(JSON.stringify([m.wallets.a.npcRel, m.wallets.b.npcRel]), rel); assert.ok(!seat(m, id));
    assert.strictEqual(say(G, m, game, "b", true).ok, false, "已經回答過了，再按好也不算");
    const later = m.at + 40 * MIN; m.t.ask = null; m.t.asked = {}; m.t.askNext = 0;
    for (let k = 0; k < 30; k++) { m.t.ask = null; m.t.askNext = 0; ask(G, m, later + k * MIN, game); assert.ok(!(m.t.ask && m.t.ask.id === id), "又來問了"); }
    m.ctx.day = "2026-11-17"; assert.strictEqual(G.casAskIsOff(m.wallets.a, m.ctx.day), false);
  });
  T(g + "：沒人按，時間到自己走；要隔壹陣子才有下壹位", G => {
    const m = come(G, game), until = m.t.ask.until; m.t.deadline = m.at + 60 * MIN;
    const adv = at => (game === "hd" ? G.casHAdvance : G.casTAdvance)(m.t, m.ctx, at);
    adv(until + 1000); assert.ok(m.t.ask, "最後壹秒按的還算"); adv(until + 3000); assert.ok(!m.t.ask);
    const next = m.t.askNext; assert.ok(next >= until + A(G).gapMs[0] && next <= until + A(G).gapMs[1]); ask(G, m, next - 1000, game); assert.ok(!m.t.ask);
  });
  T(g + "：坐滿、客人滿了、關掉、沒有館友：都不會有人來", G => {
    const m = come(G, game), again = f => { m.t.ask = null; m.t.asked = {}; m.t.askNext = 0; m.house.npcCas.asking = {}; const undo = f(); ask(G, m, m.at, game); const got = !!m.t.ask; m.t.ask = null; undo && undo(); return got; };
    assert.strictEqual(again(() => {}), true); assert.strictEqual(again(() => { const k = C(G).tableMax; C(G).tableMax = 0; return () => { C(G).tableMax = k; }; }), false);
    const k = game === "hd" ? G.NUM.casino.holdem : G.NUM.casino, s0 = k.seats; assert.strictEqual(again(() => { k.seats = 2; return () => { k.seats = s0; }; }), false);
    assert.strictEqual(again(() => { G.casAskOff(m.t, m.wallets.b, DAY, true); return () => G.casAskOff(m.t, m.wallets.b, DAY, false); }), false, "桌上有壹個人說今天先不要"); assert.strictEqual(again(() => {}), true, "又打開了");
  });
}
T("同壹位不會同時在兩桌問", G => {
  const m = come(G, "bj"), id = m.t.ask.id, m2 = mk(G, "bj", 1, m.at - 10 * MIN, "p2", m.house); G.casTFinish(m2.t, m2.ctx, m.at); assert.ok(!(m2.t.ask && m2.t.ask.id === id));
});
T("德州：盲注太大、今天的額度坐不了的，不會來問了又坐不下", G => {
  sure(G); let n = 0;
  for (let lv = 0; lv < G.NUM.casino.holdem.levels.length; lv++) for (const x of atBj(G)) { const m = mk(G, "hd", 1, x.at - 10 * MIN, "p1", undefined, lv); G.casHAdvance(m.t, m.ctx, x.at); if (!m.t.ask) continue; n++; const r = G.casHAskAnswer(m.t, m.ctx, "a", m.t.ask.id, true, x.at + 1000); assert.ok(r.ok, r.reason); }
  assert.ok(n > 0);
});
T("他正在問的時候從邀請名單點他：直接坐下，不會剛問完又說不要", G => {
  const m = come(G, "bj"), id = m.t.ask.id, r = G.casTNpcInvite(m.t, m.ctx, "a", id, m.at + 1000); assert.ok(r.ok && r.accepted); assert.ok(!m.t.ask);
});
T("害羞的比大膽的少來；交情好的比較常來；小孩、劇情角色不會來", G => {
  const p = A(G).p, x = atBj(G)[0], me = LIST.find(n => n.id === x.id), rate = (style, lv) => { const list = [Object.assign({}, me, { casino: Object.assign({}, me.casino, { style }) })]; let k = 0;
    for (let i = 0; i < 400; i++) { const m = mk(G, "bj", 1, 0, "q" + i); m.ctx.npcList = list; if (lv) m.wallets.a.npcRel = { [x.id]: { xp: 9999, lv: 3 } }; if (G.casAskTry(m.t, m.ctx, x.at, { humans: ["a"], free: true, who: () => [{ id: x.id, name: "他" }] })) k++; } return k / 4; };
  // 名單只剩他壹個，行程會跟原本不壹樣，所以把「在不在」固定成在
  const one = [me]; const at = G.npcVisitsToday(DAY, SEC, one, null).find(v => v.place === "bj"); assert.ok(at, "只剩他壹個的名單裡，他今天沒去牌桌"); x.at = G.npcDayStartMs(DAY) + (at.start + 5) * MIN;
  const shy = rate("careful"), bold = rate("bold"), dear = rate("careful", 3); assert.ok(shy > 0 && shy < 15 && bold > shy * 2, `${shy} ${bold}`); assert.ok(dear > shy, `${dear} ${shy}`); assert.ok(p.careful < p.basic && p.basic < p.bold);
  for (const n of LIST.filter(n => n.kind === "trace" || (n.casino && n.casino.table === false))) for (const d of [DAY, "2026-11-17", "2026-11-18"]) assert.ok(!G.casTNpcWho({ house: G.casHouseFix(G.casHouseNew(), d).house, day: d, secret: SEC, npcList: LIST, counters: null }, G.npcDayStartMs(d) + 400 * MIN).some(y => y.id === n.id));
});
T("邀人小視窗：自己關的、同桌別人關的分得出來", G => {
  const m = mk(G, "bj", 2, 0, "info"), [a, b] = Object.keys(m.wallets); m.ctx.day = m.ctx.day || DAY;
  assert.deepEqual(G.casAskInfo(m.ctx, a), { askOff: false, askMate: false }); G.casAskOff(m.t, m.wallets[b], m.ctx.day, true);
  assert.deepEqual([G.casAskInfo(m.ctx, a), G.casAskInfo(m.ctx, b)], [{ askOff: false, askMate: true }, { askOff: true, askMate: false }]);
});
T("來問、被說先不要的話都不超過 10 個字（手機的小卡壹行只放得下這麼多）", G => {
  const own = LIST.map(n => (n.casino && n.casino.lines) || {}), all = [...own, G.CAS_NPC_LINES, ...Object.values(G.NPC_ASK_LINES)].flatMap(l => [...(l.ask || []), ...(l.askno || [])]);
  assert.ok(all.length > 40, String(all.length)); for (const s of all) assert.ok([...s].length <= 10, s);
});

console.log(`${pass} 過、${fail} 沒過`); if (fail) process.exitCode = 1;
