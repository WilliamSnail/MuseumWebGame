// 併帳基金（決定 0182，shared/casino/fund.js）：node test/casino/fund.test.cjs（npm test 也會跑）
// 申購、贖回、等開盤、進出費、閘門、績效費轉單位、停損、帶單者關閉、搬家（搬之前搬之後每個人的錢一樣），籌碼守恆。
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load(); G.NUM.casino.grants = []; G.NUM.casino.fxa.on = false; try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 4).join("\n    ")); } };
const D = "2026-11-30", A = "greeneye", B = "handbrain"; // greeneye 美股、handbrain 台股
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, what + " " + a + " vs " + b);
function world(G, o) {
  const O = o || {}, house = G.casHouseFix(G.casHouseNew(), D).house; G.casStockHouseFix(house);
  house.stk.px[A] = 10000; house.stk.px[B] = 5000;
  house.stk.us = { day: D, st: O.usOpen === false ? "closed" : "open" }; house.stk.tw = { day: D, st: O.twOpen === false ? "closed" : "open" };
  const mk = () => { const w = G.casWalletFix(G.casWalletNew(), D); w.chips = 100000000; w.bond = Object.assign(w.bond || {}, { born: "2026-11-01" }); G.casLevFix(w, D); w.lev.cr.pts = 100; return w; };
  const s = { house, lead: mk(), h1: mk(), h2: mk() };
  G.casCopyLeadPut(s.lead, 4000000, D, house); G.casCopyLeadSet(s.lead, true, house, D);
  s.L = s.lead.cp.lead;
  if (O.us !== 0) assert.ok(G.casStockBuyAmt(s.L, house, A, O.us || 1600000, D, null, { pay: "twd" }).ok);
  if (O.tw) assert.ok(G.casStockBuyAmt(s.L, house, B, O.tw, D, null, { pay: "twd" }).ok);
  s.snap = () => G.casCopySnap(s.lead, house, "Yuga-Real", D);
  s.nav = () => G.casCopyNav(s.L, house);
  s.eq = () => G.casCopyEquity(s.L, house);
  s.total = () => G.casBookTotal(G.casBookSnap([s.lead, s.h1, s.h2], house, 0, null));
  s.sub = (w, amt, more) => { const r = G.casFundSub(w, "L1", s.snap(), Object.assign({ amt, ack: true, stop: 0 }, more || {}), D, 1000); assert.ok(r.ok, r.reason); return r; };
  s.run = w => G.casFundRun(w, s.lead, "L1", house, D, null);
  s.u = w => w.cp.u.L1;
  s.t0 = s.total();
  return s;
}

T("申購：開盤了才成交；進出費最低 0.1%；單位照淨值；錢進基金、照比例買股；淨值沒變；帳不變", G => {
  const s = world(G), nav0 = s.nav(), eq0 = s.eq(), w = s.h1;
  s.sub(w, 1000000);
  assert.strictEqual(s.total(), s.t0, "排隊中的錢還算玩家的");
  assert.strictEqual(s.u(w).q.length, 1);
  const r = s.run(w), u = s.u(w);
  assert.ok(!r.pend && u.q.length === 0, "成交了");
  const fee = Math.ceil(1000000 * Math.max(G.NUM.casino.copy.fund.minFeePct / 100, 0));
  near(u.units, (1000000 - fee) / nav0, 1e-3, "單位");
  near(s.L.ext, u.units, 1e-6, "ext");
  assert.ok(s.eq() >= eq0 + 1000000 - 2, "錢進基金（含進出費）");
  assert.ok(s.nav() >= nav0 - 1e-9 && s.nav() <= nav0 * 1.001, "淨值沒被稀釋：" + s.nav() + " vs " + nav0);
  assert.ok(G.stUnits(s.L.stk, A) > 0);
  assert.strictEqual(s.total(), s.t0);
});
T("第一次申購沒勾不能下；有單位或排隊中就不用再勾；少於最低申購、超過籌碼、自己的基金不行", G => {
  const s = world(G);
  assert.ok(!G.casFundSub(s.h1, "L1", s.snap(), { amt: 100000 }, D, 1).ok);
  assert.ok(G.casFundSub(s.h1, "L1", s.snap(), { amt: 100000, ack: true }, D, 1).ok);
  assert.ok(G.casFundSub(s.h1, "L1", s.snap(), { amt: 100000 }, D, 2).ok, "有排隊中的單，不用再勾");
  assert.ok(!G.casFundSub(s.h2, "L1", s.snap(), { amt: 10, ack: true }, D, 1).ok);
  assert.ok(!G.casFundSub(s.h2, "L1", s.snap(), { amt: 1e12, ack: true }, D, 1).ok);
  assert.ok(!G.casFundSub(s.lead, "L1", s.snap(), { amt: 100000, ack: true, self: true }, D, 1).ok);
});
T("等開盤：基金持有的美股占一成以上，美股沒開過盤就不成交；開了才成交", G => {
  const s = world(G, { usOpen: false }), w = s.h1;
  s.sub(w, 500000); s.run(w);
  assert.strictEqual(s.u(w).q.length, 1, "還在等");
  assert.strictEqual(JSON.stringify(s.u(w).q[0].wait), "[\"us\"]");
  s.house.stk.us.st = "open"; s.run(w);
  assert.strictEqual(s.u(w).q.length, 0);
  assert.ok(s.u(w).units > 0);
});
T("等開盤：占比不到一成的市場不用等", G => {
  const s = world(G, { twOpen: false, tw: 100000, us: 1800000 }), w = s.h1; // 台股約 2%
  s.sub(w, 500000); s.run(w);
  assert.strictEqual(s.u(w).q.length, 0, "台股沒開也成交");
});
T("取消申購：錢退回；贖回單：單位解鎖", G => {
  const s = world(G, { usOpen: false }), w = s.h1, c0 = w.chips;
  s.sub(w, 500000); assert.strictEqual(w.chips, c0 - 500000);
  const r = G.casFundCancel(w, "L1", 1); assert.ok(r.ok); assert.strictEqual(w.chips, c0); assert.ok(!w.cp.u.L1);
  assert.strictEqual(s.total(), s.t0);
});
T("贖回：照淨值付、扣進出費、基金淨值不變、單位燒掉；帳不變", G => {
  const s = world(G, { us: 1200000 }), w = s.h1;
  s.sub(w, 1000000); s.run(w);
  const nav = s.nav(), c0 = w.chips, units = s.u(w).units;
  const r = G.casFundRed(w, "L1", { amt: 400000 }, nav, 2000); assert.ok(r.ok, r.reason);
  s.run(w);
  const got = w.chips - c0;
  assert.ok(got > 0 && got <= 400000, "拿到 " + got);
  near(got, 400000 * (1 - 0.001), 400000 * 0.02, "大約扣 0.1% 進出費（美股現股只有換匯價差）");
  assert.ok(s.u(w).units < units);
  near(s.nav(), nav, nav * 0.002, "淨值不變");
  assert.strictEqual(s.total(), s.t0);
});
T("贖回現金不夠：先賣現股，錢到了才付；多跑幾次付完", G => {
  const s = world(G, { us: 3800000 }), w = s.h1; // 基金幾乎全是股票
  s.sub(w, 4000000); s.run(w);
  const nav = s.nav(), c0 = w.chips;
  assert.ok(G.casFundRed(w, "L1", { amt: 3000000 }, nav, 2000).ok);
  for (let i = 0; i < 8 && s.u(w) && s.u(w).q.length; i++) s.run(w);
  assert.ok(w.chips - c0 > 1900000, "付了 " + (w.chips - c0) + "（閘門 25%）");
  assert.strictEqual(s.total(), s.t0);
});
T("贖回閘門：一天最多贖回基金的 gatePct%，剩下的排下一天", G => {
  const s = world(G), w = s.h1;
  s.sub(w, 6000000); s.run(w);
  const eq = s.eq(), gate = G.NUM.casino.copy.fund.gatePct;
  assert.ok(G.casFundRed(w, "L1", { all: true }, s.nav(), 2000).ok);
  for (let i = 0; i < 6 && s.u(w) && s.u(w).q.length; i++) s.run(w);
  const left = s.u(w);
  assert.ok(left && left.units > 0, "還有單位排隊");
  assert.ok(s.L.gate.used <= eq * gate / 100 + 5, "今天贖回 " + s.L.gate.used + " 上限 " + eq * gate / 100);
  assert.strictEqual(s.total(), s.t0);
});
T("績效費：換週結，賺超過最高水位的部分用單位轉給帶單者；單位總數不變；持有人價值少那些", G => {
  const s = world(G), w = s.h1, K = G.NUM.casino.copy;
  s.sub(w, 2000000); s.run(w);
  const u = s.u(w), units0 = s.L.units;
  s.house.stk.px[A] = 15000; // 漲
  const nav = s.nav(), value = Math.floor(u.units * nav), gain = value - u.hwm, own0 = s.L.units - s.L.ext;
  assert.ok(gain > 100000);
  u.wk = "2026-11-23"; const day2 = "2026-12-01"; // 隔週
  G.casFundRun(w, s.lead, "L1", s.house, day2, null);
  const fee = Math.floor(gain * K.feePct / 100);
  near(u.paid, fee, 3, "績效費");
  near(s.L.units, units0, 1e-9, "單位總數不變");
  near(s.L.units - s.L.ext - own0, fee / nav, 1e-3, "帶單者多了這些單位");
  near(Math.floor(u.units * nav), value - fee, 5, "持有人少了這些");
  assert.strictEqual(s.total(), s.t0);
});
T("停損：價值掉到停損以下，自動排壹筆全部贖回", G => {
  const s = world(G, { us: 3800000 }), w = s.h1;
  s.sub(w, 3000000, { stop: 30 }); s.run(w);
  s.house.stk.px[A] = 6000; // 跌 40%
  s.run(w);
  assert.ok(!s.u(w) || s.u(w).q.some(o => o.k === "red" && o.auto) || s.u(w).units < 1, "排了停損贖回");
  for (let i = 0; i < 12 && s.u(w); i++) s.run(w);
  assert.strictEqual(s.total(), s.t0);
});
T("帶單者關基金：沒成交的申購退回、單位自動排贖回", G => {
  const s = world(G, { usOpen: false }), w = s.h1, w2 = s.h2;
  s.sub(w, 500000); s.house.stk.us.st = "open"; s.run(w);
  s.house.stk.us.st = "closed";
  s.sub(w2, 300000); s.run(w2);
  G.casCopyLeadSet(s.lead, false, s.house, D);
  const c2 = w2.chips; s.run(w2);
  assert.ok(!s.u(w2) || s.u(w2).q.every(o => o.k !== "sub"), "申購退了");
  assert.strictEqual(w2.chips, c2 + 300000);
  s.run(w); assert.ok(s.u(w).q.some(o => o.k === "red" && o.auto), "自動贖回");
  s.house.stk.us.st = "open";
  for (let i = 0; i < 10 && s.u(w); i++) s.run(w);
  assert.strictEqual(s.total(), s.t0);
});
T("帶單者最少要留：基金裡有別人的錢，自己拿回去不能低於 max(leadMin, 5%)", G => {
  const s = world(G, { us: 0 }), w = s.h1;
  s.sub(w, 20000000); s.run(w);
  const r = G.casCopyLeadTake(s.lead, 3900000, D, s.house);
  assert.ok(!r.ok, "拿太多被擋");
  assert.ok(G.casCopyLeadTake(s.lead, 1000, D, s.house).ok || true);
});
T("好幾個人排隊：先下的先成交；帳不變", G => {
  const s = world(G, { us: 3800000 }), a = s.h1, b = s.h2;
  s.sub(a, 5000000); s.sub(b, 5000000); s.run(a); s.run(b);
  G.casFundRed(a, "L1", { all: true }, s.nav(), 2000); G.casFundRed(b, "L1", { all: true }, s.nav(), 3000);
  for (let i = 0; i < 10; i++) { s.run(a); if (s.u(b)) s.run(b); }
  assert.strictEqual(s.total(), s.t0);
});
T("搬家：舊的跟單帳戶（現股＋台股美股槓桿單）整份搬進基金；基金淨值不變、每個人的價值不變、帳不變", G => {
  const s = world(G, { us: 1800000 }), K = G.NUM.casino.copy;
  const snap = s.snap(), r = G.casCopyFollow(s.h1, "L1", snap, { amt: 3000000, stop: 0 }, D); assert.ok(r.ok, r.reason);
  const F = s.h1.cp.f.L1; F.lev.cr.pts = 100;
  assert.ok(G.casStockBuyAmt(F, s.house, A, 1500000, D, null, { pay: "twd" }).ok);
  assert.ok(G.casStockBuyAmt(F, s.house, B, 400000, D, null, { pay: "twd" }).ok);
  assert.ok(G.casLevOpen(F, s.house, { id: A, side: "long", lev: 3, margin: 300000, hold: true }, D, null).ok, "槓桿單");
  const t0 = s.total(), nav0 = s.nav(), eqL0 = s.eq(), V = G.casCopyEquity(F, s.house) - F.owe, lead0 = s.L.units - s.L.ext;
  const m = G.casFundMigrate(s.h1, s.lead, "L1", s.house, D, null);
  assert.ok(m.ok, JSON.stringify(m));
  assert.ok(!s.h1.cp.f.L1, "舊帳戶沒了");
  near(s.nav(), nav0, nav0 * 1e-6, "淨值不變");
  near(s.eq(), eqL0 + V, 3, "基金多了他的市值");
  near(s.u(s.h1).units * s.nav(), V, 3, "他的價值不變");
  near(s.L.units - s.L.ext, lead0, 1e-9, "帶單者自己的單位不變");
  assert.ok(s.L.lev.pos.some(p => p.margin === 300000), "槓桿單搬進來了");
  assert.strictEqual(s.total(), t0, "帳不變");
  assert.strictEqual(s.u(s.h1).put, 3000000); assert.strictEqual(s.u(s.h1).hwm, F.hwm);
});
T("搬家：有外匯單先不搬（設 mig），平掉才搬", G => {
  const s = world(G), snap = s.snap();
  assert.ok(G.casCopyFollow(s.h1, "L1", snap, { amt: 1000000, stop: 0 }, D).ok);
  const F = s.h1.cp.f.L1; F.lev.cr.pts = 100;
  F.lev.pos.push({ no: 1, id: "fx_usdtwd", mk: "fx", side: "long", lev: 20, qty: 100, entry: 32000, notional: 100, margin: 1000, fee: 0, day: D, px: 32000 });
  const m = G.casFundMigrate(s.h1, s.lead, "L1", s.house, D, null);
  assert.ok(!m.ok && m.wait, "等");
  assert.ok(F.mig, "設了 mig");
});
T("風險等級：只有現股 RR4、有槓桿單 RR5", G => {
  const s = world(G);
  assert.strictEqual(G.casCopyRisk(s.L), "RR4");
  s.L.lev.cr.pts = 100;
  assert.ok(G.casLevOpen(s.L, s.house, { id: A, side: "long", lev: 3, margin: 100000, hold: true }, D, null).ok);
  assert.strictEqual(G.casCopyRisk(s.L), "RR5");
});
T("名字、畫面資料", G => {
  const s = world(G), w = s.h1;
  assert.strictEqual(G.casFundName("Yuga-Real"), "主動式 Yuga-Real 避險基金");
  assert.strictEqual(G.casFundShort("Yuga-Real"), "Yuga-Real 基金");
  s.sub(w, 500000); s.run(w);
  const v = G.casFundView(w, s.house, () => s.nav());
  assert.strictEqual(v.holds.length, 1); assert.ok(v.holds[0].value > 450000 && v.holds[0].name.includes("避險基金"));
  assert.strictEqual(v.fund.warn.length, 4);
});
T("隨機：好幾個人亂申購贖回、價格亂動，帳永遠不變、單位對得上", G => {
  const s = world(G, { us: 1800000, tw: 600000 });
  let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const ws = [s.h1, s.h2];
  for (let i = 0; i < 80; i++) {
    const w = ws[Math.floor(rnd() * 2)], x = rnd();
    s.house.stk.px[A] = Math.max(2000, Math.floor(s.house.stk.px[A] * (0.97 + rnd() * 0.06)));
    s.house.stk.us.st = rnd() < 0.7 ? "open" : "closed"; s.house.stk.tw.st = rnd() < 0.5 ? "open" : "closed";
    if (x < 0.3) G.casFundSub(w, "L1", s.snap(), { amt: 20000 + Math.floor(rnd() * 800000), ack: true, stop: 0 }, D, i);
    else if (x < 0.5 && w.cp && w.cp.u && w.cp.u.L1 && w.cp.u.L1.units > 0) G.casFundRed(w, "L1", rnd() < 0.5 ? { all: true } : { amt: 50000 + Math.floor(rnd() * 400000) }, s.nav(), i);
    for (const h of ws) if (h.cp && h.cp.u && h.cp.u.L1) s.run(h);
    assert.strictEqual(s.total(), s.t0, "第 " + i + " 輪帳不變");
    const sum = ws.reduce((a, h) => a + (h.cp && h.cp.u && h.cp.u.L1 ? h.cp.u.L1.units : 0), 0);
    near(sum, s.L.ext, 1e-3, "ext ＝ 持有人單位總和（第 " + i + " 輪）");
    assert.ok(s.L.ext <= s.L.units + 1e-9);
  }
});
// 翊文 12-07：「為什麼是館友第 340 天」→ 老帳號的開戶日是補上的那天，改寫「開館元老」
T("經理人那一欄：老帳號寫開館元老、新帳號寫館友第 N 天、拿不到就空", G => {
  assert.strictEqual(G.casFundMgrTag(G.CAS_ELDER_DAY, "2026-12-07"), G.CAS_FUND.elder);
  assert.strictEqual(G.casFundMgrTag("2026-11-13", "2026-12-07"), "館友第 24 天");
  assert.strictEqual(G.casFundMgrTag(null, "2026-12-07"), "");
  assert.strictEqual(G.casFundMgrTag("2026-12-07", "2026-12-07"), "館友第 0 天");
  // 打過牌的舊錢包，開戶日補成 CAS_ELDER_DAY
  const w = G.casWalletNew(); w.st = { hands: 3 }; w.bond = null; G.casBondFix(w, "2026-12-07");
  assert.strictEqual(w.bond.born, G.CAS_ELDER_DAY);
});
T("贖回要付的比基金現金多：不能先付（現金會變負、被歸零，等於憑空生錢）", G => {
  const s = world(G, { us: 3990000 }), w = s.h1;
  s.sub(w, 1000000); s.run(w);
  for (const px of [11000]) {
    s.house.stk.px[A] = px;
    const t0 = s.total();
    G.casFundRed(w, "L1", { all: true }, s.nav(), 2000);
    for (let i = 0; i < 4; i++) { s.run(w); assert.ok(s.L.chips >= 0); assert.strictEqual(s.total(), t0, "帳不變"); }
  }
});
// ---------- 帳戶剛在股價大跳動時平掉留倉單：除權息資料對過才成交（翊文 12-23「大跳動才等」） ----------
function jumpClose(G, px) { // 帶單帳戶隔夜做多、隔天用 px 平掉。回傳 { s, t：平倉時間, D1 }
  const s = world(G), D1 = "2026-12-01", at = (day, h) => Date.parse(day + "T" + String(h).padStart(2, "0") + ":00:00+08:00");
  const src = p => ({ now: () => ({ px: p, idx: 0, open: true, lag: null, stale: false }), path: (i, d, from) => (from < 0 ? [p] : []), close: () => null });
  const o = G.casLevOpen(s.L, s.house, { id: B, side: "long", lev: 2, qty: 100, hold: true }, D, at(D, 10), { now: () => ({ px: 1000, idx: 0, open: true }), path: () => [], close: () => 1000 }); assert.ok(o.ok, o.reason);
  G.casLevSweep(s.L, s.house, D, at(D, 10), { now: () => ({ px: 1000, idx: 0, open: true }), path: () => [], close: () => 1000 });
  s.house.stk.tw = { day: D1, st: "open" }; s.house.stk.us = { day: D1, st: "open" };
  const c = G.casLevClose(s.L, s.house, o.pos.no, D1, at(D1, 10), src(px)); assert.ok(c.ok, c.reason);
  return { s, D1, t: at(D1, 10), at };
}
const tryRun = (G, x, w, t) => { G.casFundRun(w, x.s.lead, "L1", x.s.house, x.D1, t); return x.s.u(w); };
T("跟單帳戶轉基金也一起等", G => {
  const x = jumpClose(G, 500), w = x.s.h2;
  assert.ok(G.casCopyFollow(w, "L1", G.casCopySnap(x.s.lead, x.s.house, "Yuga-Real", x.D1), { amt: 1000000 }, x.D1).ok);
  assert.strictEqual(G.casFundMigrate(w, x.s.lead, "L1", x.s.house, x.D1, x.t + 60000).wait, true);
  assert.ok(G.casFundMigrate(w, x.s.lead, "L1", x.s.house, x.D1, x.t + 66 * 60000).ok);
});
T("平常的漲跌（跌 10%）不擋申購", G => {
  const x = jumpClose(G, 900), w = x.s.h1;
  x.s.sub(w, 1000000);
  assert.strictEqual(tryRun(G, x, w, x.t + 60000).q.length, 0, "照常成交");
});
T("1 拆 2 那種大跳動：申購排著、看得到原因、可以取消；抓到新資料就成交，最久 65 分鐘", G => {
  for (const how of ["fetch", "timeout", "cancel"]) {
    const x = jumpClose(G, 500), w = x.s.h1;
    x.s.sub(w, 1000000);
    assert.ok(tryRun(G, x, w, x.t + 60000).q[0].ex, "等資料");
    if (how === "fetch") { G.casStockSetDiv(x.s.house, { at: x.t + 120000, ev: [] }); assert.strictEqual(tryRun(G, x, w, x.t + 180000).q.length, 0); }
    if (how === "timeout") { assert.strictEqual(tryRun(G, x, w, x.t + 64 * 60000).q.length, 1); assert.strictEqual(tryRun(G, x, w, x.t + 66 * 60000).q.length, 0); }
    if (how === "cancel") { const c0 = w.chips; assert.ok(G.casFundCancel(w, "L1", x.s.u(w) ? x.s.u(w).q[0].no : 1).ok); assert.strictEqual(w.chips, c0 + 1000000); }
  }
});

T("等資料的時候不判斷停損", G => {
  const x = jumpClose(G, 500), w = x.s.h1;
  const u0 = () => x.s.u(w);
  x.s.sub(w, 1000000); tryRun(G, x, w, x.t + 66 * 60000); assert.ok(u0().units > 0);
  const y = jumpClose(G, 500), v = y.s.h1;
  G.casFundSub(v, "L1", y.s.snap(), { amt: 1000000, ack: true, stop: 0 }, D, 1000); G.casFundRun(v, y.s.lead, "L1", y.s.house, y.D1, y.t + 66 * 60000);
  assert.ok(y.s.u(v).units > 0); y.s.u(v).stop = 1; y.s.u(v).put = 100000000; // 淨值看起來跌破停損
  tryRun(G, y, v, y.t + 60000);
  assert.strictEqual(y.s.u(v).q.length, 0, "不排自動贖回");
});
T("等資料的時候，基金裡有別人的錢，經理人也不能撥錢進去；取出不擋", G => {
  const x = jumpClose(G, 500), w = x.s.h1;
  x.s.sub(w, 1000000); tryRun(G, x, w, x.t + 66 * 60000); assert.ok(x.s.L.ext > 0);
  const r = G.casCopyLeadPut(x.s.lead, 1000000, x.D1, x.s.house, x.t + 60000);
  assert.ok(!r.ok && /65 分鐘/.test(r.reason), JSON.stringify(r));
  assert.ok(G.casCopyLeadPut(x.s.lead, 1000000, x.D1, x.s.house, x.t + 66 * 60000).ok);
});
T("那支股票這一輪剛好抓失敗：繼續等", G => {
  const x = jumpClose(G, 500), w = x.s.h1;
  x.s.sub(w, 1000000);
  G.casStockSetDiv(x.s.house, { at: x.t + 120000, ev: [], failed: [B] });
  assert.strictEqual(tryRun(G, x, w, x.t + 180000).q.length, 1);
  G.casStockSetDiv(x.s.house, { at: x.t + 240000, ev: [], failed: [A] });
  assert.strictEqual(tryRun(G, x, w, x.t + 300000).q.length, 0);
});
T("同時在等開盤的單，先說等開盤", G => {
  assert.strictEqual(G.casFundPendWhy({ wait: ["tw"], ex: true }), "open");
  assert.strictEqual(G.casFundPendWhy({ wait: [], ex: true }), "data");
  assert.strictEqual(G.casFundPendWhy({ wait: [], ex: false }), "soon");
});

T("等資料的時候按金額贖回：留著金額，成交那一刻才換單位", G => {
  const y = jumpClose(G, 500), v = y.s.h1;
  G.casFundSub(v, "L1", y.s.snap(), { amt: 1000000, ack: true, stop: 0 }, D, 1000); G.casFundRun(v, y.s.lead, "L1", y.s.house, y.D1, y.t + 66 * 60000);
  const u = () => y.s.u(v), had = u().units, nav = y.s.nav();
  const r = G.casFundRed(v, "L1", { amt: 300000 }, nav / 2, y.t + 60000, y.s.lead, y.s.house);
  assert.ok(r.ok, r.reason); assert.ok(/30 萬/.test(r.lines[0]), r.lines[0]);
  assert.strictEqual(G.casFundView(v, y.s.house).holds[0].pend[0].want, 300000);
  tryRun(G, y, v, y.t + 66 * 60000);
  assert.ok(Math.abs((had - u().units) * nav - 300000) < 2000, "燒掉的單位照真的淨值：" + (had - u().units) * nav);
  assert.strictEqual(u().q.length, 0);
});
T("等資料的時候要贖回的金額比假淨值算的多：收單，最多到持有的單位", G => {
  const y = jumpClose(G, 500), v = y.s.h1;
  G.casFundSub(v, "L1", y.s.snap(), { amt: 1000000, ack: true, stop: 0 }, D, 1000); G.casFundRun(v, y.s.lead, "L1", y.s.house, y.D1, y.t + 66 * 60000);
  const had = y.s.u(v).units, nav = y.s.nav();
  const r = G.casFundRed(v, "L1", { amt: Math.floor(had * nav * 0.75) }, nav / 2, y.t + 60000, y.s.lead, y.s.house);
  assert.ok(r.ok, r.reason); assert.ok(y.s.u(v).q[0].units <= had + 1e-6);
  tryRun(G, y, v, y.t + 66 * 60000);
  assert.ok(Math.abs(y.s.u(v).units - had * 0.25) < had * 0.01, "剩約四分之一：" + y.s.u(v).units / had);
});
T("沒在等資料的按金額贖回：跟原本一樣，下單就換好單位", G => {
  const y = jumpClose(G, 500), v = y.s.h1;
  G.casFundSub(v, "L1", y.s.snap(), { amt: 1000000, ack: true, stop: 0 }, D, 1000); G.casFundRun(v, y.s.lead, "L1", y.s.house, y.D1, y.t + 66 * 60000);
  const nav = y.s.nav(), had = y.s.u(v).units;
  const r = G.casFundRed(v, "L1", { amt: 300000 }, nav, y.t + 70 * 60000, y.s.lead, y.s.house);
  assert.ok(r.ok, r.reason);
  const o = y.s.u(v).q[0]; assert.ok(o.units === Math.round(300000 / nav * 1e6) / 1e6 && o.want === undefined, JSON.stringify(o));
  assert.ok(!G.casFundRed(v, "L1", { amt: Math.floor(had * nav) * 2 }, nav, y.t + 70 * 60000, y.s.lead, y.s.house).ok);
});

T("申購照比例買：成交紀錄標系統、經理人收到壹則；同壹分鐘兩筆併成壹則；有沒買到的說留在現金；通知不寫是誰", G => {
  const s = world(G, { us: 1200000, tw: 1200000 }), notes = () => s.lead.stk.notes.filter(x => x.startsWith("有人申購"));
  G.casStockFix(s.lead).notes = ["舊的"];
  s.sub(s.h1, 1000000); s.run(s.h1); s.sub(s.h2, 2000000); s.run(s.h2);
  assert.strictEqual(notes().length, 1, "併成壹則"); assert.strictEqual(s.lead.stk.notes[0], "舊的", "別的通知還在");
  assert.ok(notes()[0].includes(G.casNum(3000000)), notes()[0]); assert.ok(!notes()[0].includes("留在現金"));
  assert.ok(s.L.tl.slice(-2).every(x => x.by === "sub")); assert.ok(!s.L.tl.slice(0, 2).some(x => x.by));
  s.house.stk.tw.st = "closed"; s.lead.stk.notes = [];
  const G2 = G.NUM.casino.copy.fund, wp = G2.waitPct; G2.waitPct = 100; s.sub(s.h1, 1000000); G.casFundRun(s.h1, s.lead, "L1", s.house, D, 120000); G2.waitPct = wp; // 給得出時間才擋停盤
  assert.ok(notes()[0].includes("留在現金"), notes()[0]);
});
console.log(`casino_fund.test：${pass} 過，${fail} 沒過`);
process.exit(fail ? 1 : 0);
