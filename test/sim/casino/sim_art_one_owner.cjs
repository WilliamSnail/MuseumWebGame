// 一幅畫只有一個主人，改成封閉拍賣（規劃「甲」）會怎樣：node test/sim/casino/sim_art_one_owner.cjs
// 走真的 casAucOpenHouse／casAucBid／casAucSettle（旅客出價也是真的規則，名單讀 content/npc）。
// 假設：每天 3 幅（尋常、少見各半），隔天 22:00 開標；每位館友每天想買 want 幅（隨機挑），出 館方價 × 100%～110%。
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
