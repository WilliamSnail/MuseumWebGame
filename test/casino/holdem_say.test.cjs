// 德州桌上的旅客什麼時候說話（shared/casino/holdem_say.js、holdem_lines.js，12-25）：node test/casino/holdem_say.test.cjs（npm test 也會跑）
// 最重要的：說什麼跟底牌沒有關係（不然聽話就知道他有沒有牌）。再來是句數、不重複、說話不影響錢。
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load({ __realMoney: true }); try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 6).join("\n    ")); } finally { G.setRng(null); } };
const DAY = "2026-11-21", J = o => JSON.parse(JSON.stringify(o));
const lcg = seed => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
// 壹位館友 H ＋ 幾位旅客（每種打法壹位），額度開很大，壹直打得下去
function table(G, n, seed, edit) {
  Object.assign(G.NUM.casino.npcCas, { dayCap: 1e12 });
  const list = J(G.NPC_ROSTER.filter(x => x.kind !== "trace" && G.npcCasTable(x))).map(x => Object.assign(x, { budget: { perDay: 9e11 } })), wallet = G.casWalletFix(G.casWalletNew(), DAY), house = G.casHouseFix(G.casHouseNew(), DAY).house;
  wallet.chips = 1e10; house.world = 1e12; house.bankroll = 1e12;
  const ids = ["wild", "basic", "careful"].slice(0, n).map(s => list.find(x => G.npcCasStyle(x) === s).id); if (edit) edit(list, ids);
  const ctx = { wallets: { H: wallet }, house, day: DAY, hlog: [], secret: "s" + seed, npcList: list, counters: null }, t = G.casHNew({ pid: "p" + seed, lv: 0, now: 1 });
  G.setRng(lcg(seed)); G.casHBuyin(t, "H", "甲", 100000, wallet, ctx);
  ids.forEach(id => { const x = list.find(y => y.id === id), uid = "npc:" + id; t.seats[uid] = { uid, nick: x.name, stack: 60000, put: 0, bet: 0, cap: 0, st: "idle", acted: false, hole: [], s0: 0, timeouts: 0, npc: { id, style: G.npcCasStyle(x), host: "H", until: 9e15, said: 0, recent: [] } }; t.order.push(uid); });
  return { t, ctx, ids };
}
// 打幾手：館友亂打。each(這手說的話, 桌子) 每手打完叫壹次
function play(G, { t, ctx }, hands, seed, each) {
  const rnd = lcg(seed * 7 + 3); let now = 1000, seen = 0, buf = [];
  const take = () => t.talk && t.talk.forEach(x => { if (x.n > seen) { seen = x.n; buf.push(Object.assign({}, x)); } });
  for (let k = 0, done = 0; k < hands * 60 && done < hands; k++) {
    if (t.phase !== "play") { t.order.forEach(u => { const s = t.seats[u]; if (s.stack < 40000) s.stack = 60000; }); now += 12000; G.casHAdvance(t, ctx, now); take(); if (!t.order.some(u => t.seats[u].npc)) return; continue; }
    const leg = G.casHView(t, "H", now, ctx).legal, r = rnd(), a = r < 0.18 ? "fold" : r < 0.4 && leg.canRaise ? "raise" : r < 0.46 ? "allin" : leg.check ? "check" : "call", res = G.casHAct(t, "H", a, leg.minTo, ctx, now);
    assert.ok(res.ok, res.reason); take(); if (res.finished) { done++; each(buf, t); buf = []; }
  }
}

T("通用台詞：四種打法、每種時候至少 4 句、放得進泡泡、用「壹」、沒有重複；攤牌以前的不提牌型", G => {
  const all = [];
  for (const s of G.NPC_CAS_STYLES) for (const k of G.HD_SAY_KINDS) {
    const a = G.HD_LINES[s][k]; assert.ok(a.length >= 4, s + k); all.push(...a);
    a.forEach(x => { assert.ok([...x.replace("{牌}", "同花順")].length <= G.HD_SAY_LEN && !x.includes("一") && !/元|台幣|美金|現金|大家|你們|[A-Za-z]/.test(x), x); if (k !== "show") assert.ok(!/\{牌\}|對子|兩對|三條|順子|同花|葫蘆|四條|好牌|爛牌|大牌/.test(x), "講到牌了：" + x); if (k === "greet") assert.ok(!/剛剛|坐久|又/.test(x), "別人才剛坐下：" + x); });
  }
  assert.strictEqual(new Set(all).size, all.length, "有重複的句子");
});
T("說話的規則碰不到底牌和牌堆：讀了就丟錯的桌子，每種時候都說得出話", G => {
  const g = table(G, 3, 5), { t, ctx } = g, no = (o, k) => Object.defineProperty(o, k, { get() { throw new Error("讀了 " + k); } }), P = G.NUM.casino.holdem.say.p; Object.keys(P).forEach(k => { P[k] = 100; });
  no(t, "deck"); t.order.forEach(u => { no(t.seats[u], "hole"); t.seats[u].st = "in"; }); const [a, b, c] = g.ids.map(id => t.seats["npc:" + id]), n = () => t.sayN | 0;
  const says = fn => { const was = n(); t.order.forEach(u => { if (t.seats[u].npc) t.seats[u].npc.said = 0; }); t.said = 0; fn(); return n() - was; };
  assert.strictEqual(says(() => G.hdSayStart(t, ctx)), 1, "閒聊：壹個人"); assert.strictEqual(says(() => G.hdSaySit(t, ctx, "H")), 1); assert.ok(G.NPC_CAS_STYLES.some(x => G.HD_LINES[x].greet.includes(t.talk[t.talk.length - 1].text)), "別人坐下：打招呼，不是說「這桌我坐」（旅客檔的 sit）");
  c.st = b.st = "idle"; for (const k of ["fold", "check", "call", "raise"]) assert.strictEqual(says(() => G.hdSayAct(t, ctx, a, k, [])), 1, k);
  assert.strictEqual(says(() => G.hdSayBoard(t, ctx)), 1, "翻牌：壹個人"); b.st = "in"; a.st = "allin"; assert.strictEqual(says(() => G.hdSayAct(t, ctx, a, "allin", [b.uid])), 2, "全下，壹個人有反應");
  assert.strictEqual(says(() => G.hdSayEnd(t, ctx, { how: "showdown", net: { [a.uid]: 90000, [b.uid]: -50000, [c.uid]: -40000 }, names: { [a.uid]: "兩對", [b.uid]: "高牌", [c.uid]: "高牌" }, bb: 1000 })), 3, "贏的、輸的");
  assert.strictEqual(says(() => G.hdSayEnd(t, ctx, { how: "fold", net: { H: 5000, [b.uid]: -50000 }, bb: 1000 })), 0, "半路蓋牌的不再說輸"); assert.strictEqual(says(() => G.hdSayEnd(t, ctx, { how: "fold", net: { H: 50000, [b.uid]: -50000 }, bb: 1000 })), 1, "館友贏大的：壹個人喝采");
});
T("換掉旅客的底牌、大家的動作壹樣，結算以前說的話壹模壹樣", G => {
  let same = 0, lines = 0;
  for (let seed = 1; seed <= 240; seed++) {
    const run = swap => {
      const g = table(G, 2, seed), acts = [], talk = []; let i = 0; const { t, ctx } = g;
      G.casHStart(t, ctx, 5);
      const take = () => { t.talk && t.talk.forEach(x => { if (x.n > i) { i = x.n; talk.push(J(x)); } }); };
      if (swap) t.order.forEach(u => { const s = t.seats[u]; if (s.npc) s.hole = [t.deck.pop(), t.deck.pop()]; }); take();
      G.setRng(lcg(seed * 3)); const rnd = lcg(seed);
      for (let k = 0; k < 40 && t.phase === "play"; k++) { const leg = G.casHView(t, "H", 9, ctx).legal; G.casHAct(t, "H", rnd() < 0.25 && leg.canRaise ? "raise" : leg.check ? "check" : "call", leg.minTo, ctx, 9); acts.push((t.log || []).map(x => x.uid + x.a + x.amt).join()); take(); }
      return { acts, talk: talk.filter(x => !x.end) };
    };
    const a = run(false), b = run(true); if (J(a.acts).join("/") !== J(b.acts).join("/")) continue; // 旅客看牌打，換了牌動作可能不壹樣，那種不比
    same++; lines += a.talk.length; assert.deepStrictEqual(b.talk, a.talk, "種子 " + seed);
  }
  assert.ok(same >= 20 && lines >= 30, `動作壹樣的 ${same} 手、${lines} 句`);
});
T("句數：壹位壹手最多 2 句、全桌最多 4 句（要走的招呼不算）；全下壹定說；同壹句不連著出現；三位旅客壹手平均 1.5～3.5 句", G => {
  const C = G.NUM.casino.holdem.say, bye = new Set(); let hands = 0, all = 0, shove = 0, last = "";
  for (let seed = 1; seed <= 12; seed++) {
    const g = table(G, 3, seed); g.ctx.npcList.filter(G.npcCasTable).forEach(n => n.casino.lines.leave.forEach(x => bye.add(x)));
    play(G, g, 30, seed, (talk, t) => {
      const mine = talk.filter(x => x.hand === t.hand && !bye.has(x.text)), by = {}; mine.forEach(x => { by[x.uid] = (by[x.uid] || 0) + 1; }); hands++; all += mine.length;
      assert.ok(mine.length <= C.perHand, "全桌 " + mine.length); Object.values(by).forEach(n => assert.ok(n <= C.perNpc, "壹位 " + n));
      t.log.filter(x => x.a === "allin" && x.uid !== "H").forEach(x => { shove++; assert.ok(by[x.uid], x.nick + " 全下沒說話"); });
      talk.forEach(x => { assert.notStrictEqual(x.text, last); last = x.text; });
    });
  }
  assert.ok(shove >= 10, "全下 " + shove); assert.ok(all / hands > 1.5 && all / hands < 3.5, "平均 " + (all / hands).toFixed(2));
});
T("說話不影響輸贏：全部不說和全部都說，錢、牌、時間、輪到誰都壹樣", G => {
  const run = pct => { const P = G.NUM.casino.holdem.say, C = J(P); Object.keys(P.p).forEach(k => { P.p[k] = pct; }); P.lose = [pct, pct, 40]; const g = table(G, 3, 9), out = []; play(G, g, 25, 9, (_, t) => out.push([t.res, t.deadline, t.order.map(u => t.seats[u].stack)])); Object.assign(P, C); return J(out); };
  const a = run(0), b = run(100); assert.ok(a.length >= 20); assert.deepStrictEqual(a, b);
});
T("旅客自己寫的先用；攤牌贏沒寫 show 的，自己的 win 也會說；{牌} 換成牌型", G => {
  const g = table(G, 1, 3, (list, ids) => { const c = list.find(x => x.id === ids[0]).casino; c.lines.raise = ["我的加注甲", "我的加注乙"]; c.lines.win = ["我的贏"]; delete c.lines.show; /* 真的旅客可能有寫，這裡要量沒寫的樣子 */ }), { t, ctx } = g, s = t.seats["npc:" + g.ids[0]], said = new Set(), end = new Set(), P = G.NUM.casino.holdem.say.p; P.raise = P.show = 100;
  for (let h = 0; h < 40; h++) { t.hand = h; G.hdSayStart(t, ctx); s.npc.said = t.said = 0; G.hdSayAct(t, ctx, s, "raise", []); said.add(t.talk[t.talk.length - 1].text); G.hdSayEnd(t, ctx, { how: "showdown", net: { [s.uid]: 5 }, names: { [s.uid]: "兩對" }, bb: 1000 }); const x = t.talk[t.talk.length - 1]; assert.ok(x.end); end.add(x.text); }
  assert.ok(said.has("我的加注甲") && said.has("我的加注乙") && said.size > 2, "自己的兩句都說過以後，拿通用的墊"); assert.ok(end.has("我的贏") && [...end].some(x => x.startsWith("兩對")) && ![...end].some(x => x.includes("{")), [...end].join("｜"));
});
T("兩個人互相講（casino.about）：他全下、他輸了，另壹位說寫好的那句；人不在桌上就不說", G => {
  const mk = seed => { const g = table(G, 2, seed, (list, ids) => { list.find(x => x.id === ids[1]).casino.about = [{ who: ids[0], when: "allin", say: ["不要啦"] }, { who: ids[0], when: "lose", say: ["就是遜"] }]; }); g.a = g.t.seats["npc:" + g.ids[0]]; g.b = g.t.seats["npc:" + g.ids[1]]; return g; };
  const P = G.NUM.casino.holdem.say; P.p.about = 100; const { t, ctx, a, b } = mk(4), has = x => (t.talk || []).some(y => y.uid === b.uid && y.text === x);
  a.st = "allin"; b.st = "fold"; G.hdSayAct(t, ctx, a, "allin", []); assert.ok(has("不要啦"), "蓋牌了也會說"); P.lose = [100, 100, 40]; G.hdSayStart(t, ctx); t.said = b.npc.said = a.npc.said = 0; G.hdSayEnd(t, ctx, { how: "showdown", net: { [a.uid]: -5000 }, names: {}, bb: 1000 }); assert.ok(has("就是遜"));
  const g = mk(5); delete g.t.seats[g.b.uid]; g.t.order = g.t.order.filter(u => u !== g.b.uid); g.a.st = "allin"; G.hdSayAct(g.t, g.ctx, g.a, "allin", []); assert.ok(!g.t.talk.some(x => x.text === "不要啦"));
});
T("聽到那句就接話（casino.reply）：接得到、不連環、一手最多幾句、蓋牌和不在桌上的不接、不佔原本的句數", G => {
  const mk = seed => { const g = table(G, 2, seed, (list, ids) => { const a = list.find(x => x.id === ids[0]), b = list.find(x => x.id === ids[1]); a.casino.lines.raise = ["你很猛喔", "你很猛喔。"]; b.casino.reply = [{ who: ids[0], hear: "很猛", say: ["我超猛的", "我超猛的啦"] }]; a.casino.reply = [{ who: ids[1], hear: "超猛", say: ["不要啦"] }]; delete a.casino.about; delete b.casino.about; });
    g.a = g.t.seats["npc:" + g.ids[0]]; g.b = g.t.seats["npc:" + g.ids[1]]; g.a.st = g.b.st = "in"; return g; };
  const P = G.NUM.casino.holdem.say; P.p.raise = 100; P.reply.p = 100;
  const clear = g => { G.hdSayStart(g.t, g.ctx); g.t.talk = []; g.t.said = g.a.npc.said = g.b.npc.said = 0; };
  const g = mk(4); clear(g); G.hdSayAct(g.t, g.ctx, g.a, "raise", []);
  assert.deepStrictEqual(g.t.talk.slice(0, 2).map(x => [x.uid, !!x.re]), [[g.a.uid, false], [g.b.uid, true]]); assert.ok(g.t.talk.length <= 1 + P.reply.depth, "一來一回有上限"); assert.ok(g.t.talk[1].text.startsWith("我超猛的")); assert.strictEqual(g.t.said, 1, "接話不算在全桌的句數裡"); assert.strictEqual(g.b.npc.said | 0, 0);
  for (let k = 0; k < 6; k++) { g.a.npc.said = 0; g.t.said = 0; G.hdSayAct(g.t, g.ctx, g.a, "raise", []); }
  assert.strictEqual(g.t.talk.filter(x => x.re).length, P.reply.perHand, "一手最多這幾句"); G.hdSayStart(g.t, g.ctx); assert.strictEqual(g.t.replied, 0);
  const f = mk(5); clear(f); f.b.st = "fold"; G.hdSayAct(f.t, f.ctx, f.a, "raise", []); assert.ok(!f.t.talk.some(x => x.re), "蓋牌的不接");
  const n = mk(6); clear(n); delete n.t.seats[n.b.uid]; n.t.order = n.t.order.filter(u => u !== n.b.uid); G.hdSayAct(n.t, n.ctx, n.a, "raise", []); assert.ok(!n.t.talk.some(x => x.re), "不在桌上的不接");
  const z = mk(7); clear(z); P.reply.p = 0; G.hdSayAct(z.t, z.ctx, z.a, "raise", []); assert.strictEqual(z.t.talk.length, 1, "機率 0 就不接");
});
T("說過的先不說：自己的、通用的都還沒說過時，不重複；接話可以壹來壹回，最多兩層", G => {
  const g = table(G, 2, 4, (list, ids) => { const a = list.find(x => x.id === ids[0]), b = list.find(x => x.id === ids[1]); a.casino.lines.raise = ["甲說"]; b.casino.lines.raise = ["乙說"]; a.casino.reply = [{ who: ids[1], hear: "乙回", say: ["甲再回"] }]; b.casino.reply = [{ who: ids[0], hear: "甲", say: ["乙回"] }]; });
  const P = G.NUM.casino.holdem.say; P.p.raise = 100; P.reply.p = 100; const { t, ctx } = g, a = t.seats["npc:" + g.ids[0]], b = t.seats["npc:" + g.ids[1]]; a.st = b.st = "in";
  t.talk = []; t.said = t.replied = 0; a.npc.said = b.npc.said = 0; a.npc.recent = []; G.hdSayAct(t, ctx, a, "raise", []);
  assert.deepStrictEqual(t.talk.map(x => x.text), ["甲說", "乙回", "甲再回"], "回兩層就停");
  const seen = new Set(["甲說"]); for (let k = 0; k < 4; k++) { t.talk = []; t.said = a.npc.said = 0; t.replied = 9; G.hdSayAct(t, ctx, a, "raise", []); const x = t.talk[0].text; assert.ok(!seen.has(x), "重複了 " + x); seen.add(x); }
});
T("要走的旅客在看結果的時候就先說，位子還在；下壹手開始才離座", G => {
  const { t, ctx, ids } = table(G, 2, 6), s = t.seats["npc:" + ids[0]]; G.casHStart(t, ctx, 5); s.npc.until = 6;
  for (let k = 0; k < 40 && t.phase === "play"; k++) { const leg = G.casHView(t, "H", 7, ctx).legal; G.casHAct(t, "H", leg.check ? "check" : "fold", 0, ctx, 7); }
  const x = t.talk.find(y => y.uid === s.uid && y.end); assert.ok(x && ctx.npcList.find(n => n.id === ids[0]).casino.lines.leave.includes(x.text), "說了要走"); assert.ok(t.seats[s.uid], "位子還在");
  const n = t.talk.length; G.casHAdvance(t, ctx, t.deadline + 1); assert.ok(!t.seats[s.uid], "下壹手走了"); assert.ok(!t.talk.slice(n).some(y => y.uid === s.uid), "不會再說壹次");
});
T("台詞裡的「｜」分兩個泡泡，字不變（翊文給阿嬤的長句）", G => { assert.strictEqual(G.casCut("前半，｜後半。").join("/"), "前半，/後半。"); assert.strictEqual(G.casCut("壹句。").join("/"), "壹句。"); });
T("給畫面看的：每句都有第幾句、第幾個動作；別人的底牌還是蓋著；舊的桌子（沒有新欄位）照樣打得下去", G => {
  const g = table(G, 3, 8); g.t.order.forEach(u => { const s = g.t.seats[u]; if (s.npc) { delete s.npc.recent; s.npc.say = { text: "舊的", hand: 0 }; } }); g.t.talk = [{ uid: "npc:x", nick: "舊", text: "舊的話", hand: 0 }];
  play(G, g, 8, 8, (_, t) => { const v = G.casHView(t, "H", 1, g.ctx); assert.ok(v.talk.length <= 10 && v.talk.filter(x => x.text !== "舊的話").every(x => x.n > 0 && x.k >= 0 && x.k <= v.acts || x.hand < v.hand)); });
});
console.log(fail ? `德州旅客說話：${fail} 項沒過` : `德州旅客說話：${pass} 項都過`); process.exit(fail ? 1 : 0);
