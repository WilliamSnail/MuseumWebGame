// ================================================================
//  假伺服器的 Yuga Bot 日報（12-24）：假的帳、真的規則（shared/casino/report.js 的 casReportView），所以段落改了這裡會跟著變。
//  ?mock#casino:econ           平常的壹天，每張小卡都有東西
//  ?mock&rpt=first             第壹份日報（沒有上壹份可以比）
//  ?mock&rpt=old               伺服器還是舊版（只有 secs，沒有 view）
//  數字、日期都是編的。
// ================================================================
import { casReportView } from "../../../../shared/casino/report.js";
import { CAS_MENU } from "../../../../shared/casino/text.js";

const DAY = "2026-11-27";
const SOLD = [134, 122, 99, 60, 6];
function docOf(first) {
  const house = {
    bankroll: 181255848, budget: 967293899, museum: 32930, gov: 6479, sea: 41000, world: 98991410844, gb: 950000000, ext: -1240500, npcc: {},
    debt: { culture: 1000000000 }, cul: { due: "2027-01-12", paid: 0 }, loansOut: 320000, gbx: { dep: 0, loan: 0, bond: 2100000, hdep: 947900000, loansOut: 320000 },
    npcs: { people: 33, ticket: 16500, shop: 98425, total: 114925, crowd: { people: 1035, groups: 273, ticket: 517500, shop: 329755 }, menu: Object.fromEntries(SOLD.map((n, i) => [CAS_MENU[i].id, { npc: 0, crowd: n }])), orders: [{ who: "睡過頭的人", item: CAS_MENU[1].id, n: 4 }] },
    festUp: [{ date: "2026-11-29", name: "週末市集", store: "food" }],
  };
  const diff = {
    from: first ? null : "2026-11-26", bankroll: 1284300, budget: -482600, museum: 32930, gov: 1204, sea: 21000, world: 88400211, gb: 0, ext: -240500, mint: {}, burn: {}, houseBurn: {}, houseMint: { worldGrow: 9020000 },
    flow: { bj: 2310400, pack: -640000, food: 418200, job: -385500, inMarket: -1551044, npcBj: 10400, find: -92000, econLoot: -210500, loan: -60000, loanBack: 24000 },
    wflow: { inMarket: 1551044, npcCellar: -56145, npcCrowdMuseum: -29267, npcCrowdBudget: -12533, npcJob: -11020, npcBj: -10400, npcCraft: -9120, bizTax: -4015, npcTicketMuseum: -3663, entTax: -2464, npcTicketBudget: -1573 },
    gflow: { hdepIn: 947900000, bondMove: 2100000 }, xflow: { stockBuy: 820000, stockSell: -1060500 },
  };
  return { day: DAY, at: Date.UTC(2026, 10, 27, 2, 25), snap: { day: DAY, wallets: 5, chips: 10240800, house }, diff,
    gdp: { C: 90700, I: 0, G: 0, NX: 49500 }, index: { label: "景氣普通", b: 0.07, g: 0.032, perDay: 140200, active: 9, bExt: 0 }, ext: { ok: true, quarter: "2026Q3" } };
}
export function reportMock(mode) {
  const v = casReportView(docOf(mode === "first"));
  if (mode === "old") { delete v.view; delete v.gag; }
  return { ok: true, report: v };
}
