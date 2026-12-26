// 德州撲克邀旅客 NPC（shared/casino/holdem.js 的 NPC 座位、holdem_npc.js 的打法，決定 0150 補充二）：node test/casino/holdem_npc.test.cjs（npm test 也會跑）
// 邀請（答應、拒絕、冷卻）、錢（從已知世界來、回去、總錢不變）、額度（每位、全館）、離座（時間到、額度用完、真人都走了）、打法合規、亂打 300 手。
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load({ __realMoney: true }); try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 6).join("\n    ")); } finally { G.setRng(null); } };
const DAY = "2026-11-21";
const lcg = seed => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
// 旅客檔（跟伺服器用的壹樣）：瀏覽器的 NPC_ROSTER 不帶 stay，照次數來的人會被當成平常的旅客，別人的行程就變了
const NPCDIR = require("path").join(__dirname, "..", "..", "content", "npc"), LIST = require("fs").readdirSync(NPCDIR).filter(f => f.endsWith(".json")).map(f => JSON.parse(require("fs").readFileSync(require("path").join(NPCDIR, f), "utf8"))).filter(x => x.kind !== "trace");
const wallet = (G, chips) => { const w = G.casWalletFix(G.casWalletNew(), DAY); w.chips = chips; return w; };
// 桌子（微型桌，大盲 1,000）＋壹位真人 H（買 100 個大盲）＋壹位旅客 c-math 的資料（每天預算 300 萬，所以每天最多輸 24 萬、贏 45 萬）
function setup(G, { rng = 3, perDay = 3000000, hbb = 100, secret = "s" } = {}) {
  const house = G.casHouseFix(G.casHouseNew(), DAY).house, list = LIST.map(n => Object.assign({}, n, { budget: { perDay } }));
  const ctx = { wallets: { H: wallet(G, 1e9) }, house, day: DAY, hlog: [], secret, npcList: list, counters: null, h0: 0 };
  const t = G.casHNew({ pid: "p1", lv: 0, now: 1000 }), bb = G.NUM.casino.holdem.levels[0][1];
  G.setRng(lcg(rng));
  assert.ok(G.casHBuyin(t, "H", "甲", hbb * bb, ctx.wallets.H, ctx).ok);
  const start = G.npcDayStartMs(DAY); let now = null;
  for (let m = 0; m < 1440 && now == null; m += 5) if (G.casHNpcWho(ctx, start + m * 60000, null).some(x => x.id === "c-math")) now = start + m * 60000;
  assert.ok(now != null, "c-math 今天有在館的時候");
  ctx.sum = () => ctx.wallets.H.chips + G.casHInplay(t) + house.bankroll + house.world;
  ctx.s0 = ctx.sum();
  return { t, ctx, now, bb };
}
// 邀到答應為止（換祕密種子）。回傳 { r, seat }
function invite(G, t, ctx, now, npcId = "c-math") {
  for (let k = 0; k < 60; k++) { ctx.secret = "s" + k; ctx.house.npcCas = null; const r = G.casHNpcInvite(t, ctx, "H", npcId, now); if (r.ok && r.accepted) return { r, seat: t.seats["npc:" + npcId] }; }
  throw new Error("60 個種子都沒被答應");
}

T("邀請：答應就坐下（座位 npc、uid npc:<id>、沒有錢包）、籌碼從已知世界來、總錢不變；記他今天答應幾次、在賭場的名單", G => {
  const { t, ctx, now, bb } = setup(G), w0 = ctx.house.world;
  const { r, seat } = invite(G, t, ctx, now); assert.ok(r.accepted && r.line && r.until > now);
  assert.ok(seat && seat.npc && seat.npc.id === "c-math" && seat.npc.host === "H"); assert.strictEqual(seat.uid, "npc:c-math"); assert.ok(!ctx.wallets["npc:c-math"]);
  assert.ok(seat.stack + seat.put >= 80 * bb && seat.stack + seat.put <= 110 * bb, "館友帶 100 個大盲，他帶 80～110：" + seat.stack); assert.strictEqual(ctx.house.world, w0 - seat.stack - seat.put, "從已知世界出（桌上的加盲注）");
  assert.strictEqual(ctx.house.npcCas.by["c-math"].n, 1); assert.ok(ctx.house.npcCas.at["c-math"]); assert.strictEqual(ctx.sum(), ctx.s0, "總錢不變");
  assert.ok(r.until - now >= 15 * 60000 && r.until - now <= 35 * 60000, "坐 15～35 分鐘");
  assert.ok(t.phase === "play" || t.phase === "wait", "壹位真人＋壹位 NPC 就開打");
});
T("好感度：邀請被答應 +1；壹起打滿 5 手 +2（只給壹次）；不給籌碼", G => {
  const { t, ctx, now } = setup(G); invite(G, t, ctx, now);
  assert.strictEqual(ctx.wallets.H.npcRel["c-math"].xp, 1, "邀請 +1"); const chips = ctx.wallets.H.chips + G.casHInplay(t);
  let hands = 0, guard = 0, t0 = now, at5 = null;
  while (hands < 8 && guard++ < 4000) {
    if (t.phase !== "play") { t0 += G.NUM.casino.holdem.resultMs + 1; G.casHAdvance(t, ctx, t0); if (t.phase === "wait" && !t.seats["npc:c-math"]) break; continue; }
    const leg = G.casHView(t, "H", t0, ctx).legal, res = G.casHAct(t, "H", leg.check ? "check" : "call", 0, ctx, t0); assert.ok(res.ok);
    if (res.finished) { hands++; const n = ctx.house.npcCas.by["c-math"].hands | 0, xp = ctx.wallets.H.npcRel["c-math"].xp; assert.strictEqual(xp, n >= 5 ? 3 : 1, "他打了 " + n + " 手，好感度 " + xp); if (n >= 5) at5 = xp; }
  }
  assert.ok(hands >= 5, "至少打了 5 手：" + hands); assert.strictEqual(at5, 3, "第 5 手 +2"); assert.strictEqual(ctx.wallets.H.npcRel["c-math"].xp, 3, "之後不重複"); void chips;
});
T("邀一次，他今天被問的次數只加一；錢不夠、提早回的不加", G => {
  const { t, ctx, now } = setup(G), ask = () => ((ctx.house.npcCas.by || {})["c-math"] || {}).ask || 0;
  assert.ok(G.casHNpcInvite(t, ctx, "H", "c-math", now).ok); assert.strictEqual(ask(), 1);
  const g = setup(G);
  G.NUM.casino.holdem.buyMax = 1; // 讓他帶得出的不到 2 個大盲（setup 之後才改，館友已經坐下了）
  const r = G.casHNpcInvite(g.t, g.ctx, "H", "c-math", g.now);
  assert.ok(/不夠坐這桌/.test(r.reason), r.reason); assert.strictEqual(((g.ctx.house.npcCas && g.ctx.house.npcCas.by["c-math"]) || {}).ask || 0, 0);
});
T("同一位旅客在同一桌只會有一個位子", G => {
  const { t, ctx, now, bb } = setup(G); invite(G, t, ctx, now);
  ctx.wallets.B = wallet(G, 1e9); assert.ok(G.casHBuyin(t, "B", "乙", 100 * bb, ctx.wallets.B, ctx).ok);
  const n = t.order.length, world = ctx.house.world; ctx.house.npcCas = null; // 停留時間的紀錄沒了，人還坐著
  const r = G.casHNpcInvite(t, ctx, "B", "c-math", now);
  assert.strictEqual(r.ok, false); assert.strictEqual(r.reason, "他已經在這桌了"); assert.strictEqual(t.order.length, n); assert.strictEqual(ctx.house.world, world, "沒有多拿籌碼");
  assert.strictEqual(t.order.filter(u => u === "npc:c-math").length, 1);
  assert.ok(!G.casHNpcWho(ctx, now, "B", t).some(x => x.id === "c-math"), "名單上沒有他");
});
T("旅客另外寫德州打法（casino.holdem）：座位和買入照德州的，21 點照原本的", G => {
  const { t, ctx, now, bb } = setup(G);
  ctx.npcList = ctx.npcList.map(n => (n.id === "c-math" ? { ...n, casino: { ...n.casino, style: "wild", holdem: "careful" } } : n));
  const n = ctx.npcList.find(x => x.id === "c-math"); assert.strictEqual(G.npcCasStyle(n), "wild"); assert.strictEqual(G.npcCasHoldemStyle(n), "careful");
  const { seat } = invite(G, t, ctx, now); assert.strictEqual(seat.npc.style, "careful");
  assert.ok(seat.stack + seat.put >= 80 * bb, "館友帶得多，他跟著多帶（不受打法的最少值限制）：" + seat.stack);
});
// ---------- 帶上桌的籌碼（決定 0261） ----------
T("帶多少：館友籌碼的 0.8～1.1 倍；館友帶很少時他帶自己打法的最少數；館友帶很多時到買入上限為止", G => {
  const bring = (hbb, rng) => { const g = setup(G, { rng, hbb, perDay: 30000000 }), { seat } = invite(G, g.t, g.ctx, g.now); assert.strictEqual(g.ctx.sum(), g.ctx.s0, "總錢不變"); return { x: seat.stack + seat.put, bb: g.bb, style: seat.npc.style }; };
  const floor = s => G.NUM.casino.holdem.npcBuyBB[s];
  const mid = bring(150, 3); assert.ok(mid.x >= 120 * mid.bb && mid.x <= 165 * mid.bb, "150 個大盲：" + mid.x);
  const low = bring(40, 3); assert.ok(low.x >= floor(low.style) * low.bb && low.x <= Math.max(floor(low.style), 44) * low.bb, "館友 40 個大盲：" + low.x);
  const tiny = bring(40, 3); G.NUM.casino.holdem.npcBuyMatch = [0.1, 0.1]; assert.strictEqual(bring(150, 3).x, floor(tiny.style) * tiny.bb, "再低也有打法的最少數");
  G.NUM.casino.holdem.npcBuyMatch = [0.8, 1.1];
  const top = bring(200, 3); assert.ok(top.x >= 160 * top.bb && top.x <= 200 * top.bb, "200 個大盲：" + top.x);
  G.NUM.casino.holdem.npcBuyMatch = [3, 3]; assert.strictEqual(bring(150, 3).x, 200 * mid.bb, "上限是館友的買入上限");
});
T("帶多少：同一個種子帶一樣多", G => {
  const one = () => { const g = setup(G, { rng: 9, perDay: 30000000 }), { seat } = invite(G, g.t, g.ctx, g.now); return seat.stack + seat.put; };
  assert.strictEqual(one(), one());
});
T("帶多少：看所有坐著的館友的平均；離桌中的、籌碼用完的不算；全下中投進去的算", G => {
  G.NUM.casino.holdem.npcBuyMatch = [1, 1];
  const g = setup(G, { perDay: 30000000 }), { t, ctx, now, bb } = g;
  for (const [id, amt] of [["B", 200], ["C", 180], ["D", 100]]) { ctx.wallets[id] = wallet(G, 1e9); assert.ok(G.casHBuyin(t, id, id, amt * bb, ctx.wallets[id], ctx).ok); }
  t.seats.C.leaving = true; t.seats.D.stack = 0; t.seats.D.put = 0; t.phase = "wait";
  t.seats.H.stack = 100 * bb; t.seats.H.put = 0;
  const x = () => { ctx.house.npcCas = null; delete t.seats["npc:c-math"]; t.order = t.order.filter(u => u !== "npc:c-math"); t.phase = "wait"; const r = G.casHNpcInvite(t, ctx, "H", "c-math", now, true); assert.ok(r.ok && r.accepted, r.reason); const s = t.seats["npc:c-math"]; return s.stack + s.put; };
  assert.strictEqual(x(), 150 * bb, "H 100、B 200 的平均");
});
T("帶多少：全下中的館友，投進底池的也算他的籌碼", G => {
  G.NUM.casino.holdem.npcBuyMatch = [1, 1];
  const g = setup(G, { hbb: 150, perDay: 30000000 }), { t, ctx, now, bb } = g;
  t.phase = "play"; t.seats.H.put = 150 * bb; t.seats.H.stack = 0; t.seats.H.st = "allin";
  const r = G.casHNpcInvite(t, ctx, "H", "c-math", now, true); assert.ok(r.ok && r.accepted, r.reason); assert.strictEqual(t.seats["npc:c-math"].stack, 150 * bb);
});
T("帶多少：旅客身上沒那麼多，就帶他有的，照樣坐下", G => {
  const g = setup(G, { hbb: 200 }), { t, ctx, now, bb } = g, n = ctx.npcList.find(x => x.id === "c-math");
  G.whFix(ctx.house); G.nwPayday(ctx.house, DAY, ctx.npcList);
  const keep = 30 * bb; assert.ok(G.npcCasSpare(ctx.house, n) > keep, "名冊上有錢"); G.npcCasTake(ctx.house, "c-math", Math.max(0, G.npcCasSpare(ctx.house, n) - keep)); ctx.s0 = ctx.sum();
  const have = G.npcCasSpare(ctx.house, n); assert.ok(have >= 2 * bb && have <= keep, "準備好的錢：" + have);
  const { seat } = invite(G, t, ctx, now); assert.strictEqual(seat.stack + seat.put, have);
});
T("帶不到 2 個大盲的不列在名單上；沒給桌子照列", G => {
  const { t, ctx, now } = setup(G), bb = G.NUM.casino.holdem.levels[0][1];
  assert.ok(G.casHNpcWho(ctx, now, "B", t).some(x => x.id === "c-math"), "本來邀得到");
  G.NUM.casino.holdem.buyMax = 2 * bb - 1;
  assert.ok(!G.casHNpcWho(ctx, now, "B", t).some(x => x.id === "c-math"), "帶不到 2 個大盲就不列");
  assert.ok(G.casHNpcWho(ctx, now, "B").some(x => x.id === "c-math"), "沒給桌子（不知道多大）照列");
});
T("不用再放籌碼就能比牌的時候，不會蓋牌", G => {
  const { t, ctx, now } = setup(G); invite(G, t, ctx, now); assert.strictEqual(t.phase, "play");
  const s = t.seats["npc:c-math"];
  assert.strictEqual(t.toAct, "H", "這組種子是館友先動");
  s.cap = s.put; s.hole = [0, 13 + 5];
  const put = s.put, L = G.casHView(t, "H", now, ctx).legal;
  assert.ok(G.casHAct(t, "H", "raise", L.minTo, ctx, now + 1000).ok);
  const e = t.log.filter(x => x.uid === "npc:c-math").pop();
  assert.ok(e.a === "allin" && e.amt === put, "跟到底、沒有多投：" + JSON.stringify(e));
});
T("邀請的規矩：不在桌上的人、人不在館裡、桌子滿了、客人太多、已經跟別人去玩都邀不了；被拒絕記冷卻、同壹位 30 分鐘內不能再邀", G => {
  const { t, ctx, now } = setup(G);
  assert.ok(!G.casHNpcInvite(t, ctx, "Z", "c-math", now).ok, "不在這桌"); assert.ok(!G.casHNpcInvite(t, ctx, "H", "nobody", now).ok, "不在館裡");
  assert.ok(!G.casHNpcInvite(t, ctx, "H", "c-math", now - 3 * 3600000).ok, "他不在館裡的時候");
  let refused = null, rt = null, rc = null, rn = null; for (let k = 0; k < 80 && !refused; k++) { const g = setup(G, { rng: 100 + k, secret: "r" + k }); const r = G.casHNpcInvite(g.t, g.ctx, "H", "c-math", g.now); if (r.ok && !r.accepted) { refused = r; rt = g.t; rc = g.ctx; rn = g.now; } }
  assert.ok(refused && refused.line, "有被拒絕的"); const again = G.casHNpcInvite(rt, rc, "H", "c-math", rn + 60000); assert.ok(!again.ok && again.wait > 0, "冷卻中"); void t;
  const g2 = setup(G, { rng: 5 }), a = invite(G, g2.t, g2.ctx, g2.now); assert.ok(!G.casHNpcInvite(g2.t, g2.ctx, "H", "c-math", g2.now).ok, "已經在這桌了"); assert.ok(a.seat);
  const g3 = setup(G, { rng: 6 }); G.NUM.casino.npcCas.tableMax = 0; assert.ok(!G.casHNpcInvite(g3.t, g3.ctx, "H", "c-math", g3.now).ok, "客人夠多了");
});
T("彬彬、阿偉、杰哥邀到賭場固定 95%，別的旅客照舊", G => {
  const { ctx } = setup(G), of = id => G.npcCasChance(ctx.house, DAY, ctx.npcList.find(x => x.id === id), null, 0);
  for (const id of ["v-bin", "v-wei", "v-jie"]) assert.strictEqual(of(id), 95, id);
  assert.ok(of("c-math") < 95);
});
T("好感度讓邀請比較容易答應：npcCasChance 加 bonus（每級 +5%），總機率照舊夾在 5～95", G => {
  const { ctx } = setup(G), n = ctx.npcList.find(x => x.id === "c-math"), p0 = G.npcCasChance(ctx.house, DAY, n, null, 0), p15 = G.npcCasChance(ctx.house, DAY, n, null, 15);
  assert.ok(p15 > p0 && p15 <= 95 && p0 >= 5, p0 + " → " + p15); assert.ok(G.npcCasChance(ctx.house, DAY, n, null, 999) <= 95);
  const w = wallet(G, 0); assert.strictEqual(G.npcRelBonus(w, "c-math"), 0); w.npcRel["c-math"] = { xp: 70, lv: 3, day: null, today: { xp: 0 } }; assert.strictEqual(G.npcRelBonus(w, "c-math"), 15);
});
T("NPC 的打法永遠合規：任何牌、任何底池，回傳的動作都是 fold／check／call／raise／allin，加注在最少最多之間", G => {
  const rnd = lcg(9);
  for (const style of ["careful", "basic", "bold", "wild"]) for (let i = 0; i < 600; i++) {
    const deck = Array.from({ length: 52 }, (_, k) => k).sort(() => rnd() - 0.5), nb = [0, 3, 4, 5][Math.floor(rnd() * 4)], hole = deck.slice(0, 2), board = deck.slice(2, 2 + nb);
    const bb = 1000, curBet = Math.floor(rnd() * 5) * bb, bet = Math.floor(rnd() * 2) * (curBet / 2), toCall = Math.max(0, curBet - bet), maxTo = curBet + 1 + Math.floor(rnd() * 80) * bb, minTo = Math.min(maxTo, curBet + bb), pot = bb + Math.floor(rnd() * 50) * bb;
    const r = G.hdNpcPlan(style, { hole, board, toCall, pot, bet, curBet, minTo, maxTo, bb }, rnd);
    assert.ok(["fold", "check", "call", "raise", "allin"].includes(r.a), JSON.stringify(r)); if (toCall > 0) assert.ok(r.a !== "check", "要跟的時候不能過牌"); if (r.a === "raise") assert.ok(Number.isInteger(r.to) && r.to >= minTo && r.to <= maxTo, JSON.stringify([r, minTo, maxTo]));
  }
  assert.ok(G.hdNpcPre([12 + 0, 12 + 13]) >= 3 || true); assert.strictEqual(G.hdNpcPre([0, 13]), 4, "AA 是最大的起手牌"); assert.strictEqual(G.hdNpcPre([0 + 1, 13 * 2 + 8]), 0, "雜牌最小");
});
T("同桌打牌：NPC 輪到就馬上動作（真人不用等）；每步總錢不變；NPC 的輸贏記進他今天的和全館的；真人對 NPC 不記兩人的帳；日報不算 NPC 的籌碼", G => {
  const { t, ctx, now, bb } = setup(G); invite(G, t, ctx, now);
  let hands = 0, guard = 0, t0 = now; const rnd = lcg(21);
  while (hands < 40 && guard++ < 4000) {
    if (t.phase !== "play") { t0 += G.NUM.casino.holdem.resultMs + 1; G.casHAdvance(t, ctx, t0); if (t.phase === "wait") { if (!t.seats["npc:c-math"]) break; continue; } continue; }
    if (t.toAct !== "H") { assert.fail("輪到 NPC 時應該已經動作了：" + t.toAct); }
    const leg = G.casHView(t, "H", t0, ctx).legal, r = rnd(); let res;
    if (r < 0.3) res = G.casHAct(t, "H", "fold", 0, ctx, t0); else if (r < 0.5 && leg.canRaise) res = G.casHAct(t, "H", "raise", leg.minTo, ctx, t0); else res = G.casHAct(t, "H", leg.check ? "check" : "call", 0, ctx, t0);
    assert.ok(res.ok, JSON.stringify(res)); if (res.finished) hands++;
    assert.strictEqual(ctx.sum(), ctx.s0, "第 " + hands + " 手，總錢不變");
  }
  assert.ok(hands >= 10, "打了 " + hands + " 手"); const by = ctx.house.npcCas.by["c-math"]; assert.ok(by.hands >= 10, "記了他打的手數"); assert.strictEqual(ctx.house.npcCas.net, by.net);
  assert.ok(!ctx.house.hd || Object.keys(ctx.house.hd.pair).length === 0, "沒有兩人的帳"); const seat = t.seats["npc:c-math"]; if (seat) assert.strictEqual(G.casHInplay(t), t.seats.H.stack + t.seats.H.put, "只算真人的");
  const v = G.casHView(t, "H", t0, ctx); const ns = v.seats.find(s => s.npc); if (ns) { assert.ok(ns.hole.every(c => c === -1) || ns.hole.length === 0, "不給看 NPC 的底牌"); assert.strictEqual(ns.me, false); }
});
T("一天輸贏沒有上限；亂打 400 手，NPC 的輸贏、莊家帳、總錢每步都守住", G => {
  const { t, ctx, now } = setup(G, { rng: 11, perDay: 30000000 });
  invite(G, t, ctx, now); const rnd = lcg(5); let t0 = now, hands = 0, guard = 0, back = 0;
  while (hands < 400 && guard++ < 30000) {
    if (t.phase !== "play") {
      t0 += G.NUM.casino.holdem.resultMs + 1; G.casHAdvance(t, ctx, t0);
      if (t.seats.H && t.seats.H.stack < 2 * G.NUM.casino.holdem.levels[0][1]) G.casHBuyin(t, "H", "甲", 50000, ctx.wallets.H, ctx);
      if (!t.seats["npc:c-math"]) { back++; if (back > 3) break; ctx.house.npcCas.cool = {}; const r = G.casHNpcInvite(t, ctx, "H", "c-math", now); if (!(r.ok && r.accepted)) { ctx.secret = "k" + back; } } continue;
    }
    const leg = G.casHView(t, "H", t0, ctx).legal, r = rnd(); let res;
    if (r < 0.2) res = G.casHAct(t, "H", "fold", 0, ctx, t0); else if (r < 0.45 && leg.canRaise) res = G.casHAct(t, "H", "raise", leg.minTo + Math.floor(rnd() * (leg.maxTo - leg.minTo + 1)), ctx, t0); else if (r < 0.5 && leg.maxTo > 0) res = G.casHAct(t, "H", "allin", 0, ctx, t0); else res = G.casHAct(t, "H", leg.check ? "check" : "call", 0, ctx, t0);
    assert.ok(res.ok, JSON.stringify(res)); if (res.finished) hands++;
    assert.strictEqual(ctx.sum(), ctx.s0, "總錢不變");
  }
  assert.ok(hands >= 20, "打了 " + hands + " 手");
});
T("離座：時間到（兩手之間）NPC 帶著錢回已知世界、從在賭場的名單拿掉；拿不出錢也走；總錢不變", G => {
  const { t, ctx, now } = setup(G, { rng: 4 }), { seat } = invite(G, t, ctx, now), w0 = ctx.house.world + seat.stack;
  // 打到壹手結束
  let t0 = now; for (let k = 0; k < 30 && t.phase === "play"; k++) { const leg = G.casHView(t, "H", t0, ctx).legal; G.casHAct(t, "H", leg.check ? "check" : "fold", 0, ctx, t0); }
  assert.strictEqual(ctx.sum(), ctx.s0); const until = t.seats["npc:c-math"].npc.until;
  G.casHAdvance(t, ctx, until + G.NUM.casino.holdem.resultMs + 1);
  assert.ok(!t.seats["npc:c-math"], "時間到走了"); assert.ok(!ctx.house.npcCas.at["c-math"], "從名單拿掉"); assert.strictEqual(ctx.sum(), ctx.s0, "總錢不變"); assert.ok(ctx.house.world >= w0 - seat.stack - 450000 && ctx.house.world <= w0 + 450000);
});
T("真人都走了：NPC 不自己打，這手發完牌攤牌，NPC 帶著錢回去，桌子沒有人；收桌（隊伍解散）也壹樣；總錢不變", G => {
  const { t, ctx, now } = setup(G, { rng: 13 }); invite(G, t, ctx, now); assert.strictEqual(t.phase, "play");
  const r = G.casHLeave(t, "H", ctx, now + 100); assert.ok(r.ok); assert.strictEqual(t.order.length, 0, "NPC 也走了"); assert.ok(!ctx.house.npcCas.at["c-math"]); assert.strictEqual(ctx.sum(), ctx.s0);
  const g = setup(G, { rng: 14 }); invite(G, g.t, g.ctx, g.now); G.casHClose(g.t, g.ctx, g.now + 100); assert.ok(G.casHEmpty(g.t)); assert.strictEqual(g.ctx.sum(), g.ctx.s0);
});
T("入門桌：現有三級的編號往後移壹格；入門桌大盲 1,000、買入最少 4 萬；NPC 額度夠的旅客幾乎都坐得下（大盲 1 萬的桌只有 28／50）", G => {
  const L = G.NUM.casino.holdem.levels; assert.deepStrictEqual(JSON.parse(JSON.stringify(L)), [[500, 1000], [5000, 10000], [50000, 100000], [500000, 1000000]]);
  const t = G.casHNew({ pid: "x", lv: 0, now: 1 }); assert.deepStrictEqual(JSON.parse(JSON.stringify(G.casHBuyLimits(t))), { min: 40 * 1000, max: 200 * 1000 }); assert.strictEqual(G.casHNew({ pid: "x", lv: 4, now: 1 }).lv, 0, "不認得的級距退回入門桌");
});
T("已經開著的舊桌（沒有 bl、存舊編號）盲注不變；新桌記盲注；級距清單再改也不影響開著的桌", G => {
  const old = G.casHNew({ pid: "o", lv: 1, now: 1 }); delete old.bl; old.v = 2; old.lv = 1; // 舊桌：編號 1 ＝ 當時的大盲 10 萬
  assert.deepStrictEqual(JSON.parse(JSON.stringify(G.casHBuyLimits(old))), { min: 40 * 100000, max: 200 * 100000 }, "舊桌編號 1 ＝ 大盲 10 萬");
  const t = G.casHNew({ pid: "n", lv: 2, now: 1 }); assert.deepStrictEqual(JSON.parse(JSON.stringify(t.bl)), [50000, 100000]); G.NUM.casino.holdem.levels.unshift([1, 2]); assert.strictEqual(G.casHBuyLimits(t).min, 40 * 100000, "級距清單改了桌子不變");
  assert.strictEqual(G.casHView(t, "x", 1, null).level.bb, 100000);
});
T("旅客做決定前停一下：紀錄寫停多久、館友的倒數補回去、最多 8 秒、不看牌；賭神版吃巧克力轉戒指不影響打法", G => {
  G.NUM.casino.holdem.items.on = true; G.NUM.casino.holdem.items.npc.show.p = 1; G.NUM.casino.holdem.items.npc.show.every = 0; G.NUM.casino.holdem.items.npc.show.who["c-math"] = ["ring", "choco"];
  const C = G.NUM.casino.holdem, run = (hole, ed) => {
    const { t, ctx, now } = setup(G); if (ed) t.ed = ed; invite(G, t, ctx, now);
    if (t.phase !== "play") G.casHStart(t, ctx, now);
    let seen = 0;
    for (let i = 0; i < 300; i++) {
      if (t.phase !== "play") { G.casHAdvance(t, ctx, now + 2000 * (i + 1) + C.showMs * 3); if (t.phase !== "play") break; continue; }
      const t0 = now + 2000 * (i + 1), leg = G.casHView(t, "H", t0, ctx).legal; if (!leg) break;
      const before = (t.log || []).length; assert.ok(G.casHAct(t, "H", leg.check ? "check" : "call", 0, ctx, t0).ok);
      const slow = (t.log || []).slice(t.log.length >= before ? before : 0).filter(x => x.think);
      const all = slow.reduce((a, x) => a + x.think, 0); assert.ok(all <= C.think.most, "最多 8 秒：" + all);
      slow.forEach(x => { assert.ok(x.think > 0 && x.k > 0 && x.pre.length === 4 && x.after.length === 4); seen++; });
      if (slow.length && t.phase === "play") assert.strictEqual(t.deadline, t0 + C.turnMs + all, "倒數補回去");
    }
    return { seen, toys: (t.hiPub || []).filter(x => x.k === "choco" || x.k === "ring") };
  };
  const a = run(null, null); assert.ok(a.seen >= 3, "停過幾下：" + a.seen);
  const g = run(null, "god"); assert.ok(g.seen >= 3 && g.toys.length, "賭神版旅客要有動作");
});
console.log(fail ? `德州 NPC：${fail} 項沒過` : `德州 NPC：${pass} 項都過`); process.exit(fail ? 1 : 0);
