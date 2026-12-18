// 拚經濟小遊戲「追加預算」的模擬（12-18，規劃用；docs/規劃/賭場/賭場規劃.md 第四節）
// 這支是獨立算式：規則還沒寫進 shared/，數字是規劃的建議值（下面的 P），不讀 NUM。動工時改成呼叫真的規則。
//   node test/sim/casino/sim_econ_card.cjs            全部印
//   node test/sim/casino/sim_econ_card.cjs 200000     每種策略跑幾次（預設 100,000）
//   SCALE=1 node test/sim/casino/sim_econ_card.cjs    撥款的倍數（預設 1＝建議值，跟舊的簡單版壹樣大；0.5＝砍半）
// 看三件事：
//   1. 每種玩法（拚到第幾關就收）每拚壹次替館裡撥回多少、玩家自己拿到多少籌碼（油水），跟舊的簡單版比。
//   2. 只想刷籌碼的人（專挑會撈到油水的玩法）壹天最多拿多少，跟舊的比。
//   3. 本週全館指標（每拚壹次平均撥回多少）在幾個人、幾種玩法下落在哪壹段，門檻定得合不合理。
"use strict";

// ---------- 建議值（規劃第四節的表） ----------
const SCALE = process.env.SCALE ? +process.env.SCALE : 1;
const P = {
  perDay: 3,                 // 壹人壹天開拚幾次（追加不另算）
  tiers: {                   // 卡的風險：第壹關成功率、第壹關撥款
    steady: { name: "穩", p1: 0.85, a1: 1500000 * SCALE, q: 1.0 },
    normal: { name: "中", p1: 0.70, a1: 1900000 * SCALE, q: 1.0 },
    bold:   { name: "險", p1: 0.55, a1: 2500000 * SCALE, q: 0.95 },
  },
  mult: 1.6,                 // 每追加壹次，這次的撥款 ×1.6
  q: [0.72, 0.6, 0.5, 0.4],  // 第 2～5 關的成功率（再乘卡的 q）
  stages: 5,                 // 最多第 5 關
  runCap: 15000000 * SCALE,          // 壹次最多撥 1,500 萬
  sinkMax: 30,               // 失敗（第壹關或追加爆掉）：莊家沉到海底 0～30 萬（舊的 r×1 萬，r 0～30）
  lootPct: 55,               // 只有第壹關失敗會撈到油水（同額，從沉掉的那份流給按的人）
  ticketPct: 8,              // 收手時多壹張大禮包券的機率（要先開過今天的大禮包；這裡不算券）
  // 本週全館指標：每拚壹次平均撥回多少（不乘景氣、凍結、政策，只看玩法）
  weekGood: 1400000 * SCALE, weekBad: 1000000 * SCALE, weekMinRuns: 20, weekMinPeople: 3,
};
// 舊的簡單版（決定 0052）：r 0～100，r>30 成功撥 r×3 萬；失敗莊家虧 r×1 萬，55% 撈到同額
const OLD = { rMax: 100, winAbove: 30, winPer: 30000, losePer: 10000, lootPct: 55 };

// ---------- 亂數（固定種子，結果可以重跑） ----------
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
let rnd = mulberry32(20261218);
const sinkRoll = () => Math.floor(rnd() * (P.sinkMax + 1)) * 10000;

// 拚壹次。stop：拚到第幾關就收（1＝第壹關成功就收）；回 { paid 撥給莊家, sink 沉到海底, loot 油水, stage 到第幾關, ok 有沒有收到 }
function run(tierKey, stop) {
  const T = P.tiers[tierKey];
  if (rnd() >= T.p1) { // 第壹關失敗：跟舊的壹樣
    const s = sinkRoll(), loot = rnd() * 100 < P.lootPct && s > 0;
    return { paid: 0, sink: loot ? 0 : s, loot: loot ? s : 0, stage: 1, ok: false };
  }
  let pending = T.a1, stage = 1;
  while (stage < Math.min(stop, P.stages)) {
    const q = Math.min(0.95, P.q[stage - 1] * T.q);
    if (rnd() >= q) return { paid: 0, sink: sinkRoll(), loot: 0, stage: stage + 1, ok: false, bust: true }; // 石沉大海：這次的撥款沒下來，莊家沉壹點（沒有油水）
    pending = Math.min(P.runCap, pending * P.mult);
    stage++;
  }
  return { paid: pending, sink: 0, loot: 0, stage, ok: true };
}
function runOld() {
  const r = Math.floor(rnd() * (OLD.rMax + 1));
  if (r > OLD.winAbove) return { paid: r * OLD.winPer, sink: 0, loot: 0, ok: true };
  const loot = rnd() * 100 < OLD.lootPct && r > 0;
  return { paid: 0, sink: loot ? 0 : r * OLD.losePer, loot: loot ? r * OLD.losePer : 0, ok: false };
}

const fmt = n => Math.round(n).toLocaleString("en-US");
const wan = n => (n / 10000).toFixed(1) + " 萬";
const N = +process.argv[2] || 100000;

// ---------- 1. 每種玩法 ----------
console.log(`撥款倍數 SCALE＝${SCALE}`);
console.log(`\n== 1. 每拚壹次（各 ${fmt(N)} 次）==`);
console.log("卡　收在第幾關　撥回（平均）　收到的比例　海底（平均）　油水（平均）　撥回最多");
const tab = {};
function stat(label, f) {
  let paid = 0, sink = 0, loot = 0, ok = 0, max = 0, sq = 0;
  for (let i = 0; i < N; i++) { const x = f(); paid += x.paid; sink += x.sink; loot += x.loot; ok += x.ok ? 1 : 0; max = Math.max(max, x.paid); sq += x.paid * x.paid; }
  const m = paid / N, sd = Math.sqrt(sq / N - m * m);
  console.log(`${label}　${wan(m)}（標準差 ${wan(sd)}）　${(ok / N * 100).toFixed(1)}%　${wan(sink / N)}　${wan(loot / N)}　${wan(max)}`);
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
console.log("\n== 4. 本週全館指標（每拚壹次平均撥回；好 ≥ " + wan(P.weekGood) + "、爛 ≤ " + wan(P.weekBad) + "，至少 " + P.weekMinRuns + " 次、" + P.weekMinPeople + " 人）==");
function week(people, mix, days = 7) {
  const keys = Object.keys(mix), w = keys.map(k => mix[k]);
  let paid = 0, runs = 0;
  for (let d = 0; d < days; d++) for (let p = 0; p < people; p++) for (let i = 0; i < P.perDay; i++) {
    if (rnd() < 0.3) continue; // 有 3 成的次數沒用（不是每個人每天都來）
    let r = rnd(), j = 0; while (j < w.length - 1 && r >= w[j]) { r -= w[j]; j++; }
    const k = keys[j]; paid += run(k.replace(/\d$/, ""), +k.slice(-1)).paid; runs++;
  }
  const idx = runs ? paid / runs : 0;
  const res = runs < P.weekMinRuns || people < P.weekMinPeople ? "flat" : idx >= P.weekGood ? "up" : idx <= P.weekBad ? "down" : "flat";
  return res;
}
for (const people of [3, 6, 10]) {
  for (const [name, m] of Object.entries(mixes)) {
    const c = { up: 0, flat: 0, down: 0 }, W = 4000;
    for (let i = 0; i < W; i++) c[week(people, m)]++;
    console.log(`${people} 人・${name}：好 ${(c.up / W * 100).toFixed(0)}%、普通 ${(c.flat / W * 100).toFixed(0)}%、爛 ${(c.down / W * 100).toFixed(0)}%`);
  }
}

// ---------- 5. 最壞的壹天（莊家收到、撥款出去） ----------
console.log("\n== 5. 最壞的壹天 ==");
const capDay = P.runCap * P.perDay;
console.log(`壹人壹天撥款最多 ${wan(capDay)}（3 次都到第 ${P.stages} 關、每次頂到上限）；機率約 ${(tab.bold5.ok ** 3 * 100).toExponential(1)}%（險卡）`);
console.log(`壹人壹天油水最多 ${wan(P.perDay * P.sinkMax * 10000)}（跟舊的壹樣）；莊家壹天最多沉到海底 ${wan(P.perDay * P.sinkMax * 10000)}／人`);
// ---------- 6. 影響外面的世界：卡標的市場景氣（決定 0121 的 b） ----------
// 規劃：每張卡今天的成績 s ＝ clamp((平均撥回 − 中線) ÷ 半寬, −1, 1)，推力 ＝ maxPush × s × min(1, 人數 ÷ fullPeople)，下壹次換日加進那個市場的 b：
//   b ← tanh((1−κ)b ＋ 真實漲跌項 ＋ ρc ＋ 雜訊 ＋ 推力)（shared/world/core.js 的 wmTick 多壹項）。這裡不算真實漲跌和共同因子，只看推力和回平均。
// 影響：集團股基本價 ×(1＋marketW×b)(1＋healthW×coef×b)（科技 coef 0.3）、旅客來館 ×(1＋0.35b)、花錢 ×(1＋0.3b)
const W = { maxPush: 0.1, fullPeople: 3, kappa: 0.06, sd: 0.05, marketW: 0.1, healthW: 0.5, coef: 0.3, visitK: 0.35, spendK: 0.3, cost: 2.6 }; // cost：集團股來回成本 %（半個價差 1% ×2 ＋ 手續費 0.2% ×2 ＋ 證交稅 0.2%）
const gauss = () => { const u = rnd() || 1e-9, v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const basePct = b => ((1 + W.marketW * b) * (1 + W.healthW * W.coef * b) - 1) * 100;
function path(pushOf, days = 42, reps = 2000) {
  const sum = Array(days).fill(0);
  for (let r = 0; r < reps; r++) { let b = 0; for (let d = 0; d < days; d++) { b = Math.tanh((1 - W.kappa) * b + W.sd * gauss() * 0.5 + pushOf(d)); sum[d] += b; } }
  return sum.map(x => x / reps);
}
console.log(`\n== 6. 影響外面的世界（以科技市場為例：回平均每天 ${W.kappa * 100}%；全館壹天最多推 ±${W.maxPush}，少於 ${W.fullPeople} 人照人數打折）==`);
const show = (name, p) => {
  const peak = p.reduce((m, x, i) => (Math.abs(x) > Math.abs(p[m]) ? i : m), 0), d14 = p[Math.min(p.length - 1, peak + 14)];
  console.log(`${name}：最高 b ${p[peak].toFixed(3)}（第 ${peak + 1} 天）→ 集團股基本價 ${basePct(p[peak]) >= 0 ? "+" : ""}${basePct(p[peak]).toFixed(1)}%、旅客來館 ${(W.visitK * p[peak] * 100).toFixed(0)}%、花錢 ${(W.spendK * p[peak] * 100).toFixed(0)}%；停推 14 天後 b ${d14.toFixed(3)}`);
};
show("全館拚得好壹週（每天 +" + W.maxPush + "，7 天）", path(d => (d < 7 ? W.maxPush : 0)));
show("全館拚得爛壹週（每天 −" + W.maxPush + "，7 天）", path(d => (d < 7 ? -W.maxPush : 0)));
show("全館連好四週", path(d => (d < 28 ? W.maxPush : 0)));
const solo = W.maxPush / W.fullPeople;
show(`壹個人自己天天推同壹個市場（每天 +${solo.toFixed(3)}，30 天）`, path(d => (d < 30 ? solo : 0)));
console.log(`炒股看壹天：全館最多推 ${W.maxPush} → 基本價約 +${basePct(W.maxPush).toFixed(1)}%，集團股來回成本約 ${W.cost}%；壹個人壹天最多 +${basePct(solo).toFixed(1)}%`);

console.log("\n模擬完成");
