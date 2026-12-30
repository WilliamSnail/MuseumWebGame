// 邀請在場的 NPC 壹起去賭場（11-14，決定 0080）：node test/casino/casino_npc.test.cjs（npm test 也會跑）
// 誰邀得動、答應或拒絕（種子祕密、冷卻）、NPC 坐進桌子（算座位、壹位館友最多 perHost 位 NPC、壹桌最多 tableMax 位）、館友先下注 NPC 才下注、
// NPC 馬上打完、注從已知世界出、賠付回已知世界（守恆）、壹位 NPC 壹天輸贏上限、全館上限、館友走了 NPC 也走、桌子收了退注、台詞和說話次數、presence 把他算到賭場。
const assert = require("assert"), fs = require("fs"), path = require("path");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load(); try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 5).join("\n    ")); } finally { G.setRng(null); } };
const DAY = "2026-11-16", SEC = "祕密";
const LIST = fs.readdirSync(path.join(__dirname, "..", "..", "content", "npc")).filter(f => f.endsWith(".json")).map(f => JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "content", "npc", f), "utf8")));
const base = (G) => G.npcDayStartMs(DAY);
// 找壹位現在在館裡（行程窗口裡）的有預算的 NPC 和那一刻
const findAt = (G, house) => {
  const v = G.npcVisitsToday(DAY, SEC, LIST, null).filter(x => LIST.find(n => n.id === x.id && n.budget && n.budget.perDay > 100000));
  for (const x of v) { const at = base(G) + (x.start + 5) * 60000, w = G.casTNpcWho({ house, day: DAY, secret: SEC, npcList: LIST, counters: null }, at); if (w.some(y => y.id === x.id)) return { id: x.id, at }; }
  throw new Error("找不到在館裡的 NPC");
};
const mk = (G, seed = 7, n = 1) => {
  G.setRng(G.mulberry32(seed));
  const house = G.casHouseFix(G.casHouseNew(), DAY).house, t = G.casTNew({ pid: "p1", now: 1000 }), wallets = {};
  ["a", "b", "c"].slice(0, n).forEach(id => { G.casTSit(t, id, "館友" + id); wallets[id] = G.casWalletFix(G.casWalletNew(), DAY); wallets[id].tablePid = "p1"; });
  const ctx = { wallets, house, day: DAY, secret: SEC, npcList: LIST, counters: null, says: [], now: 0 };
  return { t, ctx, house, wallets };
};
const total = (G, m) => { const sn = G.casBookSnap(Object.values(m.wallets), m.house, Object.values(m.t.seats).reduce((a, s) => a + (!s.npc && s.bet > 0 && s.out == null ? s.bet : 0), 0), DAY); return G.casBookTotal(sn) - G.casBookMinted(sn) + G.casBookBurned(sn); };
// 邀到答應為止（換 uid／換時間格重擲；測試用，不管冷卻）
const inviteOk = (G, m, uid, id, at) => {
  for (let k = 0; k < 40; k++) { G.npcCasFix(m.house, DAY); m.house.npcCas.cool = {}; if (m.house.npcCas.by[id]) m.house.npcCas.by[id].n = 0; const r = G.casTNpcInvite(m.t, m.ctx, uid, id, at); if (r.ok && r.accepted) return r; if (!r.ok) throw new Error(r.reason); }
  throw new Error("一直被拒絕");
};
const C = G => G.NUM.casino.npcCas;

T("設定：機率、額度、打法的注都在 NUM.casino.npcCas，一天輸贏沒有上限", G => { const c = C(G); assert.ok(c.on && c.perNpcDay > 0 && c.tableMax > 0 && c.betMax > 0); assert.ok(["careful", "basic", "bold", "wild"].every(k => c.bet[k] > 0)); });
T("sure 的常客：今天答應滿 perNpcDay 次還邀得到；別人滿了就不在名單上", G => {
  const m = mk(G), { id, at } = findAt(G, m.house), who = () => G.casTNpcWho(m.ctx, at, "a", m.t).some(x => x.id === id);
  G.npcCasFix(m.house, DAY); m.house.npcCas.by[id] = { n: C(G).perNpcDay, net: 0, hands: 0 };
  assert.strictEqual(who(), false); C(G).sure.push(id); assert.strictEqual(who(), true); C(G).sure.pop();
});
T("旅客做決定前停壹下：紀錄寫停多久、倒數和看結果的時間補回去、最多 8 秒", G => {
  const house0 = mk(G).house, { id, at } = findAt(G, house0), m = mk(G);
  inviteOk(G, m, "a", id, at);
  assert.ok(G.casTBet(m.t, "a", "100", { san: 99 }, m.ctx, at).ok);
  if (m.t.phase === "play") assert.ok(G.casTAct(m.t, "a", "stand", m.t.seq, m.ctx, at).ok);
  assert.strictEqual(m.t.phase, "result");
  const slow = m.t.slow || [], sum = slow.reduce((n, x) => n + x.think, 0);
  assert.ok(slow.length >= 1 && slow[0].uid === Object.values(m.t.seats).find(x => x.npc).uid, "旅客輪到、有回停頓");
  { assert.ok(sum > 0 && sum <= G.NUM.casino.think.most && slow.every(x => x.n >= 2 && x.total > 0 && x.k > 0)); assert.strictEqual(m.t.deadline, at + G.NUM.casino.resultMs + sum); }
  const view = G.casTView(m.t, "a", at); assert.strictEqual(view.slow.length, slow.length); assert.strictEqual(view.npcK, m.t.npcK | 0);
});
T("同一位旅客在同一桌只會有一個位子", G => {
  const house0 = mk(G).house, { id, at } = findAt(G, house0), m = mk(G, 7, 2);
  inviteOk(G, m, "a", id, at);
  const n = m.t.order.length; m.house.npcCas = null; // 停留時間的紀錄沒了，人還坐著
  const r = G.casTNpcInvite(m.t, m.ctx, "b", id, at);
  assert.strictEqual(r.ok, false); assert.strictEqual(r.reason, "他已經在這桌了"); assert.strictEqual(m.t.order.length, n);
  assert.strictEqual(m.t.order.filter(u => u === "n~" + id).length, 1);
  assert.ok(!G.casTNpcWho(m.ctx, at, "b", m.t).some(x => x.id === id), "名單上沒有他");
});
T("寫 casino.table: false 的旅客（小孩）不上牌桌：人在館裡也邀不到，硬邀也不行；拿掉那行就邀得到", G => {
  const kids = LIST.filter(n => n.casino && n.casino.table === false).map(n => n.id); assert.ok(kids.includes("v-kid"), "糯糯不上牌桌（翊文 12-25）");
  const open = LIST.map(n => (n.id === "v-kid" ? { ...n, casino: undefined } : n)); let seen = 0;
  for (let d = 16; d <= 30; d++) for (const v of G.npcVisitsToday("2026-11-" + d, SEC, LIST, null).filter(x => x.id === "v-kid")) {
    const day = "2026-11-" + d, at = G.npcDayStartMs(day) + (v.start + 5) * 60000, m = mk(G); m.ctx.day = day; m.ctx.house = G.casHouseFix(G.casHouseNew(), day).house;
    assert.ok(!G.casTNpcWho(m.ctx, at).some(x => x.id === "v-kid")); assert.strictEqual(G.casTNpcInvite(m.t, m.ctx, "a", "v-kid", at).ok, false);
    if (G.casTNpcWho({ ...m.ctx, npcList: open }, at).some(x => x.id === "v-kid")) seen++;
  }
  assert.ok(seen > 0, "沒有那一行的話是邀得到的，才算真的擋住");
});
T("sure 的常客：帶他的館友在就待到換日；桌子有人玩就續記在這桌；被別桌記走就不動他的紀錄；別人照舊 8～20 分鐘（0256）", G => {
  const m = mk(G), { id } = findAt(G, m.house), n = LIST.find(x => x.id === id), at = Date.parse(DAY + "T20:00:00+08:00"), late = G.npcDayStartMs(DAY) + 86400000, M = 60000;
  assert.ok(G.npcCasAccept(m.house, DAY, n, "p1", "a", at, SEC) <= at + C(G).stay[1] * M, "一般旅客照舊");
  C(G).sure.push(id);
  assert.strictEqual(G.npcCasAccept(m.house, DAY, n, "p1", "a", at, SEC), late);
  assert.strictEqual(m.house.npcCas.at[id].until, at + C(G).leaseMs, "沒人碰的桌子不會佔他整晚");
  assert.ok(G.npcCasKeep(m.house, DAY, id, "p1", "a", at + 25 * M)); assert.strictEqual(m.house.npcCas.at[id].until, at + 25 * M + C(G).leaseMs);
  assert.ok(G.npcCasKeep(m.house, DAY, id, "p1", "a", late - M)); assert.strictEqual(m.house.npcCas.at[id].until, late, "不超過換日");
  assert.ok(!G.npcCasKeep(m.house, DAY, id, "p2", "b", late - M)); G.npcCasFree(m.house, id, "p2"); assert.strictEqual(m.house.npcCas.at[id].pid, "p1");
  G.npcCasFree(m.house, id, "p1"); assert.ok(!m.house.npcCas.at[id]);
});
T("在地下的旅客牌桌邀不到；待很晚的在地下就不續記", G => {
  const m = mk(G), { id, at } = findAt(G, m.house);
  m.house.npcCoop = { day: DAY, by: {}, cool: {}, at: { [id]: { pid: "c1", host: "z", since: at, until: at + 60000 } } };
  assert.ok(!G.casTNpcWho(m.ctx, at, "a", m.t).some(x => x.id === id));
  assert.strictEqual(G.casTNpcInvite(m.t, m.ctx, "a", id, at).ok, false);
  assert.strictEqual(G.npcCasKeep(m.house, DAY, id, "p1", "a", at), false);
});
T("邀不到的旅客灰色列出來、寫原因（0256）：邀滿、在別桌、剛婉拒；邀得到的和不在館裡的不列", G => {
  const m = mk(G), { id, at } = findAt(G, m.house), why = uid => (G.casTNpcOff(m.ctx, at, uid, m.t).find(x => x.id === id) || {}).why;
  assert.strictEqual(why("a"), undefined);
  G.npcCasFix(m.house, DAY); m.house.npcCas.by[id] = { n: C(G).perNpcDay, net: 0, hands: 0 }; assert.strictEqual(why("a"), "今天被邀滿了，明天再來");
  m.house.npcCas.by[id] = { n: 0, net: 0, hands: 0 }; m.house.npcCas.at[id] = { pid: "x", host: "z", since: at, until: at + 60000 }; assert.strictEqual(why("a"), undefined, "在別桌的可以約（決定 0278）");
  m.house.npcCas.moved = { [id]: at }; assert.strictEqual(why("a"), "剛換過桌，5 分鐘後再邀"); delete m.house.npcCas.moved;
  delete m.house.npcCas.at[id]; G.npcCasCool(m.house, DAY, "a", id, at); assert.strictEqual(why("a"), "剛婉拒你，30 分鐘後再邀"); assert.strictEqual(why("b"), undefined);
  const off = G.casTNpcOff(m.ctx, at, "a", m.t), who = new Set(G.casTNpcWho(m.ctx, at, "a", m.t).map(x => x.id));
  assert.ok(off.every(x => x.why && !who.has(x.id)));
  assert.strictEqual(G.casTNpcOff(m.ctx, base(G) - 3600000, "a", m.t).filter(x => x.id !== id).length, 0, "不在館裡的不列");
});
T("好感度：邀請被答應 +1（旅客 id 在名單裡）、壹天壹次", G => {
  const m = mk(G), f = findAt(G, m.house); inviteOk(G, m, "a", f.id, f.at);
  const e = m.wallets.a.npcRel[f.id]; assert.ok(e && e.xp === 1, JSON.stringify(e));
});
T("誰邀得動：在行程窗口裡的、不是劇情角色；不在館裡的不行；邀得動的名單只有 id、名字、寬裕等級（不給存款數字）", G => {
  const m = mk(G), f = findAt(G, m.house), w = G.casTNpcWho(m.ctx, f.at);
  assert.ok(w.length >= 1 && w.every(x => Object.keys(x).sort().join() === "id,name,w" && [null, "rich", "well", "ok", "thin"].includes(x.w) && !x.id.startsWith("t-")));
  assert.ok(!G.casTNpcWho(m.ctx, base(G) - 3600000).length, "營業前沒有人");
  const r = G.casTNpcInvite(m.t, m.ctx, "a", "t-guard", f.at); assert.ok(!r.ok);
  const r2 = G.casTNpcInvite(m.t, m.ctx, "a", "不存在", f.at); assert.ok(!r2.ok);
});
T("邀請：答應就坐進桌子（算座位、uid 是 n~id）、說 accept 的話、記在『在賭場』；沒下注前不下注", G => {
  const m = mk(G), f = findAt(G, m.house), r = inviteOk(G, m, "a", f.id, f.at);
  const s = m.t.seats["n~" + f.id]; assert.ok(s && s.npc && s.npc.host === "a" && s.bet === 0 && m.t.order.includes("n~" + f.id));
  assert.ok(r.line && m.ctx.says.some(x => x.npc && x.by === "n~" + f.id && x.text), JSON.stringify(m.ctx.says));
  assert.ok(G.npcCasAway(m.house, f.at).has(f.id)); assert.ok(m.house.npcCas.by[f.id].n === 1);
});
T("被拒絕：回他的拒絕台詞、30 分鐘內同壹位館友不能再邀、座位不佔、不扣錢", G => {
  const m = mk(G); const f = findAt(G, m.house); let rej = null, k = 0;
  for (; k < 200 && !rej; k++) { G.npcCasFix(m.house, DAY); m.house.npcCas.cool = {}; if (m.house.npcCas.by[f.id]) m.house.npcCas.by[f.id].n = 0; const r = G.casTNpcInvite(m.t, m.ctx, "a", f.id, f.at); if (r.ok && !r.accepted) rej = { r, t0: f.at }; else if (r.ok && r.accepted) { delete m.t.seats["n~" + f.id]; m.t.order = m.t.order.filter(x => x !== "n~" + f.id); G.npcCasFree(m.house, f.id); } }
  assert.ok(rej, "擲了很多次都沒被拒絕"); assert.ok(rej.r.line && !m.t.seats["n~" + f.id]);
  const again = G.casTNpcInvite(m.t, m.ctx, "a", f.id, rej.t0 + 60000); assert.ok(!again.ok && again.reason.includes("剛拒絕"), JSON.stringify(again));
  assert.ok(G.npcCasCoolLeft(m.house, DAY, "a", f.id, rej.t0 + 60000) > 0 && G.npcCasCoolLeft(m.house, DAY, "a", f.id, rej.t0 + C(G).coolMs + 1) === 0);
  const t1 = rej.t0 + 60000, all = G.casTNpcWho(m.ctx, t1); // 11-14：名單不再列「剛拒絕過我」的人（按了只會得到「N 分鐘後再邀」）
  if (all.some(x => x.id === f.id)) { assert.ok(!G.casTNpcWho(m.ctx, t1, "a").some(x => x.id === f.id), "被拒絕的不在我的名單"); assert.ok(G.casTNpcWho(m.ctx, t1, "b").some(x => x.id === f.id), "別的館友還看得到他"); }
});
T("壹桌最多 tableMax 位客人、坐滿了不能再邀、同壹位 NPC 不能同時跟兩桌", G => {
  const m = mk(G, 7, 3); const f = findAt(G, m.house); inviteOk(G, m, "a", f.id, f.at);
  const w = G.casTNpcWho(m.ctx, f.at).filter(x => x.id !== f.id); assert.ok(!w.some(x => x.id === f.id), "他已經在賭場，不在邀得動的名單");
  assert.ok(!G.casTNpcInvite(m.t, m.ctx, "b", f.id, f.at).ok, "同壹位不能同時跟兩桌");
  // 3 位館友坐著，a 帶 1 位就 4 人坐滿
  { const r = G.casTNpcInvite(m.t, m.ctx, "a", LIST.find(n => n.id !== f.id && n.kind !== "trace" && !/^t-/.test(n.id)).id, f.at); assert.ok(/坐滿/.test(r.reason || ""), "4 個座位坐滿了：" + JSON.stringify(r)); }
  const m2 = mk(G, 7, 3); G.casTSit(m2.t, "d", "館友d"); // 4 人坐滿
  assert.ok(/坐滿/.test(G.casTNpcInvite(m2.t, m2.ctx, "a", f.id, f.at).reason || ""));
});
// 11-17 翊文：「讓邀請去賭場的旅客不只能帶一個人」「最多 3 位」
const findMany = (G, house, k) => {
  for (let mm = 60; mm < 24 * 60; mm += 5) { const at = base(G) + mm * 60000, w = G.casTNpcWho({ house, day: DAY, secret: SEC, npcList: LIST, counters: null }, at).filter(x => LIST.find(n => n.id === x.id && n.budget && n.budget.perDay > 100000)); if (w.length >= k) return { ids: w.slice(0, k).map(x => x.id), at }; }
  throw new Error("找不到同時在館裡的 " + k + " 位 NPC");
};
T("壹位館友最多帶 perHost 位客人（3 位，跟自己剛好坐滿 4 個座位）；第 perHost＋1 位邀不了", G => {
  assert.strictEqual(C(G).perHost, 3); assert.ok(C(G).tableMax >= C(G).perHost && C(G).perHost < G.NUM.casino.seats);
  const m = mk(G, 7, 1), F = findMany(G, m.house, C(G).perHost + 1);
  F.ids.slice(0, C(G).perHost).forEach(id => inviteOk(G, m, "a", id, F.at));
  assert.strictEqual(Object.values(m.t.seats).filter(x => x.npc && x.npc.host === "a").length, C(G).perHost);
  const r = G.casTNpcInvite(m.t, m.ctx, "a", F.ids[C(G).perHost], F.at); assert.ok(!r.ok && /已經帶了 3 位/.test(r.reason), JSON.stringify(r));
});
T("帶 3 位客人打牌守恆", G => {
  const m = mk(G, 11, 1), F = findMany(G, m.house, 3); F.ids.forEach(id => inviteOk(G, m, "a", id, F.at));
  const t0 = total(G, m);
  for (let i = 0; i < 30 && Object.values(m.t.seats).some(x => x.npc); i++) {
    const now = F.at + i * 1000;
    if (m.t.phase === "bet") G.casTBet(m.t, "a", "1000", { san: 99, bonusPct: 0 }, m.ctx, now);
    if (m.t.phase === "play" && m.t.turn === "a") G.casTAct(m.t, "a", "stand", m.t.seq, m.ctx, now);
    if (m.t.phase === "result") G.casTAdvance(m.t, m.ctx, m.t.deadline + 1);
  }
  assert.strictEqual(total(G, m), t0, "守恆");
});
T("館友先下注 NPC 才下注：注從已知世界出（世界池減、莊家增），不到最小注或沒額度不下；兩邊都下好馬上發牌；NPC 馬上打完、不等計時", G => {
  const m = mk(G), f = findAt(G, m.house); inviteOk(G, m, "a", f.id, f.at); const s = m.t.seats["n~" + f.id], w0 = m.house.world, b0 = m.house.bankroll;
  assert.ok(G.casTNpcWho && m.t.phase === "bet" && s.bet === 0);
  const t0 = total(G, m);
  const r = G.casTBet(m.t, "a", "1000", { san: 99, bonusPct: 0 }, m.ctx, f.at); assert.ok(r.ok);
  assert.ok(s.bet >= G.NUM.casino.minBet || !m.t.seats["n~" + f.id], "NPC 下了注（或額度不夠走了）");
  if (m.t.seats["n~" + f.id]) { assert.strictEqual(w0 - m.house.world, s.bet); assert.ok(m.house.bankroll - b0 === s.bet); assert.strictEqual(m.t.phase, "play"); assert.strictEqual(m.t.turn, "a"); assert.ok(G.casTAct(m.t, "a", "stand", m.t.seq, m.ctx, f.at).ok); assert.strictEqual(m.t.phase, "result"); assert.ok(s.st !== "play" && s.out, "館友停牌後 NPC 馬上打完、結算"); }
  assert.strictEqual(total(G, m), t0, "守恆（NPC 的注不算打牌中，已經在莊家帳）");
});
T("結算守恆：NPC 輸 ＝ 注留在莊家、贏 ＝ 賠付回已知世界；全館記下他的輸贏；NPC 沒有錢包、沒有成就和獎勵", G => {
  const m = mk(G), f = findAt(G, m.house); inviteOk(G, m, "a", f.id, f.at);
  const t0 = total(G, m); let rounds = 0, seen = new Set();
  for (let i = 0; i < 12 && m.t.seats["n~" + f.id]; i++) {
    const now = f.at + i * 100000;
    if (m.t.phase === "bet") assert.ok(G.casTBet(m.t, "a", "1000", { san: 99, bonusPct: 0 }, m.ctx, now).ok);
    if (m.t.phase === "play" && m.t.turn === "a") G.casTAct(m.t, "a", "stand", m.t.seq, m.ctx, now);
    if (m.t.phase === "result") { rounds++; const s = m.t.seats["n~" + f.id]; if (s && s.out) seen.add(s.out.kind); assert.ok(!s || (s.ach === undefined || s.ach === null) && !s.ticket); G.casTAdvance(m.t, m.ctx, m.t.deadline + 1); }
    assert.strictEqual(total(G, m), t0, "每壹步守恆 " + i);
  }
  assert.ok(rounds >= 1); const by = m.house.npcCas.by[f.id]; assert.ok(by.hands >= 1 && m.house.npcCas.net === by.net);
  assert.ok(!m.wallets["n~" + f.id], "NPC 沒有錢包");
});
T("旅客一天、全館一天的輸贏都沒有上限（決定 0257）：今天輸贏很大照樣邀得到、下得了注", G => {
  const m = mk(G), f = findAt(G, m.house); inviteOk(G, m, "a", f.id, f.at); m.house.npcCas.net = -1e9; m.house.npcCas.by[f.id].net = 1e9;
  assert.ok(G.npcCasRoom(m.house, DAY, LIST.find(x => x.id === f.id)).ok);
  assert.ok(G.casTBet(m.t, "a", "1000", { san: 99, bonusPct: 0 }, m.ctx, f.at).ok); assert.ok(m.t.seats["n~" + f.id], "沒有走");
});
T("莊家不健康（吃緊、破產）或已知世界吃緊：邀不動、不下注；莊家健康才玩", G => {
  const m = mk(G), f = findAt(G, m.house); m.house.bankroll = G.NUM.casino.health.low - 1;
  assert.ok(!G.casTNpcWho(m.ctx, f.at).length, "莊家吃緊");
  m.house.bankroll = 10 ** 9; m.house.world = 0; assert.ok(!G.casTNpcWho(m.ctx, f.at).length, "已知世界吃緊");
});
T("館友離桌：下注前離桌 ＝ NPC 的注也退回已知世界、NPC 走；打牌中離桌 ＝ 這手打完、下局 NPC 走；錢守恆", G => {
  const m = mk(G, 7, 2), f = findAt(G, m.house); inviteOk(G, m, "a", f.id, f.at); const t0 = total(G, m), w0 = m.house.world;
  assert.ok(G.casTBet(m.t, "a", "1000", { san: 99, bonusPct: 0 }, m.ctx, f.at).ok);
  if (m.t.phase === "bet") { // b 還沒下注，還在下注階段
    G.casTLeave(m.t, "a", m.ctx, f.at); assert.ok(!m.t.seats["n~" + f.id], "host 走了 NPC 也走"); assert.strictEqual(m.house.world, w0, "注退回已知世界"); assert.ok(!G.npcCasAway(m.house, f.at).has(f.id));
  }
  assert.strictEqual(total(G, m), t0);
  const m2 = mk(G, 9, 2), g = findAt(G, m2.house); inviteOk(G, m2, "a", g.id, g.at); G.casTBet(m2.t, "a", "1000", { san: 99, bonusPct: 0 }, m2.ctx, g.at); G.casTBet(m2.t, "b", "1000", { san: 99, bonusPct: 0 }, m2.ctx, g.at);
  assert.strictEqual(m2.t.phase, "play"); const t1 = total(G, m2); G.casTLeave(m2.t, "a", m2.ctx, g.at); G.casTAdvance(m2.t, m2.ctx, m2.t.deadline + 1);
  for (let i = 0; i < 6 && m2.t.phase !== "bet"; i++) G.casTAdvance(m2.t, m2.ctx, m2.t.deadline + 1);
  assert.ok(!m2.t.seats["n~" + g.id], "host 走了：下局 NPC 也走"); assert.strictEqual(total(G, m2), t1);
});
T("桌子收了：casTNpcDrop 把還沒結算的 NPC 注退回已知世界、NPC 全部離開名單，不說話", G => {
  const m = mk(G), f = findAt(G, m.house); inviteOk(G, m, "a", f.id, f.at); G.casTBet(m.t, "a", "1000", { san: 99, bonusPct: 0 }, m.ctx, f.at);
  const t0 = total(G, m); m.ctx.says.length = 0; G.casTNpcDrop(m.t, m.ctx); assert.ok(!Object.values(m.t.seats).some(s => s.npc)); assert.ok(!G.npcCasAway(m.house, f.at).has(f.id)); assert.strictEqual(m.ctx.says.length, 0);
  assert.strictEqual(total(G, m), t0 + 0 - 0, "守恆（退回後不再算打牌中）");
  G.casTNpcDrop(m.t, m.ctx); assert.strictEqual(total(G, m), t0, "11-14：孤兒桌（隊伍不在）再收壹次也不會多退（dropStale 會叫它）");
});
T("桌上只有 NPC 下了注時不開局（館友沒下注 NPC 不會自己打）", G => {
  const m = mk(G), f = findAt(G, m.house); inviteOk(G, m, "a", f.id, f.at); assert.ok(!G.casTAdvance(m.t, m.ctx, m.t.deadline + 1) || m.t.phase === "bet");
  assert.strictEqual(m.t.phase, "bet"); assert.ok(!Object.values(m.t.seats).some(s => s.bet > 0));
});
T("台詞：NPC 自己的 casino.lines 優先、沒有就用預設；每句 30 字內；同壹個種子同壹句；壹局最多 say.cap 句", G => {
  const own = { id: "x", casino: { lines: { win: ["自己的話"] } } };
  assert.strictEqual(G.npcCasLine(own, "win", "s"), "自己的話"); assert.ok(G.CAS_NPC_LINES.lose.includes(G.npcCasLine(own, "lose", "s")));
  assert.strictEqual(G.npcCasLine({}, "bj", "k"), G.npcCasLine({}, "bj", "k"));
  G.NPC_CAS_KINDS.forEach(k => { assert.ok(G.CAS_NPC_LINES[k].length >= 2 && G.CAS_NPC_LINES[k].every(s => s.length <= 30), k); });
  const m = mk(G), f = findAt(G, m.house); inviteOk(G, m, "a", f.id, f.at);
  for (let r = 0; r < 20 && m.t.seats["n~" + f.id]; r++) { m.ctx.says.length = 0; const now = f.at + r * 1000; if (m.t.phase === "bet") G.casTBet(m.t, "a", "100", { san: 99, bonusPct: 0 }, m.ctx, now); if (m.t.phase === "play" && m.t.turn === "a") G.casTAct(m.t, "a", "stand", m.t.seq, m.ctx, now); if (m.t.phase === "result") { assert.ok(m.ctx.says.filter(x => x.by === "n~" + f.id).length <= C(G).say.cap + C(G).say.live.max + 1); G.casTAdvance(m.t, m.ctx, m.t.deadline + 1); } }
});
T("打法：careful 比 bold 早停牌；wild 會亂要；都不會一直要到爆（總是會停）；21 點、五張過關不再要", G => {
  const c = (...rs) => rs.map(r => r - 1);
  assert.ok(!G.npcCasHit("careful", c(10, 4), 4) && G.npcCasHit("bold", c(10, 4), 4), "14 點：保守停、大膽要");
  assert.ok(!G.npcCasHit("basic", c(10, 7), 10) && G.npcCasHit("basic", c(10, 6), 10) && !G.npcCasHit("basic", c(10, 6), 5), "basic：17 停；16 對 10 要、對 5 停");
  assert.ok(!G.npcCasHit("wild", c(10, 10, 1), 5) && !G.npcCasHit("bold", c(10, 1), 5) , "21、20 不要");
  G.setRng(G.mulberry32(3)); let h = 0; for (let i = 0; i < 300; i++) if (G.npcCasHit("wild", c(10, 5), 6)) h++; assert.ok(h > 20 && h < 150, "wild 偶爾亂要 " + h);
});
T("presence：被邀去賭場的 NPC 不算在展廳和館裡，另外列在 casino；他走了回來", G => {
  const m = mk(G), f = findAt(G, m.house), list = LIST, st = G.npcVisitsToday(DAY, SEC, list, null).find(x => x.id === f.id && x.start <= (f.at - base(G)) / 60000 && (f.at - base(G)) / 60000 < x.end);
  const p0 = G.npcPresence(DAY, f.at, SEC, list, null, new Set()), p1 = G.npcPresence(DAY, f.at, SEC, list, null, new Set([f.id]));
  assert.ok(p1.around === p0.around - 1 && p1.casino.n === 1 && p1.casino.names[0] === list.find(n => n.id === f.id).name && p0.casino.n === 0);
  assert.ok(st.place !== "hall" || p1.hall === p0.hall - 1);
});
T("同壹個種子同樣的答應結果（可重現）；換館友結果可以不同；擲骰用祕密種子（換祕密結果不同）", G => {
  const a = G.npcCasRoll(SEC, DAY, "a", "v-bai", "0|1"), a2 = G.npcCasRoll(SEC, DAY, "a", "v-bai", "0|1"); assert.strictEqual(a, a2);
  const xs = new Set(); for (let i = 0; i < 20; i++) xs.add(Math.floor(G.npcCasRoll("s" + i, DAY, "a", "v-bai", "0|1"))); assert.ok(xs.size > 5);
});
T("21 點接話：旅客聽到那句會回；壹局最多接 perRound 次、不佔原本的句數（12-25）", G => {
  const ids = LIST.filter(n => n.casino && n.casino.table !== false).map(n => n.id);
  const list = LIST.map(n => (!n.casino ? n : { ...n, casino: { ...n.casino, lines: Object.fromEntries(G.NPC_CAS_KINDS.map(k => [k, ["喔" + k]])), reply: ids.filter(x => x !== n.id).map(who => ({ who, hear: "喔", say: ["回你"] })) } }));
  G.NUM.casino.npcCas.say.reply.p = 100;
  const m = mk(G); m.ctx.npcList = list;
  const rich = id => list.some(n => n.id === id && n.casino && n.casino.table !== false && n.budget && n.budget.perDay > 100000);
  let at = 0, two = [];
  for (let min = 0; min < 1440 && two.length < 2; min += 5) { at = base(G) + min * 60000; two = G.casTNpcWho({ house: m.house, day: DAY, secret: SEC, npcList: list, counters: null }, at).filter(x => rich(x.id)).slice(0, 2); }
  two.forEach(x => inviteOk(G, m, "a", x.id, at)); const f = { at };
  let replies = 0;
  for (let r = 0; r < 12; r++) {
    const seen = {}; const step = () => { for (const x of m.ctx.says.splice(0)) { seen[x.re ? "re" : "say"] = (seen[x.re ? "re" : "say"] || 0) + 1; if (x.re) assert.strictEqual(x.text, "回你"); } };
    const now = f.at + r * 30000; if (m.t.phase === "bet") G.casTBet(m.t, "a", "100", { san: 99, bonusPct: 0 }, m.ctx, now); step();
    if (m.t.phase === "play" && m.t.turn === "a") G.casTAct(m.t, "a", "stand", m.t.seq, m.ctx, now); step();
    assert.ok((seen.re || 0) <= G.NUM.casino.npcCas.say.reply.perRound, "壹局接太多次"); replies += seen.re || 0;
    for (const s of Object.values(m.t.seats)) if (s.npc) assert.ok(s.npc.said <= G.NUM.casino.npcCas.say.cap + 1, "接話不佔句數");
    G.casTAdvance(m.t, m.ctx, now + 25000); step();
  }
  assert.ok(replies > 0, "有人接");
});
T("21 點：說過的先不說（自己的、通用的都說完才輪回隔最久的那句）；說不說都不影響牌和錢（決定 0255）", G => {
  const seen = []; let last = [];
  for (let i = 0; i < 6; i++) { const x = G.npcCasFresh(["甲", "乙"], last, 0.3, ["丙", "丁"]); seen.push(x); last = last.concat(x); }
  assert.strictEqual(new Set(seen.slice(0, 4)).size, 4, "前四句不重複：" + seen); assert.ok(["甲", "乙"].includes(seen[0]) && ["甲", "乙"].includes(seen[1]), "自己的先說");
  assert.strictEqual(seen[4], seen[0], "都說過了挑隔最久的"); assert.strictEqual(seen[5], seen[1]);
  const run = pct => {
    const H = load(), C = H.NUM.casino.npcCas.say; Object.assign(C, { pSelf: pct, pCheer: pct, pTwo: pct }); C.reply.p = pct; Object.assign(C.live, { youHit: pct, youStand: pct, youBust: pct, dealerHigh: pct }); H.setRng(H.mulberry32(7));
    const m = mk(H), at = base(H) + 12 * 3600000, out = []; let now = at;
    for (const n of H.casTNpcWho({ house: m.house, day: DAY, secret: SEC, npcList: LIST, counters: null }, at).slice(0, 2)) inviteOk(H, m, "a", n.id, at);
    for (let r = 0; r < 8; r++) { if (m.t.phase === "bet") H.casTBet(m.t, "a", "100", { san: 99, bonusPct: 0 }, m.ctx, now); if (m.t.phase === "play" && m.t.turn === "a") H.casTAct(m.t, "a", "stand", m.t.seq, m.ctx, now); out.push(JSON.stringify([m.t.dealer, Object.values(m.t.seats).map(s => [s.uid, s.bet, s.cards, s.out && s.out.kind])])); now += 40000; H.casTAdvance(m.t, m.ctx, now); }
    return out;
  };
  assert.deepStrictEqual(run(0), run(100));
});
T("21 點打牌當中說話、注意到連贏連輸（決定 0255）：不讀底牌和牌堆；壹局打牌當中最多 live.max 句；連幾局剛好滿了才說壹次，離座歸零", G => {
  const s = {}; const run = list => list.map(r => G.casStreak(s, r, false));
  assert.deepStrictEqual([...run([1, 1, 0, 1, 1])], ["", "", "", "winStreak", ""], "平手不中斷、只說壹次"); assert.deepStrictEqual([...run([-1, -1, -1, -1, 1])], ["", "", "loseStreak", "", ""]);
  assert.strictEqual(G.casStreak({}, 1, true), "bigWin");
  const C = G.NUM.casino.npcCas.say; Object.assign(C.live, { alone: 1, youHit: 100, youStand: 100, youBust: 100, dealerHigh: 100 });
  const m = mk(G), f = findAt(G, m.house); inviteOk(G, m, "a", f.id, f.at); let now = f.at, live = 0;
  const words = new Set(["youHit", "youStand", "youBust", "dealerHigh"].flatMap(k => [...G.CAS_NPC_LINES[k], ...((LIST.find(n => n.id === f.id).casino.lines || {})[k] || [])]));
  for (let r = 0; r < 12 && m.t.seats["n~" + f.id]; r++) {
    if (m.t.phase === "bet") G.casTBet(m.t, "a", "100", { san: 99, bonusPct: 0 }, m.ctx, now);
    let n = m.ctx.says.splice(0).filter(x => words.has(x.text)).length;
    for (let g = 0; g < 6 && m.t.phase === "play" && m.t.turn === "a"; g++) { G.casTAct(m.t, "a", g ? "stand" : "hit", m.t.seq, m.ctx, now); n += m.ctx.says.splice(0).filter(x => words.has(x.text)).length; }
    assert.ok(n <= C.live.max, "打牌當中說了 " + n); live += n; now += 40000; G.casTAdvance(m.t, m.ctx, now); m.ctx.says.length = 0;
  }
  assert.ok(live > 0, "有說");
});
T("口頭禪同一局全桌最多一次：自己的撞到了拿別句；通用的也撞到才不說（決定 0255）", G => {
  assert.strictEqual(G.casCatchOk("我超勇的", ["阿偉：超勇吧"]), false); assert.strictEqual(G.casCatchOk("我超勇的", ["好牌"]), true);
  const n = { id: "x", casino: { lines: { win: ["讓我看看！贏了"] } } };
  assert.strictEqual(G.npcCasLine(n, "win", "s", [], []), "讓我看看！贏了");
  assert.ok(G.CAS_NPC_LINES.win.includes(G.npcCasLine(n, "win", "s", [], ["讓我看看！喔"])), "撞到了改說通用的");
});
// 上面的 load_shared 把 shared/ 串成一份，漏 import 看不出來：旅客輪到這一下用真正的模組走一次（12-27 漏了一行 import，整桌卡死）
(async () => {
  const real = await import("../../shared/casino/table.js"), { setRng, mulberry32 } = await import("../../shared/core/logic_base.js");
  const G = load();
  try {
    const house0 = mk(G).house, { id, at } = findAt(G, house0), m = mk(G);
    inviteOk(G, m, "a", id, at);
    setRng(mulberry32(1)); // 真正的模組有自己的亂數：固定牌。亂發會遇到旅客不用做決定的牌（21 點、莊家 21 點），下面的停頓就是空的
    assert.ok(real.casTBet(m.t, "a", "100", { san: 99 }, m.ctx, at).ok);
    if (m.t.phase === "play") assert.ok(real.casTAct(m.t, "a", "stand", m.t.seq, m.ctx, at).ok);
    assert.ok((m.t.slow || []).length >= 1, "旅客輪到、有回停頓");
    assert.ok(m.ctx.says.every(x => x.end != null), "結算那一步的話都帶第幾局");
    pass++;
  } catch (e) { fail++; console.log("FAIL 真正的模組：旅客輪到\n   ", e.stack.split("\n").slice(0, 4).join("\n    ")); }
  finally { G.setRng(null); setRng(null); }
  console.log(`賭場邀請 NPC：${pass} 過，${fail} 沒過`);
  process.exit(fail ? 1 : 0);
})();
