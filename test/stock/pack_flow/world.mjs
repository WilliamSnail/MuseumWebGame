// 假行情、假世界、「碰壹次錢包」。胖的（fat）照原樣存莊家，打包的（pack）存之前打包、讀進來解開。
const im = f => import(new URL("../../../functions/shared/" + f, import.meta.url).href);
const { step } = await import(process.env.PACK_STEP);
export const { NUM } = await im("core/config.js");
const tw_ = await im("stock/tw.js"), out = await im("stock/out.js"), lev = await im("stock/lev.js"), logic = await im("core/logic.js");
const pk = await im("stock/pack.js"); NUM.casino.stock.packHouse = true;
const wal = await im("casino/wallet.js"), copy = await im("casino/copy.js"), fund = await im("casino/fund.js"), flv = await im("casino/fund_lev.js"), nav = await im("casino/fund_nav.js"), core = await im("bank/core.js");
export const M = { tw_, out, lev, logic, wal, copy, fund, flv, nav, core };
NUM.casino.stockLev.levByCredit = [[0, 5]];
export const at = (day, hm) => Date.parse(day + "T" + hm + ":00+08:00");
const dayAdd = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const wd = d => new Date(d + "T00:00:00Z").getUTCDay();

// ---------- 假行情 ----------
export const IDS = { tw: tw_.TW_IDS, us: tw_.US_IDS };
export const CRASH = []; // { mk, id, day, from, to, f }
export let CAL_START = "2026-12-01";
export const setCal = d => { CAL_START = d; closeMemo.clear(); };
const trading = (mk, d) => wd(d) >= 1 && wd(d) <= 5 && !(mk === "us" && tw_.usHoliday(d));
const hash = s => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };
const relAt = (mk, id, d, i) => {
  let r = 1 + 0.012 * Math.sin(i / 23 + 6.28 * hash(id + d)) * Math.min(1, i / 30) + 0.001 * (hash(id + d + i) - 0.5);
  for (const c of CRASH) if (c.mk === mk && c.id === id && c.day === d && i >= c.from && i <= c.to) r *= c.f;
  return Math.round(r * 1e5) / 1e5;
};
const lenOf = (mk, d) => tw_.mkLen(mk, d);
const closeMemo = new Map();
function closePx(mk, id, d) { // d（含）以前最後一個交易日的收盤
  const k = mk + id + d; if (closeMemo.has(k)) return closeMemo.get(k);
  let v;
  if (d < CAL_START) v = mk === "tw" ? 500 : 170;
  else { const p = closePx(mk, id, dayAdd(d, -1)); v = trading(mk, d) ? Math.round(p * relAt(mk, id, d, lenOf(mk, d) - 1) * 100) / 100 : p; }
  closeMemo.set(k, v); return v;
}
const daySer = (mk, id, d, upto) => { const a = []; const s = mk === "us" ? tw_.usStartIdx(d) : 0; for (let i = 0; i <= upto; i++) a.push(i < s ? 1 : relAt(mk, id, d, i)); return a; };
const docMemo = new Map();
export function docAt(mk, t) {
  let d = mk === "us" ? tw_.usTradeDay(t) : logic.taipeiDay(t);
  const idxOf = x => (mk === "us" ? tw_.usIdx(t, x) : Math.floor((t - at(x, "09:00")) / 60000));
  while (!trading(mk, d) || idxOf(d) < (mk === "us" ? tw_.usStartIdx(d) : 0)) d = dayAdd(d, -1);
  const last = lenOf(mk, d) - 1, idx = Math.min(last, idxOf(d)), key = mk + d + "|" + idx + "|" + CRASH.length;
  if (docMemo.has(key)) return docMemo.get(key);
  const prevDays = []; for (let x = dayAdd(d, -1); prevDays.length < 5 && x >= CAL_START; x = dayAdd(x, -1)) if (trading(mk, x)) prevDays.push(x);
  const doc = tw_.twDocNew(d);
  doc.openIdx = mk === "us" ? tw_.usStartIdx(d) : 0;
  if (mk === "us") doc.fx = doc.fxLast = 32;
  for (const id of IDS[mk]) { doc.prevReal[id] = closePx(mk, id, dayAdd(d, -1)); doc.ser[id] = daySer(mk, id, d, idx); doc.lag[id] = 0; }
  prevDays.forEach((x, n) => {
    const ser = {}, prev = {}, close = {};
    for (const id of IDS[mk]) { prev[id] = closePx(mk, id, dayAdd(x, -1)); close[id] = closePx(mk, id, x); if (mk === "tw" || n === 0) ser[id] = daySer(mk, id, x, lenOf(mk, x) - 1); }
    doc.days[x] = { openIdx: mk === "us" ? tw_.usStartIdx(x) : 0, ser, close, prev };
    if (mk === "us") doc.days[x].fx = 32;
  });
  if (docMemo.size > 40) docMemo.clear();
  docMemo.set(key, doc); return doc;
}
const fxm = await im("stock/fx.js");
export const fxDocAt = t => { const day = fxm.fxGameDay(t), i = fxm.fxIdx(t), a = new Array(i + 1).fill(32000); return { days: { [day]: { ser: { fx_usdtwd: a }, gap: {} } }, day, idx: i, px: { fx_usdtwd: 32000 } }; };

// ---------- 世界與一次碰錢包 ----------
export const newWorld = day => {
  const house = wal.casHouseFix(wal.casHouseNew(), day).house; house.bankroll = 5e10;
  const wallets = {};
  for (const k of ["A", "M", "H", "B"]) { const w = wal.casWalletFix(wal.casWalletNew(), day); w.chips = 80000000; w.bond = w.bond || {}; w.bond.born = "2026-01-01"; wallets[k] = JSON.stringify(w); }
  return { house: JSON.stringify(house), wallets };
};
const rng = s => { let a = Math.floor(hash(s) * 4294967296); return () => { a = (a + 0x6D2B79F5) | 0; let x = Math.imul(a ^ (a >>> 15), 1 | a); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; };
export async function touch(world, who, t, variant, o = {}) {
  const day = logic.taipeiDay(t);
  logic.setRng(rng(who + t)); const realNow = Date.now; Date.now = () => t;
  try {
    const tw = o.nullTw ? null : docAt("tw", o.twT || t), us = o.nullUs ? null : docAt("us", o.usT || t);
    const hydrate = variant === "pack" ? h => { pk.casStkUnpack(h); } : null;
    const w = wal.casWalletFix(JSON.parse(world.wallets[who]), day);
    const r = await step({ w, hs: world.house, day, t, tw, us, fxDoc: fxDocAt(t), divDoc: null, sec: "seed", hydrate });
    const house = r.house, others = {};
    const also = who === "H" ? ["M"] : [];
    for (const k of also) others[k] = wal.casWalletFix(JSON.parse(world.wallets[k]), day);
    const res = o.act ? o.act({ w, house, day, t, others }) : null;
    if (res && res.ok === false) throw new Error("動作失敗 " + who + " " + res.reason);
    if (who === "H" && others.M) { fund.casFundRun(w, others.M, "M", house, day, t); flv.casFundLvRun(w, others.M, "M", "H", house, day, t); }
    for (const [k, x] of [[who, w], ...Object.entries(others)]) {
      if (x.cp && x.cp.lead) { copy.casCopyLeadMark(x, house, day); nav.casFundNavMark(x, house, day, t); }
      world.wallets[k] = JSON.stringify(x);
    }
    world.house = JSON.stringify(variant === "pack" ? pk.casStkPack(house) : house);
    return res;
  } finally { Date.now = realNow; }
}
// ---------- 比較：錢包逐欄、莊家解開以後逐欄（含每分鐘價）----------
export function diff(a, b, path = "", acc = []) {
  if (acc.length > 400) return acc;
  if (a && b && typeof a === "object" && typeof b === "object") { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) diff(a[k], b[k], path ? path + "." + k : k, acc); }
  else if (a !== b) acc.push([path, a, b]);
  return acc;
}
export function worldDiff(x, y) {
  const acc = [];
  for (const k of Object.keys(x.wallets)) diff(JSON.parse(x.wallets[k]), JSON.parse(y.wallets[k]), k, acc);
  diff(pk.casStkUnpack(JSON.parse(x.house)), pk.casStkUnpack(JSON.parse(y.house)), "", acc);
  return acc;
}
