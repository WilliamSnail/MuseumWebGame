// 架上放 7 天沒人買的畫，旅客一天帶 0～3 幅（規劃「畫一個主人」第八題）：node test/sim/casino/sim_art_npc_shelf.cjs [帳本.json]
// 帳本.json（選填，不進 repo）：{ "world": 已知世界總量, "g-arts": 那一塊現在多少, "u-household": …, "u-wallets": … }
// 價格走真的 casArtPrice（架上價 ＝ 第一天和到期那天比較高的）。旅客名單、單筆和一天上限讀 content/npc。
// 假設：每天 3 幅，尋常、少見各半；館友大約每 3 天買 1 幅；一位旅客一天最多帶 1 幅；不跟拍賣的 npcDay 共用上限。
"use strict";
const fs = require("fs"), path = require("path");
const { load } = require("../../load_shared.cjs");

const G = load();
const DIR = path.join(__dirname, "..", "..", "..", "content", "npc");
const NPCS = fs.readdirSync(DIR).filter(f => f.endsWith(".json")).map(f => JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")))
  .filter(n => n.kind !== "trace" && n.budget && n.budget.max > 0 && n.route && n.route.auction > 0);
const LED = process.argv[2] ? JSON.parse(fs.readFileSync(process.argv[2], "utf8")) : null;
const add = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const START = "2027-01-04", DAYS = 364, PER_DAY = 3, SHELF = 7, PLAYER = 1 / 3, RAISE = 6500000;
const wan = n => Math.round(n / 1e4).toLocaleString("en-US") + " 萬", yi = n => (n / 1e8).toFixed(1) + " 億";
const house = G.casHouseFix(G.casHouseNew(), START).house;

function run(take, raise) {
  const rnd = G.mulberry32(G.hashStr(`shelf|${take}|${raise}`));
  const npcs = NPCS.map(n => ({ unit: (n.job && n.job.unit) || "u-household", w: n.route.auction, cap: raise && n.budget.tier === "collector" ? RAISE : Math.min(n.budget.max, n.budget.perDay) }));
  const r = { made: 0, player: 0, npc: 0, rare: 0, stored: 0, paid: 0, unit: {} };
  let shelf = [];
  for (let i = 0; i < DAYS; i++) {
    const day = add(START, i);
    for (let k = 0; k < PER_DAY; k++) { const tier = (i + k) % 2, id = `${day}/${k}`; shelf.push({ id, tier, date: day, first: G.casArtPrice({ tier, date: day }, id, day, house) }); r.made++; }
    if (rnd() < PLAYER) { shelf.splice(Math.floor(rnd() * shelf.length), 1); r.player++; }
    // 到期的：旅客挑得起的帶走（最多 take 幅），剩下的收進庫房
    const due = shelf.filter(x => add(x.date, SHELF) <= day); shelf = shelf.filter(x => add(x.date, SHELF) > day);
    const free = npcs.slice();
    let n = 0;
    for (const x of due) {
      const price = Math.max(x.first, G.casArtPrice({ tier: x.tier, date: x.date }, x.id, day, house));
      const can = free.filter(p => p.cap >= price);
      if (n >= take || !can.length) { r.stored++; continue; }
      let t = rnd() * can.reduce((s, p) => s + p.w, 0);
      const p = can.find(c => (t -= c.w) < 0) || can[can.length - 1];
      free.splice(free.indexOf(p), 1); n++; r.npc++; r.paid += price; r.rare += x.tier; r.unit[p.unit] = (r.unit[p.unit] || 0) + price;
    }
  }
  return r;
}

console.log(`旅客 ${NPCS.length} 位（收藏家 ${NPCS.filter(n => n.budget.tier === "collector").length} 位）。一年 ${DAYS} 天，每天 ${PER_DAY} 幅，架上 ${SHELF} 天。調高＝收藏家單筆和一天上限 ${wan(RAISE)}`);
console.log(`收藏家上限｜一天帶幾幅｜一年帶走（其中少見）｜一年收進庫房｜一年流出${LED ? "｜占已知世界｜付最多的那一塊，占它現在的" : ""}`);
for (const raise of [false, true]) for (const take of [0, 1, 2, 3]) {
  const r = run(take, raise);
  let extra = "";
  if (LED) {
    const worst = Object.entries(r.unit).map(([u, v]) => [u, v / LED[u]]).sort((a, b) => b[1] - a[1])[0];
    extra = `｜${(r.paid / LED.world * 100).toFixed(2)}%｜${worst ? `${worst[0]} ${(worst[1] * 100).toFixed(1)}%` : "-"}`;
  }
  console.log(`${raise ? "調高" : "不調"}｜${take}｜${r.npc}（${r.rare}）｜${r.stored}｜${yi(r.paid)}${extra}`);
}
if (LED) console.log("（各塊現在的錢沒算一年的成長和發薪，是偏悲觀的看法）");

// ---- 旅客多久拿出來賣（翊文 12-24：「之後會拿來賣嗎」） ----
// 規則：旅客手上拿滿 HOLD 天的畫，全館每天拿 1 幅出來拍（放最久的先），拍 3 天；館友買走的機會 q，沒人買就回到旅客手上排隊。
// 帶走用「調高、一天 2 幅」的結果。
console.log("\n拿出來拍（全館一天 1 幅）｜拿滿幾天 館友買走機會｜一年拿出來幾次｜平均同時掛著幾幅｜一年買回幾幅｜一位旅客幾天拍一次｜年底旅客手上");
{
  const inPerDay = run(2, true).npc / DAYS;
  for (const hold of [14, 28]) for (const q of [0.1, 0.3]) {
    const rnd = G.mulberry32(G.hashStr(`resell|${hold}|${q}`));
    let held = [], open = [], listed = 0, back = 0, openSum = 0, acc = 0;
    for (let i = 0; i < DAYS; i++) {
      for (acc += inPerDay; acc >= 1; acc--) held.push(i);
      for (const a of open.filter(x => x.end <= i)) { if (rnd() < q) back++; else held.push(a.got); }
      open = open.filter(x => x.end > i);
      held.sort((a, b) => a - b);
      if (held.length && i - held[0] >= hold) { open.push({ end: i + 3, got: i }); held.shift(); listed++; }
      openSum += open.length;
    }
    console.log(`　｜${hold} ${q}｜${listed}｜${(openSum / DAYS).toFixed(1)}｜${back}｜${(NPCS.length / (listed / DAYS)).toFixed(0)}｜${held.length + open.length}`);
  }
}

// ---- 上線的規則跑一年（shared/casino/art_npc.js 的 casArtNpcBuy：煞車、手上上限、集團一年上限都照程式） ----
{
  const all = fs.readdirSync(DIR).filter(f => f.endsWith(".json")).map(f => JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")));
  console.log("\n照程式跑一年｜集團一年上限 %｜一年帶走｜一年流出｜收藏家以外帶走｜年底手上最多的一位");
  for (const pct of [2, 5, 10]) {
    const H = load(); H.NUM.art.npcUnitYearPct = pct;
    const h = H.casHouseFix(H.casHouseNew(), START).house, book = H.casArtBookFix(null);
    h.world = LED ? LED.world : 1e10; H.wuFix(h);
    if (LED) { const now = H.wuAmounts(h); for (const u of Object.keys(now)) if (u !== "pub" && LED[u] != null) h.wu.adj[u] = (h.wu.adj[u] || 0) + LED[u] - now[u]; }
    const rnd = H.mulberry32(H.hashStr("rule|" + pct)), w0 = h.world;
    let works = [], n = 0, other = 0;
    for (let i = 0; i < DAYS; i++) {
      const day = add(START, i);
      for (let k = 0; k < PER_DAY; k++) works.push({ id: `${day}/${k}`, tier: (i + k) % 2, date: day });
      if (rnd() < PLAYER) { const x = works[works.length - 1 - Math.floor(rnd() * 3 * SHELF)]; if (x) { H.casArtHouse(h); h.art.own[x.id] = 1; } }
      works = works.slice(-3 * (SHELF + 5));
      for (const b of H.casArtNpcBuy(h, book, works, day, all, "sim")) { n++; if (all.find(p => p.id === b.npc).budget.tier !== "collector") other++; }
    }
    const held = {}; for (const w of Object.values(book.works)) if (w.npcId) held[w.npcId] = (held[w.npcId] || 0) + 1;
    console.log(`　｜${pct}｜${n}｜${yi(w0 - h.world)}｜${other}｜${Math.max(0, ...Object.values(held))}`);
  }
}

// ---- 旅客買和旅客賣放在一起跑一年（casArtNpcBuy＋casArtNpcOffer／Sold／Unsold）----
{
  const all = fs.readdirSync(DIR).filter(f => f.endsWith(".json")).map(f => JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")));
  console.log("\n買＋賣一年｜館友買回機會 流標幾次送回庫房｜買進｜拿出來（一週）｜館友買回｜年底旅客手上｜下半年買進｜付最多的集團淨流出" + (LED ? "占它的錢" : ""));
  for (const back of [0, 2]) for (const q of [0.1, 0.3, 0.6]) {
    const H = load(); H.NUM.art.npcReturnAfter = back;
    const h = H.casHouseFix(H.casHouseNew(), START).house, book = H.casArtBookFix(null);
    h.world = LED ? LED.world : 1e10; H.wuFix(h); H.casArtHouse(h);
    if (LED) { const now = H.wuAmounts(h); for (const u of Object.keys(now)) if (u !== "pub" && LED[u] != null) h.wu.adj[u] = (h.wu.adj[u] || 0) + LED[u] - now[u]; }
    const have0 = H.wuAmounts(h), net = {}, rnd = H.mulberry32(H.hashStr(`both|${back}|${q}`)), me = { chips: 1e12 };
    let works = [], n = 0, late = 0, listed = 0, sold = 0, open = [];
    for (let i = 0; i < DAYS; i++) {
      const day = add(START, i);
      for (let k = 0; k < PER_DAY; k++) works.push({ id: `${day}/${k}`, tier: (i + k) % 2, date: day });
      if (rnd() < PLAYER) { const x = works[works.length - 1 - Math.floor(rnd() * 3 * SHELF)]; if (x && !H.casArtTaken(h, book, x.id)) h.art.own[x.id] = 1; }
      for (const o of open.filter(o => o.end <= i)) {
        const unit = H.wuUnitOf(all.find(p => p.id === o.npc).job);
        const r = rnd() < q ? H.casArtNpcSold(h, book, me, { id: o.id, price: o.price, day, uid: "u1", name: "館友" }, all) : null;
        if (r) { sold++; h.art.own[o.id] = (h.art.own[o.id] || 0) + 1; net[r.unit] = (net[r.unit] || 0) - (r.price - r.fee); } else H.casArtNpcUnsold(book, o.id, day);
      }
      open = open.filter(o => o.end > i);
      for (const o of H.casArtNpcOffer(h, book, works, day, all)) { open.push({ ...o, end: i + 3 }); listed++; }
      for (const b of H.casArtNpcBuy(h, book, works, day, all, "sim")) { n++; if (i >= DAYS / 2) late++; const u = H.wuUnitOf(all.find(p => p.id === b.npc).job); net[u] = (net[u] || 0) + b.price; }
    }
    const held = Object.values(book.works).filter(w => w.npcId).length;
    const worst = Object.entries(net).sort((a, b) => b[1] - a[1])[0];
    console.log(`　｜${q} ${back || "不送"}｜${n}｜${(listed / DAYS * 7).toFixed(1)}｜${sold}｜${held}｜${late}｜${worst ? (LED ? (worst[1] / have0[worst[0]] * 100).toFixed(1) + "%" : yi(worst[1])) : "-"}`);
  }
}
