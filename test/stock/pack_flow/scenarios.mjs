// 14 種「誰、什麼時候碰錢包」的順序：盤中每分鐘、兩次之間大跌、換日前後、三天沒人、讀不到行情、行情比莊家舊。
import { M, at, CRASH, newWorld, touch, worldDiff, NUM } from "./world.mjs";
const { out, lev, copy, fund } = M;
export const D0 = "2026-12-15";
const openNow = (c, o) => lev.casLevOpen(c.w, c.house, o, c.day, c.t);
export async function setup(variant, d0 = D0) {
  const W = newWorld(d0);
  const T = (who, t, act) => touch(W, who, t, variant, act ? { act } : {});
  await T("B", at(d0, "09:20"));
  await T("A", at(d0, "09:30"), c => out.casStockBuy(c.w, c.house, "handbrain", 1000, c.day, c.t));
  await T("A", at(d0, "09:31"), c => out.casStockOrder(c.w, c.house, "buy", "islandforge", 500, Math.round(c.house.stk.px.islandforge * 0.93), c.day, c.t));
  await T("A", at(d0, "09:32"), c => out.casStockOrder(c.w, c.house, "stop", "handbrain", 500, Math.round(c.house.stk.px.handbrain * 0.95), c.day, c.t));
  await T("A", at(d0, "09:33"), c => openNow(c, { id: "handbrain", side: "long", lev: 5, qty: 2000, hold: true }));
  await T("A", at(d0, "09:34"), c => openNow(c, { id: "islandforge", side: "long", lev: 5, qty: 1000 }));
  await T("A", at(d0, "09:35"), c => openNow(c, { id: "bigassembly", side: "short", lev: 5, qty: 1000, hold: true }));
  await T("M", at(d0, "09:40"), c => copy.casCopyLeadPut(c.w, 8000000, c.day, c.house, c.t));
  await T("M", at(d0, "09:41"), c => copy.casCopyLeadSet(c.w, true, c.house, c.day));
  await T("M", at(d0, "09:42"), c => copy.casCopyLeadOpen(c.w, c.house, { id: "handbrain", side: "long", lev: 5, qty: 3000, hold: true }, c.day, c.t));
  await T("H", at(d0, "09:45"), c => fund.casFundSub(c.w, "M", copy.casCopySnap(c.others.M, c.house, "M", c.day), { amt: 2000000, ack: true }, c.day, c.t));
  await T("H", at(d0, "09:47"));
  await T("B", at(d0, "22:35"));
  await T("A", at(d0, "22:40"), c => out.casStockBuy(c.w, c.house, "greeneye", 500, c.day, c.t, { pay: "twd" }));
  await T("A", at(d0, "22:41"), c => openNow(c, { id: "greeneye", side: "long", lev: 5, margin: 3000000, qty: 3000, hold: true, pay: "twd" }));
  await T("A", at(d0, "22:42"), c => openNow(c, { id: "redclaw", side: "short", lev: 5, margin: 3000000, qty: 1000, pay: "twd" }));
  await T("M", at(d0, "22:45"), c => copy.casCopyLeadOpen(c.w, c.house, { id: "nightindex", side: "long", lev: 5, qty: 500, margin: 1000000, hold: true }, c.day, c.t));
  return W;
}
const hm = m => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
const range = (day, from, to, step, who = "A", o) => { const r = []; const [a, b] = [from, to].map(s => +s.slice(0, 2) * 60 + +s.slice(3)); for (let m = a; m <= b; m += step) r.push([who, at(day, hm(m)), o]); return r; };
const open = o => c => lev.casLevOpen(c.w, c.house, o, c.day, c.t);
const dayTrade = d => [
  ["A", at(d, "09:10"), { act: open({ id: "islandforge", side: "long", lev: 5, qty: 1000 }) }],
  ["A", at(d, "09:11"), { act: c => out.casStockOrder(c.w, c.house, "buy", "linetower", 500, Math.round(c.house.stk.px.linetower * 0.9), c.day, c.t) }],
  ["A", at(d, "09:12"), { act: c => out.casStockOrder(c.w, c.house, "stop", "handbrain", 500, Math.round(c.house.stk.px.handbrain * 0.9), c.day, c.t) }],
];
const twCrash = (d, from, to) => [{ mk: "tw", id: "islandforge", day: d, from, to, f: 0.75 }, { mk: "tw", id: "handbrain", day: d, from, to, f: 0.75 }, { mk: "tw", id: "linetower", day: d, from, to, f: 0.85 }, { mk: "tw", id: "bigassembly", day: d, from, to, f: 1.25 }];
const usCrash = (d, from, to) => [{ mk: "us", id: "greeneye", day: d, from, to, f: 0.75 }, { mk: "us", id: "redclaw", day: d, from, to, f: 1.25 }, { mk: "us", id: "nightindex", day: d, from, to, f: 0.75 }];
const D1 = "2026-12-16", D2 = "2026-12-17", D3 = "2026-12-18", D4 = "2026-12-21";
export const SC = {
  tw_minutes: { crash: twCrash(D1, 45, 55), seq: [["B", at(D1, "09:05")], ...dayTrade(D1), ...range(D1, "09:13", "10:30", 1), ...range(D1, "10:35", "14:30", 5), ["M", at(D1, "14:31")], ["H", at(D1, "14:32")]] },
  tw_between: { crash: twCrash(D1, 60, 75), seq: [["B", at(D1, "09:05")], ...dayTrade(D1), ...range(D1, "09:20", "13:20", 10, "B"), ["B", at(D1, "13:35")], ["A", at(D1, "13:40")], ["M", at(D1, "13:41")], ["H", at(D1, "13:42")]] },
  tw_between_open: { crash: twCrash(D1, 60, 75), seq: [["B", at(D1, "09:05")], ...dayTrade(D1), ["B", at(D1, "10:20")], ["A", at(D1, "10:30")], ["M", at(D1, "10:31")], ["H", at(D1, "10:32")]] },
  day_roll_other_first: { crash: twCrash(D1, 60, 75), seq: [["B", at(D1, "09:05")], ...dayTrade(D1), ["B", at(D1, "13:45")], ["B", at(D2, "04:59")], ["B", at(D2, "05:01")], ["A", at(D2, "05:02")], ["M", at(D2, "05:03")], ["H", at(D2, "05:04")]] },
  day_roll_self_first: { crash: twCrash(D1, 60, 75), seq: [["B", at(D1, "09:05")], ...dayTrade(D1), ["B", at(D1, "13:45")], ["B", at(D2, "04:59")], ["A", at(D2, "05:02")], ["M", at(D2, "05:03")], ["H", at(D2, "05:04")]] },
  day_roll_crash_yday_end: { crash: twCrash(D1, 230, 269), seq: [["B", at(D1, "09:05")], ...dayTrade(D1), ["B", at(D1, "13:45")], ["B", at(D2, "09:30")], ["A", at(D2, "10:00")], ["M", at(D2, "10:01")]] },
  gap3_nobody: { crash: twCrash(D2, 60, 90), seq: [["B", at(D1, "09:05")], ...dayTrade(D1), ["B", at(D1, "13:45")], ["A", at(D4, "10:00")], ["M", at(D4, "10:01")], ["H", at(D4, "10:02")]] },
  gap3_others_daily: { crash: twCrash(D2, 60, 90), seq: [["B", at(D1, "09:05")], ...dayTrade(D1), ["B", at(D1, "13:45")], ["B", at(D2, "13:45")], ["B", at(D3, "13:45")], ["B", at(D4, "09:30")], ["A", at(D4, "10:00")], ["M", at(D4, "10:01")], ["H", at(D4, "10:02")]] },
  us_between: { crash: usCrash(D1, 1060, 1080), seq: [["B", at(D1, "22:20")], ["A", at(D1, "22:35"), { act: c => out.casStockOrder(c.w, c.house, "sell", "greeneye", 500, c.house.stk.px.greeneye * 1.05, c.day, c.t) }], ["M", at(D1, "22:36")], ["H", at(D1, "22:37")], ["B", at(D1, "23:15")], ["A", at(D1, "23:30")], ["M", at(D1, "23:31")], ["H", at(D1, "23:32")]] },
  us_minutes: { crash: usCrash(D1, 1060, 1070), seq: [["B", at(D1, "22:20")], ...range(D1, "22:30", "23:30", 1), ["M", at(D1, "23:31")], ["H", at(D1, "23:32")]] },
  us_close_then_roll: { crash: usCrash(D1, 1380, 1400), seq: [["B", at(D1, "22:20")], ["A", at(D1, "22:35")], ["B", at(D2, "04:50")], ["B", at(D2, "05:01")], ["A", at(D2, "05:02")], ["M", at(D2, "05:03")], ["H", at(D2, "05:04")]] },
  null_doc_sameday: { crash: twCrash(D1, 60, 75), seq: [["B", at(D1, "09:05")], ...dayTrade(D1), ["B", at(D1, "10:20")], ["A", at(D1, "10:30"), { nullTw: true, nullUs: true }], ["A", at(D1, "10:40")], ["M", at(D1, "10:41")]] },
  null_doc_yesterday: { crash: twCrash(D1, 60, 75), seq: [["B", at(D1, "09:05")], ...dayTrade(D1), ["B", at(D1, "13:45")], ["B", at(D2, "05:01")], ["A", at(D2, "05:02"), { nullTw: true, nullUs: true }], ["A", at(D2, "05:10")], ["M", at(D2, "05:11")]] },
  stale_cache: { crash: twCrash(D1, 60, 75), seq: [["B", at(D1, "09:05")], ...dayTrade(D1), ["B", at(D1, "10:20")], ["A", at(D1, "10:30"), { twT: at(D1, "09:50") }], ["A", at(D1, "10:40")]] },
};
// 胖的跟打包的各走壹遍，每碰壹次就比壹次
export async function runScenario(base, sc) {
  CRASH.length = 0; CRASH.push(...sc.crash);
  const copy = () => ({ house: base.house, wallets: { ...base.wallets } }), fat = copy(), packed = copy();
  let n = 0;
  for (const [who, t, o] of sc.seq) {
    await touch(fat, who, t, "fat", o || {});
    await touch(packed, who, t, "pack", o || {});
    const d = worldDiff(fat, packed);
    if (d.length) return { diffs: d.slice(0, 5), at: n };
    n++;
  }
  const ns = JSON.parse(packed.house).npcStock;
  return { diffs: [], touches: n, packedAsString: /"serZ"|"pastZ"/.test(packed.house), npcHeld: Object.values((ns && ns.p) || {}).filter(x => Object.keys(x.own).length).length };
}
