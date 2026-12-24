// 一幅畫只有一個主人，改成封閉拍賣（規劃「甲」）會怎樣：node test/sim/casino/sim_art_one_owner.cjs
// 走真的 casAucOpenHouse／casAucBid／casAucSettle（旅客出價也是真的規則，名單讀 content/npc）。
// 假設：每天 3 幅（尋常、少見各半），隔天 22:00 開標；每位館友每天想買 want 幅（隨機挑），出 館方價 × 100%～110%。
// 封閉拍賣是 12-24 公開喊價（決定 0230）以前的規則；這支照舊規則比，喊價的數字看 sim_art_cry.cjs。
// 比現在：現在每人最多每天買 NUM.art.perDay 幅、定價、同一幅大家都能買。
"use strict";
const fs = require("fs"), path = require("path");
const { load } = require("../../load_shared.cjs");

const DIR = path.join(__dirname, "..", "..", "..", "content", "npc");
const NPCS = fs.readdirSync(DIR).filter(f => f.endsWith(".json")).map(f => JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")));
const add = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const START = "2027-01-04", DAYS = 90, LOTS = 3;

function run(players, want, npcOn, boost = 1) {
  const G = load(); const N = G.NUM;
  N.auction.minTier = 0; N.auction.closeDays = 1; N.auction.minAge = 0; N.art.walkSd = 0; N.art.hoaxPct = 0; N.art.holdMax = 1e6;
  if (!npcOn) N.auction.npcJoinPct = 0;
  const house = G.casHouseFix(G.casHouseNew(), START).house; house.world = 1e11; house.bankroll = N.casino.houseStart; G.casArtHouse(house);
  const ps = Array.from({ length: players }, (_, i) => { const w = G.casWalletFix(G.casWalletNew(), START); w.chips = 1e11; return { uid: "p" + i, w, P: {} }; });
  const wallets = Object.fromEntries(ps.map(p => [p.uid, p.w])), saves = Object.fromEntries(ps.map(p => [p.uid, p.P]));
  const doc = G.casAucDocFix({}), rnd = G.mulberry32(G.hashStr(`one|${players}|${want}|${npcOn}`));
  const r = { player: 0, npc: 0, none: 0, paid: 0, npcPaid: 0, list: 0, got: ps.map(() => 0) };
  for (let i = 0; i < DAYS; i++) {
    const day = add(START, i), works = Array.from({ length: LOTS }, (_, k) => ({ id: `${day}/${k}`, date: day, tier: (i + k) % 2, title: "模擬" }));
    const morning = Date.parse(day + "T04:00:00Z"); // 台灣中午
    G.casAucOpenHouse(doc, works, day, morning, house);
    const today = doc.open.filter(a => a.date === day);
    today.forEach(a => { for (const k of ["pub", "ref", "base", "top", "hist"]) delete a[k]; }); // 走舊的封閉規則
    ps.forEach(p => today.map(a => [rnd(), a]).sort((a, b) => a[0] - b[0]).slice(0, want).forEach(([, a]) => {
      const x = G.casAucBid(doc, p.w, p.P, p.uid, a.id, Math.round(a.reserve * (1 + 0.1 * rnd()) / 1000) * 1000, day, morning);
      if (!x.ok) throw new Error("出價失敗：" + x.reason);
    }));
    const now = Date.parse(add(day, 0) + "T15:00:00Z"); // 晚上 11 點：昨天那批到期
    for (const id of G.casAucDue(doc, now)) {
      const a = doc.open.find(x => x.id === id), s = G.casAucSettle(doc, id, { house, wallets, saves, day, nowMs: now, npcList: boost === 1 ? NPCS : NPCS.map(n => (n.budget ? Object.assign({}, n, { budget: Object.assign({}, n.budget, { max: n.budget.max * boost, perDay: n.budget.perDay * boost }) }) : n)), secret: "sim" });
      r.list += a.reserve;
      if (!s.sold) r.none++;
      else if (s.npc) { r.npc++; r.npcPaid += s.price; }
      else { r.player++; r.paid += s.price; r.got[+s.winner.slice(1)]++; }
    }
  }
  return r;
}

const N0 = load().NUM, avg = (N0.art.tiers[0].base + N0.art.tiers[1].base) / 2, wan = n => Math.round(n / 1e4) + " 萬";
const cand = NPCS.filter(n => n.kind !== "trace" && n.budget && n.budget.max > 0 && n.route && n.route.auction > 0);
console.log(`會出價的旅客 ${cand.length} 位，單筆上限最高 ${wan(Math.max(...cand.map(n => n.budget.max)))}；珍藏底價 ${wan(N0.art.tiers[2].base)}、孤品 ${wan(N0.art.tiers[3].base)}`);
console.log(`\n${DAYS} 天，每天 ${LOTS} 幅。收入都是「平均每天」`);
console.log("館友 每人想買 旅客｜現在賣畫收入｜拍賣：館友得標 旅客得標 流標｜館友付 旅客付 合計｜每人每天拿到");
for (const players of [2, 3, 6, 10]) for (const want of [1, 2]) for (const npc of [false, true]) {
  const r = run(players, want, npc), lots = r.player + r.npc + r.none, pct = n => Math.round(n / lots * 100) + "%";
  const nowIncome = players * want * avg; // 定價、每人都買得到
  console.log(`${players} ${want} ${npc ? "有" : "無"}｜${wan(nowIncome)}｜${pct(r.player)} ${pct(r.npc)} ${pct(r.none)}｜${wan(r.paid / DAYS)} ${wan(r.npcPaid / DAYS)} ${wan((r.paid + r.npcPaid) / DAYS)}｜${(r.player / DAYS / players).toFixed(2)}`);
}

// 「集團出錢、旅客出面」：單筆和一天上限放大幾倍時，旅客買走多少（全館一天 npcDay ${wan(N0.auction.npcDay)} 不變）
console.log("\n3 位館友、每人想買 1 幅：旅客上限 ×幾倍｜旅客得標｜旅客每天付｜流標");
for (const boost of [1, 2, 4, 8]) { const r = run(3, 1, true, boost), lots = r.player + r.npc + r.none; console.log(`×${boost}｜${Math.round(r.npc / lots * 100)}%｜${wan(r.npcPaid / DAYS)}｜${Math.round(r.none / lots * 100)}%`); }

// ---- 流標之後降價再拍，大家會不會都等？ ----
// 一幅畫、第一輪底價 1（＝現價），沒人出價才有第二輪、底價 d。封閉拍賣第二高價（只有一人就付底價，跟 auction.js 一樣）。
// 想要的人心裡價位 v 在 0.9～1.3 倍現價之間，出價 ＝ v。我也想要；其他 others 位各有 q 的機會也想要這一幅。
// 比「我第一輪就出」和「我等第二輪」平均多賺多少（v − 付的錢；沒買到是 0）。兩種情況：別人第一輪就出／別人也都在等。
{
  const rnd = load().mulberry32(20261224), v = () => 0.9 + 0.4 * rnd();
  const pay = (mine, others, floor) => (mine < floor || others.some(x => x >= mine) ? 0 : mine - Math.max(floor, ...others));
  function ev(others, q, d, othersWait, iWait) {
    let sum = 0; const T = 200000;
    for (let t = 0; t < T; t++) {
      const mine = v(), riv = []; for (let i = 0; i < others; i++) if (rnd() < q) riv.push(v());
      const first = othersWait ? [] : riv.filter(x => x >= 1);
      if (!iWait) sum += pay(mine, first, 1);
      else if (!first.length) sum += pay(mine, riv.filter(x => x >= d), d);
    }
    return sum / T;
  }
  console.log("\n流標後降價再拍（收益是現價的幾 %）\n其他人 想要的機會 第二輪底價｜別人第一輪出：我出／我等｜別人都在等：我出／我等");
  const p = x => (x * 100).toFixed(1);
  for (const others of [2, 5]) for (const q of [0.1, 0.5]) for (const d of [0.8, 0.9, 1]) console.log(`${others} ${q} ${d}｜${p(ev(others, q, d, false, false))}／${p(ev(others, q, d, false, true))}｜${p(ev(others, q, d, true, false))}／${p(ev(others, q, d, true, true))}`);
}
