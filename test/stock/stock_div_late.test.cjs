// 除權息資料晚到也照給：node test/stock/stock_div_late.test.cjs（npm test 也會跑）
// 領的是除權日開始時的持股。中間有沒有上線、晚幾天都一樣；除權日之後才買的不領。
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load(); G.US_IDS.length = 0; G.NUM.casino.grants = []; G.NUM.casino.stock.direct = false; G.NUM.casino.stock.holdPct = 0; G.NUM.casino.houseLoan.cultureDue = ""; try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 4).join("\n    ")); } };
const ID = "handbrain", DAY = i => new Date(Date.UTC(2026, 10, 16 + i)).toISOString().slice(0, 10);
const RATIOS = [1.05, 1.5, 2, 3, 4, 10, 50];
const fresh = G => { const house = G.casHouseFix(G.casHouseNew(), DAY(0)).house; house.bankroll = 500000000; G.casStockHouseFix(house); const s = { house }; roll(G, s, 0); return s; };
const roll = (G, s, i) => { const H = G.casStockHouseFix(s.house); H.day = DAY(i); H.hist[DAY(i)] = Object.assign({}, H.px); };
const wallet = (G, n) => { const w = G.casWalletFix(G.casWalletNew(), DAY(0)); w.chips = 500000000; G.casStockFix(w); if (n) { w.stk.own[ID] = n; w.stk.cost[ID] = n * 100; } return w; };
const own = w => w.stk.own[ID] || 0;
const split = (i, r) => ({ id: ID, kind: "split", ex: DAY(i), amt: 0, r });
const div = (i, amt) => ({ id: ID, kind: "div", ex: DAY(i), amt, r: 0 });
const got = (n, r) => n + Math.floor(n * (r - 1) + 1e-9);

T("各種倍數、晚 0／1／5 天、中間有上線和沒上線：照除權日開始時的股數配一次", G => {
  for (const r of RATIOS) for (const late of [0, 1, 5]) for (const online of [false, true]) {
    const tag = `r=${r} 晚 ${late} 天 ${online ? "有上線" : "沒上線"}`, s = fresh(G), w = wallet(G, 137);
    G.casStockPegSync(w, s.house);
    for (let i = 1; i <= 1 + late; i++) { roll(G, s, i); if (online && i < 1 + late) G.casStockPegSync(w, s.house); }
    G.casStockSetDiv(s.house, { ev: [split(1, r)] });
    G.casStockPegSync(w, s.house);
    assert.strictEqual(own(w), got(137, r), tag);
    const c = w.chips; G.casStockPegSync(w, s.house); roll(G, s, 2 + late); G.casStockPegSync(w, s.house);
    assert.strictEqual(own(w), got(137, r), tag + "：不重複給"); assert.strictEqual(w.chips, c, tag);
  }
});
T("晚到的現金股利照除權日開始時的股數領；之後賣掉也照領", G => {
  const s = fresh(G), w = wallet(G, 1000);
  G.casStockPegSync(w, s.house);
  roll(G, s, 1); G.casStockPegSync(w, s.house);
  roll(G, s, 2); G.casStockPegSync(w, s.house); w.stk.own[ID] = 10;
  roll(G, s, 6); G.casStockSetDiv(s.house, { ev: [div(1, 2)] });
  const c = w.chips; G.casStockPegSync(w, s.house);
  assert.strictEqual(w.chips - c, 2000 - Math.ceil(2000 * 3011 / 10000));
});
T("除權日之後才買的不領：原本就在玩的錢包、後來才開始的錢包都一樣", G => {
  const s = fresh(G), a = wallet(G, 0);
  G.casStockPegSync(a, s.house);
  roll(G, s, 1); G.casStockPegSync(a, s.house);
  roll(G, s, 2); G.casStockPegSync(a, s.house); a.stk.own[ID] = 100;
  const b = wallet(G, 100); // 這個錢包第一次碰到是除權日之後
  G.casStockPegSync(b, s.house);
  roll(G, s, 5); G.casStockSetDiv(s.house, { ev: [split(1, 2), div(1, 2)] });
  for (const w of [a, b]) { const c = w.chips; G.casStockPegSync(w, s.house); assert.strictEqual(own(w), 100); assert.strictEqual(w.chips, c); }
});
T("改版前的錢包：早就調過價的不補；領過的清單滿了也不會再領一次", G => {
  const s = fresh(G), w = wallet(G, 100);
  roll(G, s, 5); G.casStockSetDiv(s.house, { ev: [split(1, 2)] });
  w.stk.dv = { done: {}, start: {}, last: DAY(4) };
  G.casStockPegSync(w, s.house); assert.strictEqual(own(w), 100, "沒有持股紀錄的：不補");
  const x = wallet(G, 100);
  x.stk.dv = { done: Object.fromEntries(Array.from({ length: 130 }, (_, i) => ["div|a" + i + "|" + DAY(0), 1])), start: { [DAY(0)]: { [ID]: 100 } }, last: DAY(4) };
  G.casStockPegSync(x, s.house); assert.strictEqual(own(x), 100, "清單滿過的：從上次領息那天開始");
});
T("分割晚到，後面還有一次除息：除息照分割後的股數", G => {
  const s = fresh(G), w = wallet(G, 100);
  G.casStockPegSync(w, s.house);
  for (const i of [1, 2, 3]) { roll(G, s, i); G.casStockPegSync(w, s.house); }
  G.casStockSetDiv(s.house, { ev: [split(1, 3), div(3, 2)] });
  roll(G, s, 4); const c = w.chips; G.casStockPegSync(w, s.house);
  assert.strictEqual(own(w), 300);
  assert.strictEqual(w.chips - c, 600 - Math.ceil(600 * 3011 / 10000));
});
T("館友基金帳戶、跟單帳戶：晚到一樣給", G => {
  for (const r of RATIOS) {
    const s = fresh(G), lead = wallet(G, 0);
    lead.bond = Object.assign(lead.bond || {}, { born: "2026-11-01" }); G.casLevFix(lead, DAY(0)); lead.lev.cr.pts = 100;
    assert.ok(G.casCopyLeadPut(lead, 4000000, DAY(0), s.house).ok !== false); G.casCopyLeadSet(lead, true, s.house, DAY(0));
    assert.ok(G.casStockBuy(lead.cp.lead, s.house, ID, 25, DAY(0), null).ok);
    G.casCopyTouch(lead, s.house, DAY(0), null);
    for (const i of [1, 2]) { roll(G, s, i); G.casCopyTouch(lead, s.house, DAY(i), null); }
    roll(G, s, 5); G.casStockSetDiv(s.house, { ev: [split(1, r)] });
    G.casCopyTouch(lead, s.house, DAY(5), null); G.casCopyTouch(lead, s.house, DAY(5), null);
    assert.strictEqual(G.casStockFix(lead.cp.lead).own[ID], got(25, r), "r=" + r);
  }
});
T("館方投資：晚到照除權日開始時的股數配，中間賣掉、換過價都一樣", G => {
  for (const r of RATIOS) for (const late of [0, 1, 5]) {
    const s = fresh(G), I = () => G.casInvestFix(s.house), P = () => I().pool.house;
    I(); P().own[ID] = 200; P().cost[ID] = 20000; delete I().snap; I().dvLast = DAY(0); I();
    const before = s.house.stk.px[ID];
    for (let i = 1; i <= 1 + late; i++) { roll(G, s, i); if (i < 1 + late) I(); }
    if (late > 0) { s.house.stk.px[ID] = before / r; P().own[ID] = 150; }
    I().px = { [ID]: s.house.stk.px[ID] };
    G.casStockSetDiv(s.house, { ev: [split(1, r)] });
    const have = P().own[ID];
    assert.strictEqual(have, (late > 0 ? 150 : 200) + Math.floor(200 * (r - 1) + 1e-9), `r=${r} 晚 ${late} 天`);
    assert.strictEqual(P().own[ID], have, "不重複");
    if (late > 0) assert.ok(Math.abs(I().px[ID] - s.house.stk.px[ID]) < 0.02 || r < 1.2, "新價不再除一次：r=" + r + " " + I().px[ID]);
  }
});
T("來源改了除息日：同壹筆只給壹次；同壹週金額不同的兩筆照給兩次", G => {
  const s = fresh(G), w = wallet(G, 100);
  G.casStockPegSync(w, s.house);
  roll(G, s, 3); G.casStockSetDiv(s.house, { ev: [split(1, 2), div(1, 2)] }); G.casStockPegSync(w, s.house);
  const n = own(w), c = w.chips;
  for (const moved of [[split(2, 2), div(2, 2)], [split(3, 2), div(3, 2)]]) { G.casStockSetDiv(s.house, { ev: moved }); G.casStockPegSync(w, s.house); }
  assert.strictEqual(own(w), n); assert.strictEqual(w.chips, c);
  G.casStockSetDiv(s.house, { ev: [div(1, 2), div(3, 0.5)] }); G.casStockPegSync(w, s.house);
  assert.ok(w.chips > c, "金額不同的那筆照給");
  const I = () => G.casInvestFix(s.house); I().pool.house.own[ID] = 100; I();
  const own2 = I().pool.house.own[ID]; G.casStockSetDiv(s.house, { ev: [split(2, 2)] });
  assert.strictEqual(I().pool.house.own[ID], own2, "館方也不重配");
});
T("晚到的空窗裡買賣過：快照加上實際配到的股數，之後的除息照那個算", G => {
  for (const trade of [50, -100]) {
    const s = fresh(G), w = wallet(G, 100);
    G.casStockPegSync(w, s.house);
    roll(G, s, 1); G.casStockPegSync(w, s.house);
    roll(G, s, 2); G.casStockPegSync(w, s.house); w.stk.own[ID] = 100 + trade; if (!w.stk.own[ID]) delete w.stk.own[ID];
    roll(G, s, 3); G.casStockPegSync(w, s.house);
    G.casStockSetDiv(s.house, { ev: [split(1, 3), div(3, 2)] });
    const c = w.chips; G.casStockPegSync(w, s.house);
    const sh = 100 + trade + 200; // 除息那天開始時實際的股數＋配到的
    assert.strictEqual(own(w), sh, "trade=" + trade);
    assert.strictEqual(w.chips - c, sh * 2 - Math.ceil(sh * 2 * 3011 / 10000), "trade=" + trade);
  }
});
T("除息準時、分割晚到：配到的股數補領股利，只補壹次", G => {
  const s = fresh(G), w = wallet(G, 100);
  G.casStockPegSync(w, s.house);
  roll(G, s, 1); G.casStockPegSync(w, s.house);
  roll(G, s, 3); G.casStockSetDiv(s.house, { ev: [div(3, 2)] });
  const c = w.chips; G.casStockPegSync(w, s.house);
  roll(G, s, 5); G.casStockSetDiv(s.house, { ev: [split(1, 3), div(3, 2)] });
  G.casStockPegSync(w, s.house); G.casStockPegSync(w, s.house);
  assert.strictEqual(own(w), 300);
  assert.strictEqual(w.chips - c, (200 - Math.ceil(200 * 3011 / 10000)) + (400 - Math.ceil(400 * 3011 / 10000)));
});
T("持股紀錄只存變動：存檔小；舊格式照讀；清掉的舊事件不會再領", G => {
  const s = fresh(G), w = wallet(G, 0), ids = G.STOCK_IDS;
  for (const id of ids) w.stk.own[id] = 1234;
  const base = JSON.stringify(w.stk).length;
  for (let i = 0; i < 60; i++) { roll(G, s, i); G.casStockPegSync(w, s.house); w.stk.own[ids[i % ids.length]] += 1; }
  assert.strictEqual(Object.keys(w.stk.dv.start).length, 12, "舊欄位跟以前壹樣 12 天");
  assert.ok(JSON.stringify(w.stk.dv.log).length < 6000, "新欄位 " + JSON.stringify(w.stk.dv.log).length);
  const old = wallet(G, 100);
  old.stk.dv = { done: {}, start: { [DAY(0)]: { [ID]: 100 }, [DAY(1)]: {} }, last: DAY(1) };
  G.casStockFix(old);
  assert.strictEqual(G.stSnapLoad(old.stk.dv)[DAY(1)][ID], undefined, "舊格式裡賣光的那天還是 0");
  const x = wallet(G, 100), t = fresh(G);
  G.casStockPegSync(x, t.house);
  roll(G, t, 1); G.casStockSetDiv(t.house, { ev: [div(1, 2)] }); G.casStockPegSync(x, t.house);
  const c = x.chips; roll(G, t, 60); G.casStockSetDiv(t.house, { ev: [div(1, 2)] }); G.casStockPegSync(x, t.house);
  assert.strictEqual(x.chips, c);
});
T("槓桿和放空的留倉單：來源改了日子，不再收付第二次", G => {
  G.NUM.casino.stockLev.levByCredit = [[0, 5]];
  const s = fresh(G), w = wallet(G, 0), at = i => Date.UTC(2026, 10, 16 + i, 2);
  const src = { now: () => ({ px: s.house.stk.px[ID], idx: 0, open: false, lag: null, stale: false }), path: () => [], close: () => null };
  const open = { now: () => ({ px: s.house.stk.px[ID], idx: 0, open: true, lag: null, stale: false }), path: () => [], close: () => null };
  for (const side of ["long", "short"]) assert.ok(G.casLevOpen(w, s.house, { id: ID, side, lev: 2, qty: 100, hold: true }, DAY(0), at(0), open).ok);
  for (const i of [1, 2, 3]) { roll(G, s, i); G.casLevSweep(w, s.house, DAY(i), at(i), src); }
  G.casStockSetDiv(s.house, { ev: [div(1, 2)] }); G.casLevSweep(w, s.house, DAY(3), at(3), src);
  const state = () => JSON.stringify([w.chips, w.lev.pos.map(p => [p.side, p.entry, p.qty, p.margin])]), one = state();
  G.casStockSetDiv(s.house, { ev: [div(2, 2)] }); roll(G, s, 4); G.casLevSweep(w, s.house, DAY(3), at(3), src);
  assert.strictEqual(w.lev.pos.length, 2);
  assert.strictEqual(state(), one);
});
T("換匯成交後補股數：只加在那天以後的紀錄，每天各加壹次", G => {
  const s = fresh(G), w = wallet(G, 100);
  for (const i of [0, 1, 2, 3]) { roll(G, s, i); G.casStockPegSync(w, s.house); }
  G.stUsLate(w, s.house, w.stk, s.house.stk, ID, 50 * G.ST_FRAC, DAY(1));
  const full = G.stSnapLoad(w.stk.dv);
  assert.deepStrictEqual([0, 1, 2, 3].map(i => full[DAY(i)][ID]), [100, 100, 150, 150]);
});
T("舊欄位照舊格式（部署中、退版時舊程式讀得懂）：換回新程式，歷史還在、舊程式寫的那幾天算數", G => {
  const s = fresh(G), w = wallet(G, 100);
  for (const i of [0, 1, 2]) { roll(G, s, i); G.casStockPegSync(w, s.house); }
  assert.deepStrictEqual(Object.keys(w.stk.dv.start), [DAY(0), DAY(1), DAY(2)]);
  for (const i of [0, 1, 2]) assert.deepStrictEqual(JSON.parse(JSON.stringify(w.stk.dv.start[DAY(i)])), { [ID]: 100 }, "舊欄位每天整份");
  // 舊程式：刪掉 0、往 dv.start 加當天整份、超過 12 天丟掉；不認得 dv.log
  w.stk.dv.start[DAY(3)] = { [ID]: 100 }; w.stk.own[ID] = 130; w.stk.dv.start[DAY(4)] = { [ID]: 130 }; w.stk.dv.last = DAY(4);
  roll(G, s, 5); G.casStockFix(w);
  const full = G.stSnapLoad(w.stk.dv);
  assert.deepStrictEqual([0, 1, 2, 3, 4].map(i => full[DAY(i)][ID]), [100, 100, 100, 100, 130]);
  G.casStockSetDiv(s.house, { ev: [split(2, 2)] }); G.casStockPegSync(w, s.house);
  assert.strictEqual(own(w), 230, "照除權日開始時的股數配壹次");
});
T("第壹次看到的時間：新事件才記，再抓到不改；以前就有的留空", G => {
  const a = div(1, 2), b = div(3, 2), one = G.stDivSeen([a], [a, b], 100);
  assert.strictEqual(one[0].seen, undefined); assert.strictEqual(one[1].seen, 100);
  const two = G.stDivSeen(one, [a, b], 200);
  assert.strictEqual(two[0].seen, undefined); assert.strictEqual(two[1].seen, 100);
  assert.strictEqual(G.stDivSeen(null, [a], 300)[0].seen, 300);
});
T("除息日到分割日之間沒上線、股利又晚到：照分割前的股數發", G => {
  const s = fresh(G), w = wallet(G, 1000);
  G.casStockPegSync(w, s.house);
  roll(G, s, 5); G.casStockSetDiv(s.house, { ev: [split(3, 10)] }); G.casStockPegSync(w, s.house);
  assert.strictEqual(own(w), 10000);
  roll(G, s, 7); G.casStockSetDiv(s.house, { ev: [split(3, 10), div(1, 3)] });
  const c = w.chips; G.casStockPegSync(w, s.house);
  assert.strictEqual(w.chips - c, 3000 - Math.ceil(3000 * 3011 / 10000));
});
// origin/main 的舊讀寫邏輯照抄（持股紀錄、領過清單、股利和配股的股數與現金）
function oldTouch(G, w, house) {
  const S = w.stk, H = house.stk, dv = S.dv, n = v => Math.max(0, Math.floor(+v || 0));
  { const ks = Object.keys(dv.done); if (ks.length > 120) ks.sort().slice(0, ks.length - 120).forEach(k => delete dv.done[k]); }
  for (const d of Object.keys(dv.start)) for (const k of Object.keys(dv.start[d])) if (!(n(dv.start[d][k]) > 0)) delete dv.start[d][k];
  { const ds = Object.keys(dv.start).sort(); ds.slice(0, Math.max(0, ds.length - 12)).forEach(d => delete dv.start[d]); }
  if (!dv.start[H.day]) dv.start[H.day] = Object.assign({}, S.own);
  const days = Object.keys(dv.start).sort(), last = dv.last || H.day;
  dv.last = H.day;
  for (const e of H.div.ev) {
    if (dv.done[e.key] || e.ex > H.day) continue;
    dv.done[e.key] = 1;
    if (e.ex < last) continue;
    const d = days.find(x => x >= e.ex), sh = d ? n(dv.start[d][e.id]) : n(S.own[e.id]);
    if (!(sh > 0)) continue;
    if (e.kind === "div") { const got = Math.floor(G.casStockDivPx(H, e.id, e.amt) * sh); w.chips += got - Math.ceil(got * 3011 / 10000); }
    else { const bonus = Math.floor(sh * (e.r - 1) + 1e-9); if (bonus > 0) S.own[e.id] = n(S.own[e.id]) + bonus; }
  }
}
T("新舊程式輪流（新→舊→新、舊→新→舊→新、每次隨機）：不報錯，不比全用新程式多給", G => {
  let seed = 7; const rnd = m => { seed = (seed * 48271) % 2147483647; return seed % m; };
  for (let run = 0; run < 150; run++) {
    const evs = [split(5 + rnd(30), [2, 3, 10][rnd(3)]), div(5 + rnd(30), 2), div(20 + rnd(20), 1)].map(e => ({ e, arr: e.ex, late: rnd(4) }));
    const day = i => Date.parse(DAY(i)), touch = new Set([0]), trade = {};
    for (let i = 1; i <= 50; i++) { if (rnd(3) === 0) touch.add(i); if (rnd(6) === 0) trade[i] = rnd(3) === 0 ? 0 : 1 + rnd(3) * 250; }
    const a = 8 + rnd(15), b = a + 2 + rnd(10), c = b + 2 + rnd(10), picks = Array.from({ length: 51 }, () => rnd(2));
    const go = isOld => {
      const s = fresh(G), w = wallet(G, 1000);
      for (let i = 0; i <= 50; i++) {
        if (i) roll(G, s, i);
        G.casStockSetDiv(s.house, { ev: evs.filter(x => day(i) >= Date.parse(x.e.ex) + x.late * 86400000).map(x => x.e) });
        if (!touch.has(i)) continue;
        if (isOld(i)) oldTouch(G, w, s.house); else G.casStockPegSync(w, s.house);
        if (i in trade) { if (trade[i]) w.stk.own[ID] = own(w) + trade[i]; else delete w.stk.own[ID]; }
      }
      G.casStockPegSync(w, s.house);
      return w;
    };
    const base = go(() => false);
    const plans = { "新舊新": i => i >= a && i < b, "舊新舊新": i => i < a || (i >= b && i < c), "隨機": i => !!picks[i] };
    for (const [name, p] of Object.entries(plans)) {
      const w = go(p), tag = "第 " + run + " 組 " + name;
      assert.ok(own(w) <= own(base), tag + " 股數 " + own(w) + " > " + own(base));
      assert.ok(w.chips <= base.chips, tag + " 錢多 " + (w.chips - base.chips));
    }
  }
});
T("跟單、基金照淨值算的帳戶：資料晚到（隨機），最後跟準時到差不多，不多給", G => {
  G.NUM.casino.copy.on = true;
  let seed = 23; const rnd = m => { seed = (seed * 48271) % 2147483647; return seed % m; };
  for (let run = 0; run < 60; run++) {
    const r = [2, 3, 10][rnd(3)], sx = 4 + rnd(10), dx = 4 + rnd(14), sl = rnd(6), dl = rnd(6), touch = new Set([0]);
    for (let i = 1; i <= 24; i++) if (rnd(3) === 0) touch.add(i);
    const day = i => Date.parse(DAY(i));
    const go = late => {
      const s = fresh(G), lead = wallet(G, 0), fol = wallet(G, 0);
      for (const w of [lead, fol]) { w.bond = Object.assign(w.bond || {}, { born: "2026-10-01" }); G.casLevFix(w, DAY(0)); w.lev.cr.pts = 100; }
      assert.ok(G.casCopyLeadPut(lead, 40000000, DAY(0), s.house).ok); assert.ok(G.casCopyLeadSet(lead, true, s.house, DAY(0)).ok);
      assert.ok(G.casStockBuy(lead.cp.lead, s.house, ID, 1000, DAY(0), null).ok);
      const snap = d => G.casCopySnap(lead, s.house, "帶單者", d);
      { const r = G.casCopyFollow(fol, "L1", snap(DAY(0)), { amt: 20000000, stop: 0 }, DAY(0)); assert.ok(r.ok, r.reason); }
      G.casCopySync(fol.cp.f.L1, snap(DAY(0)), s.house, DAY(0), null, undefined, fol);
      for (let i = 0; i <= 24; i++) {
        if (i) roll(G, s, i);
        if (i === sx) s.house.stk.px[ID] = Math.round(s.house.stk.px[ID] / r * 100) / 100;
        const ev = [];
        if (i >= sx + (late ? sl : 0)) ev.push(split(sx, r));
        if (i >= dx + (late ? dl : 0)) ev.push(div(dx, 2));
        G.casStockSetDiv(s.house, { ev });
        if (i && (touch.has(i) || i === 24)) for (const w of [lead, fol]) G.casCopyTouch(w, s.house, DAY(i), null);
      }
      return { nav: G.casCopyNav(lead.cp.lead, s.house), fol: G.casCopyEquity(fol.cp.f.L1, s.house), own: G.casStockFix(lead.cp.lead).own[ID], fown: G.casStockFix(fol.cp.f.L1).own[ID] };
    };
    const a = go(false), b = go(true), tag = `第 ${run} 組 r=${r} 分割 ${sx}+${sl} 除息 ${dx}+${dl}`;
    assert.ok(a.fown > 0, tag + " 跟單者有這支");
    for (const k of ["nav", "fol"]) assert.ok(b[k] <= a[k] * 1.001 && b[k] >= a[k] * 0.99, tag + " " + k + " 晚 " + b[k] + " 準時 " + a[k]);
  }
});
console.log(`除權息晚到：${pass} 過、${fail} 沒過`);
process.exit(fail ? 1 : 0);
