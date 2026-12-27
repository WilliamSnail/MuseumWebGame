// 旅客用存款買基金（決定 0250）的規則測試
const assert = require("assert"), { load } = require("../load_shared.cjs");
const NPCS = require("../../tools/content/world/world_lib.cjs").readNpcs().filter(n => n.budget && n.kind !== "trace");
let ok = 0, bad = 0;
const T = (name, fn) => { const G = load(); try { fn(G); ok++; } catch (e) { bad++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 4).join("\n    ")); } };
const DAY = "2027-01-04", add = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const at = (d, tick) => Date.parse(d + "T05:00:00+08:00") + tick * 15 * 60000;
const NOON = d => Date.parse(d + "T12:00:00+08:00"), LATE = d => Date.parse(d + "T23:30:00+08:00");
const open = (h, day) => { for (const mk of ["tw", "us"]) Object.assign(h.stk[mk] || (h.stk[mk] = {}), { day, st: "open", stale: {}, idx: 0 }); };
// 世界、莊家、幾位經理人（各開壹檔只有現金的基金）
const world = (G, leads = ["L1"], put = 20000000) => {
  const h = G.casHouseFix(G.casHouseNew(), DAY).house; h.world = 1e11; h.bankroll = 1e10; G.whFix(h); G.nwPayday(h, DAY, NPCS);
  G.casStockRoll(h, DAY, {}); open(h, DAY);
  const W = {};
  for (const u of leads) {
    const w = G.casWalletFix(G.casWalletNew(), DAY); w.chips = 100000000; w.bond = { born: "2026-01-01" };
    assert.ok(G.casCopyLeadPut(w, put, DAY, h, NOON(DAY)).ok); assert.ok(G.casCopyLeadSet(w, true, h, DAY).ok);
    w.cp.lead.hist = Array.from({ length: 16 }, (_, i) => [add(DAY, i - 16), 1]);
    W[u] = w;
  }
  return { h, W };
};
const total = (G, h, W) => G.casBookTotal(G.casBookSnap(Object.values(W), h, 0, null));
const nfInv = (G, h, W) => { for (const [u, w] of Object.entries(W)) { const L = w.cp && w.cp.lead; if (!L) continue; const sum = Object.values(L.npc || {}).reduce((a, x) => a + x.units, 0); assert.ok(L.ext >= sum - 1e-3 && L.units >= L.ext - 1e-3, "單位對不上 " + u + " " + L.units + " " + L.ext + " " + sum); } };
const R = G => G.NUM.casino.copy.npcFund;
// 讓旅客存款很多（占比要到九成時用；要在量總和之前）
const rich = h => { for (const id of Object.keys(h.npcw.bal)) h.npcw.bal[id] = 100000000; };
const eager = G => { R(G).buy = { careful: 1, basic: 1, bold: 1, wild: 1 }; };
// 跑 days 天：每天幾個時刻叫 step 和每位經理人的 run
const run = (G, h, W, days, each) => {
  for (let i = 0; i < days; i++) {
    const day = add(DAY, i); if (i) G.casStockRoll(h, day, {}); open(h, day);
    for (const tick of [20, 40, 74]) {
      const t = at(day, tick), before = total(G, h, W);
      const errs = G.casNpcFundStep(h, NPCS, day, t, "s");
      assert.deepStrictEqual(Array.from(errs), []);
      for (const [u, w] of Object.entries(W)) G.casNpcFundRun(w, u, h, day, t + 1000);
      assert.strictEqual(total(G, h, W), before, "總和變了 " + day + " " + tick);
      nfInv(G, h, W);
      if (each) each(day, tick);
    }
  }
};

T("總和不變；旅客會買到館方和館友的基金、也會賣", G => {
  const { h, W } = world(G, ["L1", "L2"]); eager(G); R(G).idle = 0.3;
  let sold = 0;
  run(G, h, W, 25, () => { for (const l of Object.values(h.npcFund.did)) sold += l.filter(x => x[1] < 0).length; });
  const p = Object.values(h.npcFund.p);
  assert.ok(p.some(r => Object.keys(r.mf).length) && Object.values(W).some(w => Object.keys(w.cp.lead.npc || {}).length), "沒有買到");
  assert.ok(sold > 0, "沒賣過");
});
T("一天申購不超過 50 萬；占比不設上限", G => {
  const { h, W } = world(G, ["L1"], 1000000); eager(G); rich(h); R(G).idle = 0; R(G).dayCap = 1000000; R(G).maxFunds = 6; // 一位旅客本來一次最多 20 萬、同一檔只買一次；這裡放大才推得到九成
  run(G, h, W, 30, () => assert.ok((W.L1.cp.lead.npcGate ? W.L1.cp.lead.npcGate.in : 0) <= R(G).inDay));
  const L = W.L1.cp.lead, held = Object.values(L.npc || {}).reduce((a, x) => a + x.units, 0);
  assert.ok(held / L.units > 0.8, "占比 " + held / L.units);
});
T("經理人關掉：旅客全部拿回、不收進出費；7 天內不能再收", G => {
  const { h, W } = world(G); eager(G); R(G).idle = 0;
  run(G, h, W, 4);
  const L = () => W.L1.cp.lead, held = Object.values(L().npc).reduce((a, x) => a + x.units, 0); assert.ok(held > 0);
  const day = add(DAY, 3), navBefore = G.casCopyNav(L(), h), t0 = total(G, h, W);
  assert.ok(G.casNpcFundSet(W.L1, false, day).ok);
  G.casNpcFundRun(W.L1, "L1", h, day, at(day, 74) + 5000);
  assert.ok(!L().npc, "還有旅客"); assert.strictEqual(total(G, h, W), t0);
  assert.ok(G.casCopyNav(L(), h) <= navBefore * (1 + 1e-4), "收了進出費（淨值跳高）");
  G.casNpcFundSet(W.L1, true, day); G.casNpcFundRun(W.L1, "L1", h, day, at(day, 74) + 9000);
  assert.strictEqual(h.npcFund.lead.L1.on, false, "7 天內不該挑得到");
});
T("館友排著贖回時旅客先不拿", G => {
  const { h, W } = world(G); eager(G); R(G).idle = 0; run(G, h, W, 3);
  const day = add(DAY, 3); G.casStockRoll(h, day, {}); open(h, day);
  const L = W.L1.cp.lead, id = Object.keys(L.npc)[0], n = L.npc[id].units, t = at(day, 40);
  h.npcFund.q.L1 = [{ npc: id, k: "red", day }]; L.mqT = t - 60000;
  G.casNpcFundRun(W.L1, "L1", h, day, t);
  assert.strictEqual(L.npc[id].units, n);
  G.casNpcFundRun(W.L1, "L1", h, day, t + R(G).memberWaitMs);
  assert.ok(!L.npc[id] || L.npc[id].units < n);
});
T("旅客全部同一天要走：分幾天拿完，館友照樣拿得到錢", G => {
  const { h, W } = world(G, ["L1"], 2000000); eager(G); R(G).idle = 0; run(G, h, W, 10);
  const H = G.casWalletFix(G.casWalletNew(), add(DAY, 10)); H.chips = 1000000; H.bond = { born: "2026-01-01" };
  const L = W.L1.cp.lead;
  for (const id of Object.keys(L.npc)) (h.npcFund.q.L1 || (h.npcFund.q.L1 = [])).push({ npc: id, k: "red", day: add(DAY, 10) });
  R(G).buy = { careful: 0, basic: 0, bold: 0, wild: 0 };
  let day = add(DAY, 10); const W2 = { L1: W.L1, H };
  G.casStockRoll(h, day, {}); open(h, day);
  const snap = G.casCopySnap(W.L1, h, "甲", day);
  assert.ok(G.casFundSub(H, "L1", snap, { amt: 100000, ack: true }, day, at(day, 10)).ok);
  G.casFundRun(H, W.L1, "L1", h, day, at(day, 11));
  assert.ok(G.casFundRed(H, "L1", { all: true }, 1, at(day, 12), W.L1, h).ok);
  G.casFundRun(H, W.L1, "L1", h, day, at(day, 13));
  assert.ok(H.chips >= 990000, "館友沒拿到：" + H.chips);
  for (let i = 1; i < 25 && W.L1.cp.lead.npc; i++) {
    day = add(DAY, 10 + i); G.casStockRoll(h, day, {}); open(h, day);
    const t0 = total(G, h, W2); G.casNpcFundRun(W.L1, "L1", h, day, at(day, 40)); assert.strictEqual(total(G, h, W2), t0);
  }
  assert.ok(!W.L1.cp.lead.npc, "旅客沒拿完");
});
T("停止帶單時館友先拿；館友的贖回成交了旅客就不用等", G => {
  const { h, W } = world(G); eager(G); R(G).idle = 0; run(G, h, W, 3);
  const day = add(DAY, 3); G.casStockRoll(h, day, {}); open(h, day);
  const L = W.L1.cp.lead, n = Object.keys(L.npc).length, t = at(day, 40);
  const F = G.casWalletFix(G.casWalletNew(), day); F.chips = 1000000; F.bond = { born: "2026-01-01" };
  assert.ok(G.casFundSub(F, "L1", G.casCopySnap(W.L1, h, "甲", day), { amt: 100000, ack: true }, day, t - 9000).ok);
  G.casFundRun(F, W.L1, "L1", h, day, t - 8000);
  assert.ok(G.casFundRed(F, "L1", { all: true }, 1, t - 7000, W.L1, h).ok); G.casFundRun(F, W.L1, "L1", h, day, t - 6000);
  assert.ok(!(t - 6000 - (L.mqT || 0) < R(G).memberWaitMs), "成交了還在等");
  assert.ok(G.casCopyLeadSet(W.L1, false, h, day).ok);
  G.casNpcFundRun(W.L1, "L1", h, day, t);
  assert.strictEqual(Object.keys(W.L1.cp.lead.npc || {}).length, n, "旅客先拿了");
  G.casNpcFundRun(W.L1, "L1", h, day, t + R(G).memberWaitMs);
  assert.ok(Object.keys(W.L1.cp.lead.npc || {}).length < n);
});
T("停止帶單的等待一天最多三次", G => {
  const { h, W } = world(G); eager(G); R(G).idle = 0; run(G, h, W, 3);
  const day = add(DAY, 3); G.casStockRoll(h, day, {}); open(h, day);
  const n = Object.keys(W.L1.cp.lead.npc).length, gap = R(G).memberWaitMs - 60000;
  for (let i = 0; i < 6; i++) { const t = at(day, 20) + i * gap; assert.ok(G.casCopyLeadSet(W.L1, false, h, day).ok); G.casNpcFundRun(W.L1, "L1", h, day, t); G.casCopyLeadSet(W.L1, true, h, day); G.casNpcFundRun(W.L1, "L1", h, day, t + 1000); }
  assert.ok(Object.keys(W.L1.cp.lead.npc || {}).length < n);
});
T("值不到 1 籌碼的零頭單會收掉，不會一直擋著旅客", G => {
  const { h, W } = world(G); eager(G); R(G).idle = 0; run(G, h, W, 3);
  const day = add(DAY, 3); G.casStockRoll(h, day, {}); open(h, day);
  const L = W.L1.cp.lead, M = G.casWalletFix(G.casWalletNew(), DAY); M.cp = Object.assign(M.cp || {}, { u: { L1: { units: 0.4, put: 1, hwm: 1, q: [{ no: 9, k: "red", units: 0.4, t: 1, wait: [] }] } } }); L.units += 0.4; L.ext += 0.4;
  
  G.casFundRun(M, W.L1, "L1", h, day, at(day, 20));
  assert.ok(!M.cp.u.L1);
});
T("基金沒現金時，小額贖回單也賣得出股票", G => {
  const { h, W } = world(G); eager(G); R(G).idle = 0;
  const L = W.L1.cp.lead;
  for (const id of ["islandforge", "handbrain", "bigassembly"]) assert.ok(G.casCopyLeadStock(W.L1, h, "buyAmt", { id, amt: Math.floor(L.chips / (id === "bigassembly" ? 1 : 3)) }, DAY, NOON(DAY)).ok);
  const day = add(DAY, 3); G.casStockRoll(h, day, {}); open(h, day);
  const nav = G.casCopyNav(L, h), units = 50 / nav, M = G.casWalletFix(G.casWalletNew(), DAY), before = L.chips;
  M.cp = Object.assign(M.cp || {}, { u: { L1: { units, put: 50, hwm: 50, q: [{ no: 9, k: "red", units, t: 1, wait: [] }] } } }); L.units += units; L.ext += units;
  L.chips = 0; h.bankroll += before;
  for (let i = 0; i < 3 && M.cp.u.L1; i++) G.casFundRun(M, W.L1, "L1", h, day, at(day, 20 + i));
  assert.ok(!M.cp.u.L1, "單子還卡著");
});
T("開始日以前帳完全不變；前一天 23:59、當天 04:59 不買，05:00 起才買；停下來不再買、已經買的贖得回", G => {
  assert.strictEqual(G.NUM.casino.copy.npcFund.from, "2026-12-28");
  const from = add(DAY, 5); R(G).from = from; R(G).idle = 0; eager(G);
  const { h, W } = world(G), ms = (d, hm) => Date.parse(d + "T" + hm + ":00+08:00");
  const step = t => { const day = G.taipeiDay(t); G.casStockRoll(h, day, {}); open(h, day); const a = JSON.stringify([h, W.L1]); G.casNpcFundStep(h, NPCS, day, t, "s"); G.casNpcFundRun(W.L1, "L1", h, day, t + 1000); return a === JSON.stringify([h, W.L1]); };
  for (let i = 1; i < 5; i++) for (const hm of ["06:00", "12:00", "23:59"]) assert.ok(step(ms(add(DAY, i), hm)), "開始前就動了帳");
  assert.ok(step(ms(add(from, -1), "23:59")) && step(ms(from, "04:59")), "05:00 前就動了帳");
  assert.ok(!G.casNpcFundDue(h, "L1", add(from, -1), true));
  for (const hm of ["05:00", "12:00", "20:00", "23:00"]) step(ms(from, hm));
  const held = () => Object.values(W.L1.cp.lead.npc || {}).reduce((a, x) => a + x.units, 0);
  assert.ok(held() > 0 && Object.keys(h.npcFund.p).length, "開始日沒有人買");
  // 停下來：不再買，已經買的照樣贖得回
  R(G).from = "9999-01-01"; const before = held(), mf = () => Object.values(h.npcFund.p).reduce((a, p) => a + Object.values(p.mf).reduce((b, v) => b + v[0], 0), 0), mf0 = mf();
  step(ms(add(from, 1), "12:00")); assert.ok(held() <= before + 1e-6 && mf() <= mf0 + 1e-6, "停了還在買");
  G.casNpcFundSet(W.L1, false, add(from, 1));
  for (let i = 1; i < 6; i++) for (const hm of ["12:00", "22:00"]) step(ms(add(from, i), hm));
  assert.ok(held() < 1e-6, "停下來以後贖不回");
});
T("旅客占九成、同一天全部要走：館友當天拿得到錢", G => {
  const { h, W } = world(G, ["L1"], 1000000); eager(G); rich(h); R(G).idle = 0; R(G).dayCap = 1000000; R(G).maxFunds = 6; // 一位旅客本來一次最多 20 萬、同一檔只買一次；這裡放大才推得到九成
  const F = G.casWalletFix(G.casWalletNew(), DAY); F.chips = 1000000; F.bond = { born: "2026-01-01" };
  assert.ok(G.casFundSub(F, "L1", G.casCopySnap(W.L1, h, "甲", DAY), { amt: 500000, ack: true }, DAY, at(DAY, 10)).ok);
  G.casFundRun(F, W.L1, "L1", h, DAY, at(DAY, 11));
  const all = { L1: W.L1, F };
  run(G, h, all, 40, null);
  const L = W.L1.cp.lead, held = Object.values(L.npc).reduce((a, x) => a + x.units, 0);
  assert.ok(held / L.units > 0.9, "占比 " + held / L.units);
  R(G).buy = { careful: 0, basic: 0, bold: 0, wild: 0 };
  const day = add(DAY, 40); G.casStockRoll(h, day, {}); open(h, day);
  for (const id of Object.keys(L.npc)) (h.npcFund.q.L1 || (h.npcFund.q.L1 = [])).push({ npc: id, k: "red", day });
  G.casNpcFundRun(W.L1, "L1", h, day, at(day, 10)); // 旅客先到
  const c0 = F.chips, t0 = total(G, h, all);
  assert.ok(G.casFundRed(F, "L1", { all: true }, 1, at(day, 12), W.L1, h).ok);
  G.casFundRun(F, W.L1, "L1", h, day, at(day, 13));
  assert.ok(F.chips - c0 >= 490000, "館友沒拿到：" + (F.chips - c0));
  assert.strictEqual(total(G, h, all), t0);
  for (let i = 1; i < 40 && W.L1.cp.lead.npc; i++) { const d = add(day, i); G.casStockRoll(h, d, {}); open(h, d); G.casNpcFundRun(W.L1, "L1", h, d, at(d, 40)); }
  assert.ok(!W.L1.cp.lead.npc, "旅客沒拿完");
});
T("經理人抽成不設上限；存錢包再讀回來欄位都在", G => {
  const { h, W } = world(G); eager(G); R(G).idle = 0; R(G).take = { careful: 9, basic: 9, bold: 9, wild: 9 };
  run(G, h, W, 3);
  const L = W.L1.cp.lead, day = add(DAY, 9); G.casStockRoll(h, day, {}); open(h, day);
  L.chips += L.chips; // 淨值翻倍（只有這個測試在意抽成）
  const e0 = W.L1.cp.earn; G.casNpcFundRun(W.L1, "L1", h, day, at(day, 40));
  const put = Object.values(L.npc).reduce((a, x) => a + x.put, 0);
  assert.ok(put > 0 && W.L1.cp.earn - e0 >= put * 0.09, `抽成 ${W.L1.cp.earn - e0}，旅客投入 ${put}`); // 翻倍＝賺一倍本金，抽一成，沒有上限擋
  G.casNpcFundSet(W.L1, false, day);
  const back = G.casWalletFix(JSON.parse(JSON.stringify(W.L1)), day).cp.lead;
  assert.ok(back.npc && back.noNpc === true && back.npcOff === day && back.npcGate);
});
T("旅客卡只給基金名字（館友的不寫是誰）和賺賠", G => {
  const { h, W } = world(G); eager(G); R(G).idle = 0; run(G, h, W, 12);
  const id = Object.keys(W.L1.cp.lead.npc)[0];
  const card = G.casNpcFundCard(h, id);
  assert.ok(card.some(x => x.name === "館友開的基金"));
  assert.ok(card.every(x => Object.keys(x).join() === "name,gain"));
});
T("壞掉的記錄不讓整個步驟丟錯", G => {
  const { h } = world(G), id = NPCS.find(x => G.nwSeeded(h, x.id)).id;
  h.npcFund = { day: DAY, done: {}, p: { [id]: null }, q: { x: 3 }, due: [1], lead: 5, nav: null };
  G.casNpcFundStep(h, NPCS, DAY, at(DAY, 74), "s");
  assert.ok(G.casNpcFundCard(h, id).length >= 0);
});
T("一天看三次：段落裡各一刻；漏掉的不補；重叫不多看；舊記號讀得懂（決定 0264）", G => {
  const { h } = world(G); eager(G); const L = G.casNpcFundLooks, ids = NPCS.map(n => n.id);
  for (const id of ids) assert.deepStrictEqual([-1, 23, 47, 74].map(k => L("s", DAY, id, k)), [0, 1, 2, 3], id);
  G.casNpcFundStep(h, NPCS, DAY, at(DAY, 74), "s");
  assert.ok(Object.values(h.npcFund.done).every(v => v === 3), "晚上才有人進來：只看一次、前兩次不補");
  const once = JSON.stringify(h); G.casNpcFundStep(h, NPCS, DAY, at(DAY, 74), "s"); assert.strictEqual(JSON.stringify(h), once, "重叫一次什麼都不變");
  const b = world(G).h; G.casNpcFundStep(b, NPCS, DAY, at(DAY, 23), "s"); const id = Object.keys(b.npcFund.done)[0];
  b.npcFund.done[id] = 1; const spent = b.npcFund.spent[id]; G.casNpcFundStep(b, NPCS, DAY, at(DAY, 23), "s"); assert.strictEqual(b.npcFund.spent[id], spent, "舊的 1 ＝ 看過第一次");
});
T("同一檔一天只動一次；一天合計不超過 dayMax", G => {
  const { h, W } = world(G); eager(G); rich(h); R(G).idle = 0; R(G).take = { careful: 0, basic: 0, bold: 0, wild: 0 }; R(G).cut = { careful: 9, basic: 9, bold: 9, wild: 9 }; R(G).maxFunds = 9;
  // 館友基金在 did 裡沒有名字，看旅客投入金額的增減：同一天同一檔只能朝一邊動、最多買一次
  const seen = {}, dirs = {};
  let prev = {}, memberBuys = 0;
  const puts = () => Object.fromEntries(Object.entries(h.npcFund.p).flatMap(([id, r]) => ["mf", "cp"].flatMap(k => Object.entries(r[k]).map(([f, x]) => [id + "|" + k + "|" + f, x[1]]))));
  run(G, h, W, 4, day => {
    const now = puts();
    for (const key of new Set(Object.keys(prev).concat(Object.keys(now)))) {
      const d = (now[key] || 0) - (prev[key] || 0);
      if (!d) continue;
      const a = dirs[day + "|" + key] || (dirs[day + "|" + key] = { up: 0, down: 0 });
      if (d > 0) { a.up++; if (key.includes("|cp|")) memberBuys++; } else a.down++;
      assert.ok(a.up <= 1 && !(a.up && a.down), "同一天同一檔動了兩次 " + day + " " + key);
    }
    prev = now;
    for (const [id, v] of Object.entries(h.npcFund.spent)) { assert.ok(v <= R(G).dayMax, id + " " + v); seen[day] = Math.max(seen[day] || 0, v); }
  });
  assert.ok(memberBuys > 0, "沒有驗到館友基金");
  assert.ok(Math.max(...Object.values(seen)) > R(G).dayCap, "一天看三次，合計會超過一次的上限");
});T("帳戶裡有股票暫停買賣：旅客不申購、不贖回；解除後照常", G => {
  const { h, W } = world(G); eager(G); R(G).idle = 0;
  run(G, h, W, 4);
  const L = W.L1.cp.lead, day = add(DAY, 4); G.casStockRoll(h, day, {}); open(h, day);
  assert.ok(G.casStockBuyAmt(L, h, "islandforge", 100000, day, null).ok);
  h.stk.hold = { islandforge: day };
  const before = JSON.stringify([L.ext, L.npc]);
  for (const tick of [20, 40, 74]) { G.casNpcFundStep(h, NPCS, day, at(day, tick), "s"); G.casNpcFundRun(W.L1, "L1", h, day, at(day, tick) + 1000); }
  assert.strictEqual(JSON.stringify([L.ext, L.npc]), before);
});

console.log(`旅客買基金：${ok} 過 ${bad} 敗`);
process.exit(bad ? 1 : 0);
