// 拍賣公開喊價（決定 0230）的數字：node test/sim/casino/sim_art_cry.cjs（約 20 秒）
// 走真的 casAucOpenHouse／casAucList／casAucBid／casAucNpcCry／casAucSettle，旅客名單讀 content/npc。館友怎麼喊是假設的：
//   每人心裡有一個價（館方價的 0.9～1.5 倍）；三天裡一天上來看兩次，看到不是自己最高、下一口還在心裡的價以內就喊一口；
//   收標那晚有人在線上（nightPct%），被超過 0.5～4 分鐘內回喊；不在的人就不會回。
// 看四件事：一、一口加多少；二、最後幾分鐘算、最多延多久；三、旅客來不來、贏多少；四、兩個帳號互相抬價會不會賺。
"use strict";
const fs = require("fs"), path = require("path");
const { load } = require("../../load_shared.cjs");

const DIR = path.join(__dirname, "..", "..", "..", "content", "npc");
const NPCS = fs.readdirSync(DIR).filter(f => f.endsWith(".json")).map(f => JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")));
const DAY = "2027-01-04", MIN = 60000, HOUR = 60 * MIN;
const pct = (a, b) => (b ? (a / b * 100).toFixed(1) : "0.0") + "%", avg = l => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0);

const G = load(), N = G.NUM, C = N.auction, BASE = Object.assign({}, C);
N.art.walkSd = 0; N.art.hoaxPct = 0; N.art.holdMax = 1e6; C.minAge = 0;
const reset = o => Object.assign(C, BASE, { minAge: 0 }, o || {});
const rich = () => { const w = G.casWalletFix(G.casWalletNew(), DAY); w.chips = 1e10; return w; };
function world(n) {
  const house = G.casHouseFix(G.casHouseNew(), DAY).house; house.world = 1e11; house.bankroll = 1e9; G.casArtHouse(house);
  return { house, doc: G.casAucDocFix({}), wallets: Object.fromEntries(Array.from({ length: n }, (_, i) => ["u" + i, rich()])), saves: Object.fromEntries(Array.from({ length: n }, (_, i) => ["u" + i, {}])) };
}
const total = W => G.casBookTotal(G.casBookSnap(Object.values(W.wallets), W.house, 0, null));
const lotHouse = (W, tier, k) => { G.casAucOpenHouse(W.doc, [{ id: "sim/" + k, date: DAY, tier, title: "模擬" }], DAY, Date.parse(DAY + "T01:00:00Z"), W.house); return W.doc.open[0]; };
const lotPlayer = (W, tier, k, reservePct, seller = "s") => {
  W.wallets[seller] = W.wallets[seller] || rich(); W.saves[seller] = { art: { own: { ["sim/" + k]: { tier, date: DAY, d: DAY, paid: 1, title: "模擬" } } } }; W.house.art.own["sim/" + k] = 1;
  const R = G.casAucRange(W.saves[seller].art.own["sim/" + k], "sim/" + k, DAY, W.house), res = Math.min(R.hi, Math.max(R.lo, Math.round(R.cur * reservePct / 100 / C.unit) * C.unit));
  const r = G.casAucList(W.doc, W.wallets[seller], W.saves[seller], seller, W.house, "sim/" + k, res, DAY, Date.parse(DAY + "T04:00:00Z")); if (!r.ok) throw new Error(r.reason);
  return W.doc.open[0];
};
const cry = (W, a, u, amt, t, npc, secret) => { const top = a.top && a.top.u && a.top.u !== u ? W.wallets[a.top.u] : null; return G.casAucBid(W.doc, W.wallets[u], W.saves[u], u, a.id, amt, DAY, t, { name: u, pub: true, prevWallet: top, npcList: npc, secret, house: W.house }); };
const look = (W, a, t, npc, secret) => { if (npc) G.casAucNpcCry(W.doc, a, W.house, { npcList: npc, secret, day: DAY, nowMs: t }, a.top && a.top.u ? W.wallets[a.top.u] : null); };
const settle = (W, a) => G.casAucSettle(W.doc, a.id, { house: W.house, wallets: W.wallets, saves: W.saves, day: "2027-01-07", nowMs: a.closeAt + 1 });

// 一場：n 位館友想要。jump：不在線上的人一次喊到心裡的價的幾成（0＝都只喊最少的一口）
function lot(rnd, k, n, mk, npc, nightPct, jump) {
  const W = world(n), a = mk(W, k), s0 = total(W), secret = "sim" + k;
  const ps = Array.from({ length: n }, (_, i) => ({ u: "u" + i, v: a.ref * (0.9 + 0.6 * rnd()), night: rnd() * 100 < nightPct, cries: 0 }));
  const act = (p, t) => { if (a.top && a.top.u === p.u) return false; const next = G.casAucNext(a); if (next > p.v || (a.ceil > 0 && (next > a.ceil || (a.top && a.top.amt >= a.ceil)))) return false; const big = !p.night && jump ? Math.floor(p.v * jump / C.unit) * C.unit : 0, r = cry(W, a, p.u, Math.min(a.ceil || Infinity, Math.max(next, big)), t, npc, secret); if (!r.ok) throw new Error(r.reason); p.cries++; return true; };
  const visits = []; for (const p of ps) for (let d = 0; d < 3; d++) for (let j = 0; j < 2; j++) visits.push([a.base - (3 - d) * 24 * HOUR + rnd() * 23.5 * HOUR, p]);
  for (let h = 1; h < 72; h++) visits.push([a.base - h * HOUR, null]); // 每小時的排程
  visits.sort((x, y) => x[0] - y[0]);
  for (const [t, p] of visits) { look(W, a, t, npc, secret); if (p) for (let i = 0; i < 6 && act(p, t); i++) if (a.top.u === p.u) break; }
  // 最後十五分鐘：在線上的人輪流回喊，直到沒人要喊或時間到
  let t = a.base - 15 * MIN; const on = ps.filter(p => p.night);
  while (t < a.closeAt) { const can = on.filter(p => (!a.top || a.top.u !== p.u) && G.casAucNext(a) <= p.v); if (!can.length) break; t += (0.5 + 3.5 * rnd()) * MIN; if (t >= a.closeAt) break; if (!act(can[Math.floor(rnd() * can.length)], t)) break; }
  const late = (a.closeAt - a.base) / MIN, open = on.some(p => (!a.top || a.top.u !== p.u) && G.casAucNext(a) <= p.v && !(a.ceil > 0 && a.top && a.top.amt >= a.ceil)), r = settle(W, a);
  if (total(W) !== s0) throw new Error("錢不守恆");
  const best = ps.filter(p => p.v >= a.reserve).sort((x, y) => y.v - x.v)[0], second = ps.map(p => p.v).sort((x, y) => y - x)[1] || 0;
  return { sold: r.sold, npc: !!r.npc, price: r.sold ? r.price / a.ref : 0, best: !!best && r.winner === best.u, had: !!best, cries: ps.reduce((s, p) => s + p.cries, 0), late, cut: open, fair: Math.max(a.reserve, second) / a.ref, bestAway: !!best && !best.night };
}
function many(T, n, mk, npc, nightPct, jump) { const rnd = G.mulberry32(G.hashStr("cry|" + n + nightPct + jump)), out = []; for (let k = 0; k < T; k++) out.push(lot(rnd, k, n, mk, npc, nightPct, jump)); return out; }

const T = 400, H = tier => (W, k) => lotHouse(W, tier, k), PL = (tier, r) => (W, k) => lotPlayer(W, tier, k, r);
console.log("一、一口加多少（珍藏，館方拍，3 位想要，一半的人收標那晚在）｜成交價／館方價｜願意出最多的人得標｜一場喊幾口｜平均延幾分鐘");
for (const stepPct of [2, 3, 5, 10]) { reset({ stepPct }); const r = many(T, 3, H(2), null, 50, 0), s = r.filter(x => x.sold); console.log(`  ${stepPct}%｜${avg(s.map(x => x.price)).toFixed(3)}（第二高的人心裡 ${avg(s.map(x => x.fair)).toFixed(3)}）｜${pct(s.filter(x => x.best).length, s.length)}｜${avg(s.map(x => x.cries)).toFixed(1)}｜${avg(s.map(x => x.late)).toFixed(1)}`); }

// 前三天沒有人喊，全部的人都等到最後才搶。快＝被超過 0.5～4 分鐘回；拖＝每一口都拖到收標前半分鐘才喊
function rush(rnd, k, n, drag) {
  const W = world(n), a = lotHouse(W, 2, k), ps = Array.from({ length: n }, (_, i) => ({ u: "u" + i, v: a.ref * (0.9 + 0.6 * rnd()) })), want = p => (!a.top || a.top.u !== p.u) && G.casAucNext(a) <= p.v;
  let t = a.base - 2 * MIN, cries = 0;
  for (;;) { const can = ps.filter(want); if (!can.length) return { late: (a.closeAt - a.base) / MIN, cut: false, cries }; t = Math.max(t, drag ? a.closeAt - 0.5 * MIN : cries ? t + (0.5 + 3.5 * rnd()) * MIN : 0); if (t >= a.closeAt) return { late: (a.closeAt - a.base) / MIN, cut: true, cries }; const p = can[Math.floor(rnd() * can.length)], r = cry(W, a, p.u, G.casAucNext(a), t, null, ""); if (!r.ok) throw new Error(r.reason); cries++; if (drag && a.closeAt - t < MIN) t = a.closeAt; }
}
console.log("\n二、最後幾分鐘、最多延多久（4 位都等到收標前 2 分鐘才開始搶）｜很快回喊：平均延幾分、還想喊就被切斷｜每一口都拖到最後半分鐘：平均延幾分、被切斷");
for (const [snipeMin, snipeMaxMin] of [[3, 30], [5, 30], [5, 60], [10, 30], [10, 60], [15, 60]]) { reset({ snipeMin, snipeMaxMin }); const run = d => { const rnd = G.mulberry32(G.hashStr("rush" + d)), r = []; for (let k = 0; k < T; k++) r.push(rush(rnd, k, 4, d)); return `${avg(r.map(x => x.late)).toFixed(0)}、${pct(r.filter(x => x.cut).length, T)}`; }; console.log(`  ${snipeMin} 分、最多 ${snipeMaxMin}｜${run(false)}｜${run(true)}`); }

console.log("\n　　收標那晚不在的人吃虧多少（3 位想要，一半在）｜出最多的人那晚不在時，他還是得標");
reset(); for (const jump of [0, 0.8, 1]) { const r = many(T, 3, H(2), null, 50, jump).filter(x => x.sold && x.bestAway); console.log(`  ${jump ? "不在的人一次喊到心裡價的 " + jump * 100 + "%" : "都只喊最少的一口"}｜${pct(r.filter(x => x.best).length, r.length)}｜付 ${avg(r.filter(x => x.best).map(x => x.price)).toFixed(3)}`); }

console.log("\n三、旅客（真的名單和預算；一天總額照現在的 NUM）｜旅客得標｜館友得標｜流標｜成交價／館方價");
reset(); for (const [name, mk, n] of [["珍藏 館方拍 沒有館友要", H(2), 0], ["珍藏 館方拍 1 位", H(2), 1], ["尋常 館友拍（底價＝現價）沒有館友要", PL(0, 100), 0], ["尋常 館友拍（底價八成）沒有館友要", PL(0, 80), 0], ["尋常 館友拍（底價八成）1 位", PL(0, 80), 1], ["少見 館友拍（底價八成）1 位", PL(1, 80), 1]]) { const r = many(T, n, mk, NPCS, 50, 0), s = r.filter(x => x.sold); console.log(`  ${name}｜${pct(s.filter(x => x.npc).length, T)}｜${pct(s.filter(x => !x.npc).length, T)}｜${pct(T - s.length, T)}｜${avg(s.map(x => x.price)).toFixed(3)}`); }

// 四、兩個帳號（s 賣家、x 分身）把自己的畫拍給旅客：分身幫忙抬到旅客不跟，或只抬幾口就停。比「賣回館方拿 sellPct%」和「誠實拍」
console.log("\n四、兩個帳號互抬（尋常，沒有別人）：兩個帳號合起來多拿到的錢，再加上畫還在的話算賣回館方的價，除以現價");
reset({ npcDay: 1e12 });
const FAT = NPCS.map(n => (n.budget ? Object.assign({}, n, { budget: { max: 1e12, perDay: 1e12 } }) : n));
for (const [label, res, times] of [["誠實拍 底價＝八成", 80, 0], ["誠實拍 底價＝現價", 100, 0], ["抬 1 口", 80, 1], ["抬 2 口", 80, 2], ["抬 3 口", 80, 3], ["抬到旅客不跟", 80, 99]]) {
  const got = [];
  for (let k = 0; k < 3000; k++) {
    const W = world(0); W.wallets.x = rich(); W.saves.x = {}; const a = lotPlayer(W, 0, "p" + k, res), c0 = W.wallets.s.chips + W.wallets.x.chips, secret = "pump" + k;
    let t = a.base - 30 * HOUR; look(W, a, t, FAT, secret); t = a.base - 20 * HOUR; look(W, a, t, FAT, secret); // 旅客都到了
    if (a.top) for (let i = 0; i < times && a.top.npc && G.casAucNext(a) <= a.ceil && a.top.amt < a.ceil; i++) { const r = cry(W, a, "x", G.casAucNext(a), t += MIN, FAT, secret); if (!r.ok) throw new Error(r.reason); }
    settle(W, a);
    const still = ["s", "x"].some(u => G.casArtFix(W.saves[u]).own["sim/p" + k]);
    got.push((W.wallets.s.chips + W.wallets.x.chips - c0 + (still ? a.ref * N.art.sellPct / 100 : 0)) / a.ref);
  }
  console.log(`  ${label}｜平均 ${avg(got).toFixed(3)}｜最多 ${Math.max(...got).toFixed(3)}`);
}
console.log(`（架上買要付 1.000。平均和最多都在 1 以下就是不會賺；賣回館方是 ${(N.art.sellPct / 100).toFixed(3)}）`);
