// 拚經濟小遊戲「追加預算」的模擬（決定 0200；docs/規劃/賭場/賭場規劃.md 第四節）
// 用真的規則（shared/casino/econ_card.js 的 casEconStart、casEconMore、casEconStop），數字讀 NUM.casino.econCard。
//   node test/sim/casino/sim_econ_card.cjs            全部印
//   node test/sim/casino/sim_econ_card.cjs 200000     每種策略跑幾次（預設 20,000）；WEEKS=1000 第 4 段每種情形跑幾週（預設 300）
// 看幾件事：
//   1. 每種玩法（拚到第幾關就收）每拚壹次替館裡撥回多少、玩家自己拿到多少籌碼（油水），跟舊的簡單版比。
//   2. 只想刷籌碼的人（專挑會撈到油水的玩法）壹天最多拿多少，跟舊的比。
//   3. 本週全館指標（每拚壹次平均撥回多少）在幾個人、幾種玩法下落在哪壹段，門檻定得合不合理。
//   6. 推外面的世界經濟（市場景氣）多大、多久。
"use strict";
const heavy = require("../../../tools/dev/heavy.cjs"); heavy.low(); heavy.waitTurn("模擬 sim_econ_card"); // 低優先、跟別的大量計算排隊
const { load } = require("../../load_shared.cjs");
const G = load();
const C = G.NUM.casino.econCard, E = G.NUM.casino.econ;
const TK = { steady: 0, normal: 1, bold: 2 };
const P = { perDay: E.perDay, stages: C.stages, runCap: C.runCap, sinkMax: C.sinkR, weekGood: C.week.good, weekBad: C.week.bad, weekMinRuns: C.week.minRuns, weekMinPeople: C.week.minPeople,
  tiers: Object.fromEntries(C.tiers.map(t => [t.key, { name: G.CAS_ECON.tiers[t.key] }])) };
const OLD = { rMax: E.rMax, winAbove: E.winAbove, winPer: E.winPer, losePer: E.losePer, lootPct: E.lootPct };

// ---------- 亂數（固定種子，結果可以重跑） ----------
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
let rnd = mulberry32(20261218);

// 壹個錢包、壹個莊家重複用（景氣 0、沒有政策、博物館資金夠，撥款 ＝ 不乘倍率的撥款）
const DAY = "2026-12-21";
const W0 = G.casWalletFix(G.casWalletNew(), DAY), H0 = G.casHouseFix(G.casHouseNew(), DAY).house;
// 拚壹次。stop：拚到第幾關就收（1＝第壹關成功就收）；回 { paid 撥給莊家, sink 沉到海底, loot 油水, stage 到第幾關, ok 有沒有收到 }
function run(tierKey, stop) {
  G.casEconFix(W0, DAY); W0.ec.n = 0; W0.ec.run = null; H0.budget = 1e15; H0.ecd = null; H0.ecw = null; const sea0 = H0.sea, chips0 = W0.chips, bud0 = H0.budget; // 清掉今天全館的紀錄：中卡跟風照 0 算
  let r = G.casEconStart(W0, H0, DAY, "sim", TK[tierKey], null, rnd);
  while (r.ok && r.win && r.stage < Math.min(stop, P.stages)) r = G.casEconMore(W0, H0, DAY, "sim", rnd);
  const sink = H0.sea - sea0, loot = W0.chips - chips0;
  if (r.ok && r.win) { const s = G.casEconStop(W0, H0, DAY, "sim", null); return { paid: s.amount, world: H0.ecw.paid, sink, loot, stage: s.stage, ok: true }; }
  return { paid: bud0 - H0.budget, world: H0.ecw.paid, sink, loot, stage: r.stage, ok: false, bust: !!r.bust }; // 穩卡保底：爆掉也有撥
}
function runOld() {
  const r = Math.floor(rnd() * (OLD.rMax + 1));
  if (r > OLD.winAbove) return { paid: r * OLD.winPer, world: r * OLD.winPer, sink: 0, loot: 0, ok: true };
  const loot = rnd() * 100 < OLD.lootPct && r > 0;
  return { paid: 0, world: 0, sink: loot ? 0 : r * OLD.losePer, loot: loot ? r * OLD.losePer : 0, ok: false };
}

const fmt = n => Math.round(n).toLocaleString("en-US");
const wan = n => (n / 10000).toFixed(1) + " 萬";
const N = +process.argv[2] || 20000;

// ---------- 1. 每種玩法 ----------
console.log(`\n== 1. 每拚壹次（各 ${fmt(N)} 次）==`);
console.log("卡　收在第幾關　撥回（平均）　收到的比例　海底（平均）　油水（平均）　撥回最多　對世界的效果（平均，決定 0205）");
const tab = {};
function stat(label, f) {
  let paid = 0, world = 0, sink = 0, loot = 0, ok = 0, max = 0, sq = 0;
  for (let i = 0; i < N; i++) { const x = f(); paid += x.paid; world += x.world; sink += x.sink; loot += x.loot; ok += x.ok ? 1 : 0; max = Math.max(max, x.paid); sq += x.paid * x.paid; }
  const m = paid / N, sd = Math.sqrt(sq / N - m * m);
  console.log(`${label}　${wan(m)}（標準差 ${wan(sd)}）　${(ok / N * 100).toFixed(1)}%　${wan(sink / N)}　${wan(loot / N)}　${wan(max)}　${wan(world / N)}`);
  return { m, sd, sink: sink / N, loot: loot / N, ok: ok / N, max };
}
tab.old = stat("舊　 簡單版　", runOld);
for (const t of Object.keys(P.tiers)) for (let s = 1; s <= P.stages; s++) tab[t + s] = stat(`${P.tiers[t].name}　 第 ${s} 關收`, () => run(t, s));

// 每種卡最好的收法
console.log("\n每張卡撥回最多的收法：");
for (const t of Object.keys(P.tiers)) {
  let best = 1; for (let s = 2; s <= P.stages; s++) if (tab[t + s].m > tab[t + best].m) best = s;
  console.log(`　${P.tiers[t].name}：第 ${best} 關收，平均 ${wan(tab[t + best].m)}；拚到底（第 ${P.stages} 關）只有 ${wan(tab[t + P.stages].m)}`);
}

// ---------- 2. 玩家自己拿到的籌碼 ----------
console.log("\n== 2. 玩家自己拿到的籌碼（油水；不算大禮包券）==");
const lootDay = k => tab[k].loot * P.perDay;
console.log(`舊的：每天平均 ${wan(tab.old.loot * P.perDay)}，壹天最多 ${wan(P.perDay * 30 * 10000)}`);
let bestLoot = "old";
for (const k of Object.keys(tab)) if (tab[k].loot > tab[bestLoot].loot) bestLoot = k;
console.log(`新的：專挑油水最多的玩法（${bestLoot}）每天平均 ${wan(lootDay(bestLoot))}，壹天最多 ${wan(P.perDay * P.sinkMax * 10000)}（只有第壹關失敗會撈，追加爆掉不撈）`);
console.log(`　→ 是舊的 ${(lootDay(bestLoot) / (tab.old.loot * P.perDay)).toFixed(2)} 倍；追加再多次也不會多（油水跟追加無關）`);

// ---------- 3. 撥款從哪裡出：壹天全館要多少 ----------
console.log("\n== 3. 壹天全館的撥款（每人 3 次）==");
const mixes = {
  "都第 1 關收（跟舊的差不多）": { normal1: 1 },
  "大多追加壹次": { steady2: 0.3, normal2: 0.4, bold2: 0.3 },
  "混著玩": { steady1: 0.2, normal2: 0.3, normal3: 0.2, bold2: 0.2, bold5: 0.1 },
  "都拚到底": { steady5: 0.3, normal5: 0.4, bold5: 0.3 },
};
const mixMean = m => Object.entries(m).reduce((s, [k, w]) => s + w * tab[k].m, 0);
const BUDGET = 524574993, KEEP = 500000000, WORLD_GROW = 397000000; // 正式站 12-18 的博物館資金、館債墊付的保留線 5 億、已知世界每天成長（決定 0117，約 3.97 億）
for (const [name, m] of Object.entries(mixes)) {
  const perP = mixMean(m) * P.perDay;
  const line = [3, 6, 10].map(n => `${n} 人 ${wan(perP * n)}`).join("、");
  console.log(`${name}：每人每天 ${wan(perP)}；${line}`);
  console.log(`　　從博物館資金出：10 人每天 ${wan(perP * 10)}，現在離保留線 5 億只剩 ${wan(BUDGET - KEEP)}，約 ${((BUDGET - KEEP) / (perP * 10)).toFixed(1)} 天碰到；從已知世界公共帳出：10 人占每天成長 ${(perP * 10 / WORLD_GROW * 100).toFixed(1)}%`);
}

// ---------- 4. 本週全館指標 ----------
console.log("\n== 4. 本週全館指標（每拚壹次平均推到外面多少；好 ≥ " + wan(P.weekGood) + "、爛 ≤ " + wan(P.weekBad) + "，至少 " + P.weekMinRuns + " 次、" + P.weekMinPeople + " 人）==");
function week(people, mix, days = 7) {
  const keys = Object.keys(mix), w = keys.map(k => mix[k]);
  let paid = 0, runs = 0;
  for (let d = 0; d < days; d++) for (let p = 0; p < people; p++) for (let i = 0; i < P.perDay; i++) {
    if (rnd() < 0.3) continue; // 有 3 成的次數沒用（不是每個人每天都來）
    let r = rnd(), j = 0; while (j < w.length - 1 && r >= w[j]) { r -= w[j]; j++; }
    const k = keys[j]; paid += run(k.replace(/\d$/, ""), +k.slice(-1)).world; runs++;
  }
  const idx = runs ? paid / runs : 0;
  const res = runs < P.weekMinRuns || people < P.weekMinPeople ? "flat" : idx >= P.weekGood ? "up" : idx <= P.weekBad ? "down" : "flat";
  return res;
}
for (const people of [3, 6, 10]) {
  for (const [name, m] of Object.entries(mixes)) {
    const c = { up: 0, flat: 0, down: 0 }, W = +process.env.WEEKS || 300;
    for (let i = 0; i < W; i++) c[week(people, m)]++;
    console.log(`${people} 人・${name}：好 ${(c.up / W * 100).toFixed(0)}%、普通 ${(c.flat / W * 100).toFixed(0)}%、爛 ${(c.down / W * 100).toFixed(0)}%`);
  }
}

// ---------- 5. 最壞的壹天（莊家收到、撥款出去） ----------
console.log("\n== 5. 最壞的壹天 ==");
const capDay = P.runCap * P.perDay;
console.log(`壹人壹天撥款最多 ${wan(capDay)}（3 次都到第 ${P.stages} 關、每次頂到上限）；機率約 ${(tab.bold5.ok ** 3 * 100).toExponential(1)}%（險卡）`);
console.log(`壹人壹天油水最多 ${wan(P.perDay * P.sinkMax * 10000)}（跟舊的壹樣）；莊家壹天最多沉到海底 ${wan(P.perDay * P.sinkMax * 10000)}／人`);
// ---------- 6. 影響外面的世界：卡標的市場景氣 b（決定 0121）和拚經濟累積值 e（決定 0201） ----------
// 每張卡今天的成績 s ＝ clamp((平均撥回 − 中線) ÷ 半寬, −1, 1)，推力 ＝ push.max × s × min(1, 人數 ÷ push.full)，換日時兩條路都加：
//   b ← tanh((1−κ)b ＋ 真實漲跌項 ＋ ρc ＋ 雜訊 ＋ 推力)（shared/world/core.js 的 wmTick）。這裡不算真實漲跌和共同因子，只看推力和回平均。
//   e ← clamp(e × (1 − econ.decay) ＋ 推力, −1, 1)（只算拚經濟，12-18 決定 0201）。
// 影響：集團股基本價 ×(1＋marketW×b)(1＋healthW×coef×b)(1＋grpW×e)（科技 coef 0.3；健康值那項以科技為例）、畫價 ＋artPct×e、旅客來館 ×(1＋0.35b)、花錢 ×(1＋0.3b)
const MK = G.NUM.casino.worldDoc.market, GS = G.NUM.casino.gstock, EC = MK.econ;
const W = { maxPush: C.push.max, fullPeople: C.push.full, kappa: 0.06, sd: 0.05, marketW: GS.marketW, healthW: GS.healthW, coef: 0.3, visitK: MK.visitK, spendK: MK.spendK, grpW: EC.grpW, artPct: EC.artPct, decay: EC.decay };
const ST = G.NUM.casino.stock, fee = ST.feeOut && ST.feeOut.grp != null ? ST.feeOut.grp : ST.feePct, cost = 2 * GS.half * 100 + 2 * fee; // 集團股買賣壹趟的成本 %（半個價差 ×2 ＋ 手續費 ×2）
const gauss = () => { const u = rnd() || 1e-9, v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const basePct = (b, e) => ((1 + W.marketW * b) * (1 + W.healthW * W.coef * b) * (1 + W.grpW * e) - 1) * 100;
const sg = x => (x >= 0 ? "+" : "") + x.toFixed(1) + "%";
function path(pushOf, days = 60, reps = 2000) {
  const sb = Array(days).fill(0), se = Array(days).fill(0);
  for (let r = 0; r < reps; r++) { let b = 0, e = 0; for (let d = 0; d < days; d++) { const p = pushOf(d); b = Math.tanh((1 - W.kappa) * b + W.sd * gauss() * 0.5 + p); e = Math.max(-1, Math.min(1, e * (1 - W.decay) + p)); sb[d] += b; se[d] += e; } }
  return sb.map((x, d) => ({ b: x / reps, e: se[d] / reps }));
}
console.log(`\n== 6. 影響外面的世界（以科技市場為例：景氣回平均每天 ${W.kappa * 100}%、拚經濟累積值每天退 ${W.decay * 100}%；全館壹天最多推 ±${W.maxPush}，少於 ${W.fullPeople} 人照人數打折）==`);
const show = (name, p) => {
  const pct = p.map(x => basePct(x.b, x.e)), peak = pct.reduce((m, x, i) => (Math.abs(x) > Math.abs(pct[m]) ? i : m), 0), d14 = Math.min(p.length - 1, peak + 14), x = p[peak];
  console.log(`${name}：最高在第 ${peak + 1} 天，景氣 b ${x.b.toFixed(2)}、拚經濟 e ${x.e.toFixed(2)} → 集團股基本價 ${sg(pct[peak])}（景氣 ${sg(basePct(x.b, 0))}、拚經濟 ${sg(basePct(0, x.e))}）、畫價 ${sg(W.artPct * x.e)}、旅客來館 ${sg(W.visitK * x.b * 100)}；停推 14 天後基本價 ${sg(pct[d14])}`);
};
show("全館拚得好壹週（每天 +" + W.maxPush + "，7 天）", path(d => (d < 7 ? W.maxPush : 0)));
show("全館拚得爛壹週（每天 −" + W.maxPush + "，7 天）", path(d => (d < 7 ? -W.maxPush : 0)));
show("全館連好四週", path(d => (d < 28 ? W.maxPush : 0)));
const solo = W.maxPush / W.fullPeople;
show(`壹個人自己天天推同壹個市場（每天 +${solo.toFixed(3)}，30 天）`, path(d => (d < 30 ? solo : 0)));
console.log(`炒股看壹天：全館最多推 ${W.maxPush} → 基本價約 ${sg(basePct(W.maxPush, W.maxPush))}；壹個人壹天最多 ${sg(basePct(solo, solo))}；集團股買賣壹趟的成本 ${cost.toFixed(1)}%`);

console.log("\n模擬完成");
