// ================================================================
//  拚經濟小遊戲「追加預算」（決定 0200；規劃 docs/規劃/賭場/賭場規劃.md 第四節）
//  每天 3 張政策卡（照順序是穩、中、險）：選壹張開拚 → 第壹關成功後，收手（撥款入帳）或追加預算（撥款 ×mult、下壹關比較難，最多 stages 關）；
//  追加失敗 ＝ 石沉大海（這次的撥款沒撥下來），但是對外面世界的效果照爆掉前那筆的 bustWorld% 算（決定 0205）。數字都在 NUM.casino.econCard，開拚次數、油水、券、凍結照舊用 NUM.casino.econ。
//  錢怎麼走（守恆）：
//    收手：博物館資金 → 莊家（econWin，決定 0056），× 景氣 × 政策 × 凍結（跟簡單版壹樣）。
//    追加中：還沒動錢，只記在錢包 w.ec.run。
//    第壹關失敗：莊家沉 0～sinkR × losePer 到海底（econSea），或 econ.lootPct% 流給按的人（econLoot，油水）。跟簡單版壹樣。
//    追加爆掉：莊家沉 0～sinkR × losePer 到海底，沒有油水（油水跟追加無關，刷籌碼的人追加再多也不會多拿）。
//  換日還沒收手的：下次碰到錢包時自動收手（設好就走）。
//  全館的成績（壹人壹票）記在莊家 house.ecd（今天每張卡）、house.ecw（這週）；換日時 casEconDaily：
//    全館今天撥最多的那張卡 → 明天的政策（house.pol）；每張卡的成績 → 推卡標的市場的景氣（house.ecp，shared/world/core.js 的 wmTick 讀）；
//    換週 → 本週全館的結果（好、普通、爛）存在 house.ecw.res，好、爛推共同因子。
//  純函式：亂數用參數 rnd（預設 RNG）；「今天」從參數來；uid 只存雜湊。不碰網路和 DOM。
// ================================================================
import { NUM } from "../core/config.js";
import { RNG, hashStr, mulberry32 } from "../core/logic_base.js";
import { casCount, casHouseMove } from "./book.js";
import { CAS_FX_TEXT, casFxMul, casFxPolicy } from "./gdp.js";
import { CAS_ECON } from "./text.js";
import { casFill, casNum } from "./core.js";
import { casEconBudgetPct, casEconFix } from "./econ.js";
import { casWkEcon } from "./week.js";
import { WORLD_MARKETS } from "../world/markets.js";
import { wmEconList, wmEconPct } from "../world/core.js";

const eckC = () => NUM.casino.econCard;
const eckBox = v => !!v && typeof v === "object" && !Array.isArray(v);
const eckN = v => (Number.isFinite(+v) ? Math.max(0, Math.floor(+v)) : 0);
const eckClamp = (x, a, b) => Math.min(b, Math.max(a, x));
const eckDayOk = d => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d);
const eckMk = id => (WORLD_MARKETS.some(m => m.id === id) ? id : null);
const eckLen = s => [...String(s)].length;
// 這週的週壹（台灣 05:00 換日後的「今天」）
export function casEconMonday(day) { const t = Date.parse(day + "T00:00:00Z"), wd = (new Date(t).getUTCDay() + 6) % 7; return new Date(t - wd * 86400000).toISOString().slice(0, 10); }
const eckUid = uid => "h" + hashStr(String(uid || "")).toString(36);
export const ECON_CARD_FX = ["tourism", "cellar", "grant", "tighten"];

// ---------- 今天的 3 張卡 ----------
// policy：當天 dN.json 的 policy（排程寫，打包進 day_data.js）；不是 3 張都合格就用常備卡（舊的八個口號，照日期挑，全館看到的壹樣）。
// 回 [{ i, tier, title, line, fx, market, stock }]
export function casEconCardOk(p) {
  if (!eckBox(p) || typeof p.title !== "string" || typeof p.line !== "string") return false;
  const t = p.title.trim(), l = p.line.trim();
  if (!t || !l || eckLen(t) > 14 || eckLen(l) > 40) return false;
  if (p.fx != null && !ECON_CARD_FX.includes(p.fx)) return false;
  if (p.market != null && !eckMk(p.market)) return false;
  return true;
}
export function casEconCards(day, policy) {
  const C = eckC(), T = C.tiers, n = T.length;
  if (Array.isArray(policy) && policy.length >= n && policy.slice(0, n).every(casEconCardOk))
    return policy.slice(0, n).map((p, i) => { const fx = p.fx || null; return { i, tier: T[i].key, title: p.title.trim(), line: p.line.trim(), fx, market: eckMk(p.market) || (fx && C.fxMarket[fx]) || C.push.fallback, stock: false }; });
  const pool = CAS_ECON.policies.map((t, k) => ({ title: t, line: CAS_ECON.stockLine, fx: NUM.casino.gdp.policyFx[k] || null })).concat(CAS_ECON.stockCards || []), all = pool.length, pick = []; // 舊的口號＋常備卡（12-18 審查：八句壹週就看完）
  const r = mulberry32(hashStr("econCard|" + day)); // 只用 hashStr 取餘數，相鄰幾天會挑到差不多的卡
  for (let g = 0; pick.length < Math.min(n, all) && g < 200; g++) { const k = Math.floor(r() * all); if (!pick.includes(k)) pick.push(k); }
  return pick.map((k, i) => { const p = pool[k], fx = p.fx || null; return { i, tier: T[i].key, title: p.title, line: p.line || CAS_ECON.stockLine, fx, market: eckMk(p.market) || (fx && C.fxMarket[fx]) || C.push.fallback, stock: true }; });
}
// 第 stage 關（1 起）過關的機率 %；bonus 是中卡「跟風」加減的（casEconBonus），只加在第 2 關以後
export function casEconOdds(card, stage, bonus = 0) {
  const C = eckC(), t = C.tiers[card];
  if (!t || stage < 1 || stage > C.stages) return 0;
  const top = t.perk === "top" && stage === C.stages ? +t.topOdds || 0 : 0; // 險卡「翻身」：最後壹關成功率再加（12-18 審查：只拉倍數時最後壹關是虧的）
  return stage === 1 ? t.p1 : eckClamp((+t.q[stage - 2] || 0) + (+bonus || 0) + top, 5, 95);
}
// 中卡「跟風」：今天全館這張卡追加成功 − 爆掉，夾 ±crowdMax
export function casEconBonus(house, day, card) {
  const t = eckC().tiers[card], D = house && eckBox(house.ecd) && house.ecd.day === day ? house.ecd : null, c = D && Array.isArray(D.c) ? D.c[card] : null;
  if (!t || t.perk !== "crowd" || !c) return 0;
  return eckClamp(eckN(c.ok) - eckN(c.bust), -t.crowdMax, t.crowdMax);
}
// 穩卡「保底」：從第 2 關往上追加爆掉，還撥第 2 關撥款的 floorPct%（不乘倍率的數字）
export function casEconFloor(card, stage) {
  const t = eckC().tiers[card];
  return t && t.perk === "floor" && stage >= 2 ? Math.floor(t.a1 * t.mult * t.floorPct / 100) : 0;
}

// ---------- 錢包裡這次在拚的 w.ec.run ----------
function eckRun(e) {
  const C = eckC(), r = e.run;
  if (!eckBox(r) || !eckDayOk(r.day) || !(r.card >= 0 && r.card < C.tiers.length) || !(r.stage >= 1 && r.stage <= C.stages) || !(eckN(r.pend) > 0)) { e.run = null; return null; }
  r.card = Math.floor(r.card); r.stage = Math.floor(r.stage); r.pend = Math.min(C.runCap, eckN(r.pend));
  r.title = typeof r.title === "string" ? r.title : ""; r.fx = ECON_CARD_FX.includes(r.fx) ? r.fx : null; r.market = eckMk(r.market) || C.push.fallback;
  return r;
}
// 撥款顯示的數字：× 景氣 × 政策（凍結收手時才算）
const eckShow = (house, day, raw) => Math.floor(raw * casFxMul(house) * casFxPolicy(house, day, "econ"));
const eckMultAt = (card, next) => { const t = eckC().tiers[card]; return t.perk === "top" && next === eckC().stages ? t.topMult : t.mult; }; // 險卡「翻身」：最後壹關倍數不同
const eckNext = run => Math.min(eckC().runCap, Math.floor(run.pend * eckMultAt(run.card, run.stage + 1)));
// 台詞照關數輪：同壹個人同壹天同壹關拚到的句子固定（不用亂數，重開也壹樣）
const eckPick = (list, key) => (Array.isArray(list) && list.length ? list[hashStr(key) % list.length] : "");

// ---------- 全館的成績（莊家）----------
const eckCardsNew = n => Array.from({ length: n }, () => ({ n: 0, paid: 0, p: {}, ok: 0, bust: 0 }));
function eckDayFix(house, day) {
  const n = eckC().tiers.length;
  if (!eckBox(house.ecd) || house.ecd.day !== day) house.ecd = { day, c: eckCardsNew(n), m: [], fx: [], t: [], more: 0, bust: 0, top: 0 };
  const d = house.ecd;
  for (const k of ["more", "bust", "top"]) d[k] = eckN(d[k]);
  if (!Array.isArray(d.c) || d.c.length !== n) d.c = eckCardsNew(n);
  for (const k of ["m", "fx", "t"]) if (!Array.isArray(d[k])) d[k] = [];
  return d;
}
function eckWeekFix(house, day) {
  const wk = casEconMonday(day);
  if (!eckBox(house.ecw)) house.ecw = { wk, n: 0, paid: 0, p: {}, res: {} };
  const W = house.ecw;
  if (!eckBox(W.p)) W.p = {};
  if (!eckBox(W.res)) W.res = {};
  W.n = eckN(W.n); W.paid = eckN(W.paid);
  if (!eckDayOk(W.wk)) W.wk = wk;
  return W;
}
// 壹次拚完（收手、第壹關失敗、爆掉）記壹筆：raw 是「對世界的效果」，不乘倍率的撥款（第壹關失敗是 0；爆掉是爆掉前那筆的 bustWorld%，決定 0205）；stop 是不是收手（最高關只算收手的）
function eckRecord(house, run, uid, raw, stop) {
  const k = eckUid(uid);
  if (!(eckBox(house.ecd) && eckDayOk(house.ecd.day) && house.ecd.day > run.day)) { // 換日結算過了就不記那天的（推力、政策已經算好）
    const d = eckDayFix(house, run.day), c = d.c[run.card];
    c.n = eckN(c.n) + 1; c.paid = eckN(c.paid) + raw;
    const me = Array.isArray(c.p[k]) ? c.p[k] : [0, 0]; c.p[k] = [eckN(me[0]) + 1, eckN(me[1]) + raw];
    d.m[run.card] = run.market; d.fx[run.card] = run.fx; d.t[run.card] = run.title;
    d.top = Math.max(d.top, stop ? run.stage : 0); // 收手的最高關
  }
  const W = eckWeekFix(house, run.day);
  if (W.wk === casEconMonday(run.day)) { W.n += 1; W.paid += raw; W.p[k] = 1; }
}
// 那壹天用的門檻（好、爛）：換門檻的那週壹開始才換，拚到壹半的不換
function eckBand(day) { const K = eckC().week; return K.prev && eckDayOk(day) && day < K.since ? K.prev : K; }
// 本週的結果：up 好、flat 普通、down 爛
export function casEconWeekRes(W) {
  const C = eckC().week, n = eckN(W && W.n), ppl = W && eckBox(W.p) ? Object.keys(W.p).length : 0;
  if (n < C.minRuns || ppl < C.minPeople) return "flat";
  const idx = eckN(W.paid) / n, B = eckBand(W.wk);
  return idx >= B.good ? "up" : idx <= B.bad ? "down" : "flat";
}

// ---------- 收手（含自動收手）----------
// 自己的紀錄（只給自己看、只當稱號，不發籌碼）：歷來最高收在第幾關、今天最高、連續幾天有收手
function eckMine(w, e, day, stage) {
  e.best = Math.max(eckN(e.best), stage);
  if (w && w.st) w.st.econBest = Math.max(eckN(w.st.econBest), stage); // 賭場成就（CAS_ACH 的 econBest）看這個
  if (e.tday !== day) { e.tday = day; e.ts = 0; }
  e.ts = Math.max(eckN(e.ts), stage);
  if (e.sday !== day) { const y = new Date(Date.parse(day + "T00:00:00Z") - 86400000).toISOString().slice(0, 10); e.sn = e.sday === y ? eckN(e.sn) + 1 : 1; e.sday = day; }
}
// 賭場每週收藏的「追加到第 deepAt 關」：成功追加到那關，那天算壹次（e.dday 記哪天算過）。回 true＝這次有算
function eckDeep(w, e, day, stage) {
  const at = eckC().deepAt;
  if (!(at > 0) || stage < at || e.dday === day) return false;
  e.dday = day; casWkEcon(w, true);
  return true;
}
// today：真的今天（自動收手是昨天的場，錢從今天的館方預算出，成數照今天的，也只鎖今天的）
function eckPay(w, house, day, uid, run, rnd, lines, floor, world, today = day) {
  const E = NUM.casino.econ, e = w.ec, before = house.bankroll;
  let amount = eckShow(house, day, run.pend);
  const pct = casEconBudgetPct(house, today, true), dead = pct <= 0, frozen = !dead && pct < 100 && house.budget <= 0, tight = !dead && !frozen && pct < 100; // 決定 0202：低於 tightAt 照剩多少打折
  if (pct < 100) amount = Math.floor(amount * pct / 100);
  casHouseMove(house, "econWin", amount);
  house.budget -= amount;
  e.wins++; casCount(house, "econWin");
  eckRecord(house, run, uid, floor ? Math.max(run.pend, eckN(world)) : run.pend, !floor);
  if (!floor) eckMine(w, e, run.day, run.stage);
  e.run = null;
  const out = { amount, frozen, dead, tight: tight ? pct : 0, ticket: false, rescued: false };
  if (dead) lines.push(CAS_ECON.okDead); else if (frozen) lines.push(CAS_ECON.okFrozen); else if (tight) lines.push(casFill(CAS_ECON.okTight, { p: pct }));
  if (typeof rnd === "function" && rnd() * 100 < E.ticketPct && w.pk && w.pk.opened > 0) { w.tickets += 1; out.ticket = true; lines.push(CAS_ECON.okTicket); }
  if (before < 0 && house.bankroll >= 0) { out.rescued = true; e.rescues++; lines.push(CAS_ECON.okRescue, CAS_ECON.okRescueSub); }
  return out;
}
// 換日還沒收手的：自動收手（不抽券）。回 null 或 { amount, line }
export function casEconSettle(w, house, day, uid) {
  const e = casEconFix(w, day), run = eckRun(e);
  if (!run || run.day === day) return null;
  const lines = [], r = eckPay(w, house, run.day, uid, run, null, lines, false, 0, day);
  return Object.assign(r, { card: run.card, stage: run.stage, line: casFill(CAS_ECON.cardAuto, { n: casNum(r.amount) }), lines });
}
// 失敗（第壹關或爆掉）：莊家沉壹點到海底；loot 為 true 才可能撈到油水
function eckSink(w, house, e, rnd, loot, lines) {
  const E = NUM.casino.econ, C = eckC();
  const r = Math.min(C.sinkR, Math.floor(rnd() * (C.sinkR + 1))), amt = r * E.losePer;
  const got = loot && amt > 0 && rnd() * 100 < E.lootPct;
  casHouseMove(house, got ? "econLoot" : "econSea", -amt);
  e.fails++; casCount(house, "econFail");
  lines.push(amt > 0 ? casFill(CAS_ECON.failSink, { n: casNum(amt) }) : CAS_ECON.failNone);
  if (got) { w.chips += amt; e.loot += amt; if (w.st) w.st.chipsMax = Math.max(eckN(w.st.chipsMax), w.chips); lines.push(casFill(CAS_ECON.failLoot, { n: casNum(amt) })); }
  else house.sea += amt;
  return { sink: got ? 0 : amt, loot: got ? amt : 0 };
}

// ---------- 畫面要的 ----------
function eckPerkText(house, day, i) {
  const t = eckC().tiers[i], P = CAS_ECON.perks || {};
  if (!t || !P[t.perk]) return "";
  if (t.perk === "floor") return casFill(P.floor, { n: casNum(eckShow(house, day, casEconFloor(i, 2))) });
  if (t.perk === "crowd") { const b = casEconBonus(house, day, i); return casFill(P.crowd, { b: (b > 0 ? "+" : "") + b, m: t.crowdMax }); }
  return casFill(P.top, { x: t.topMult, o: +t.topOdds || 0 });
}
// 拚經濟的劇情接口：week.json 的 econArc 三版各一行，照上一週的結果挑一版。last：up／flat／down；沒有紀錄（上週沒什麼人拚）算普通。沒寫回空字串
export const casEconArc = (week, last) => String((week && week.econArc && week.econArc[last || "flat"]) || "");

export function casEconCardView(w, house, day, cards) {
  const C = eckC(), E = NUM.casino.econ, e = casEconFix(w, day), run = eckRun(e), list = Array.isArray(cards) && cards.length ? cards : casEconCards(day, null);
  const mkName = id => { const m = WORLD_MARKETS.find(x => x.id === id); return m ? m.name : ""; };
  const W = eckBox(house && house.ecw) && house.ecw.wk === casEconMonday(day) ? house.ecw : null, D = eckBox(house && house.ecd) && house.ecd.day === day ? house.ecd : null;
  const ppl = D && Array.isArray(D.c) ? new Set(D.c.flatMap(c => (c && eckBox(c.p) ? Object.keys(c.p) : []))).size : 0;
  return {
    left: Math.max(0, E.perDay - e.n), perDay: E.perDay, stages: C.stages,
    today: D && ppl >= C.crowdMin ? { runs: D.c.reduce((a, c) => a + eckN(c && c.n), 0), more: eckN(D.more), bust: eckN(D.bust), top: eckN(D.top), people: ppl } : null, // 今天全館的進度：人少不給
    cards: list.map((c, i) => ({ i, tier: c.tier, tierName: CAS_ECON.tiers[c.tier] || "", title: c.title, line: c.line, fx: c.fx, fxText: c.fx ? CAS_FX_TEXT[c.fx] || "" : "", market: c.market, marketName: mkName(c.market), marketPct: wmEconPct(house, c.market), stock: !!c.stock, odds: casEconOdds(i, 1), pend: eckShow(house, day, C.tiers[i].a1), mult: C.tiers[i].mult, perk: C.tiers[i].perk || null, perkName: CAS_ECON.perkName[C.tiers[i].perk] || "", perkText: eckPerkText(house, day, i) })),
    me: { best: eckN(e.best), today: e.tday === day ? eckN(e.ts) : 0, streak: e.sday === day || e.sday === new Date(Date.parse(day + "T00:00:00Z") - 86400000).toISOString().slice(0, 10) ? eckN(e.sn) : 0, deepAt: C.deepAt, deepToday: e.dday === day },
    // 錢照開拚那天算：之前開的那場，畫面寫多少就撥多少（eckPay 也是）
    run: run ? { card: run.card, tier: C.tiers[run.card].key, title: run.title, stage: run.stage, pend: eckShow(house, run.day, run.pend), today: run.day === day, nextOdds: run.stage < C.stages ? casEconOdds(run.card, run.stage + 1, casEconBonus(house, run.day, run.card)) : 0, nextPend: run.stage < C.stages ? eckShow(house, run.day, eckNext(run)) : 0, mult: run.stage < C.stages ? eckMultAt(run.card, run.stage + 1) : 0, floor: run.stage < C.stages ? eckShow(house, run.day, casEconFloor(run.card, run.stage)) : 0, perkText: eckPerkText(house, run.day, run.card), canMore: run.day === day && run.stage < C.stages && house.budget > 0 } : null,
    budgetPct: casEconBudgetPct(house, day), budget: Math.floor(+house.budget || 0), budgetLine: NUM.casino.econ.tightAt, // 決定 0202：博物館資金低於 tightAt，成功只撥這麼多 %（100 ＝ 照舊）
    outside: wmEconList(house).slice(0, 4), // 拚經濟推到外面的：集團股基本價動了幾 %（畫價、景氣跟著）
    week: { band: W ? casEconWeekRes(W) : "flat", ready: !!W && eckN(W.n) >= C.week.minRuns && Object.keys(W.p).length >= C.week.minPeople, n: W ? eckN(W.n) : 0, people: W && eckBox(W.p) ? Object.keys(W.p).length : 0, idx: W && eckN(W.n) ? Math.floor(eckN(W.paid) / eckN(W.n)) : 0, good: eckBand(casEconMonday(day)).good, bad: eckBand(casEconMonday(day)).bad, minRuns: C.week.minRuns, minPeople: C.week.minPeople, last: house && eckBox(house.ecw) && eckBox(house.ecw.res) ? house.ecw.res[casEconMonday(new Date(Date.parse(casEconMonday(day) + "T00:00:00Z") - 86400000).toISOString().slice(0, 10))] || null : null },
  };
}

// ---------- 開拚、追加、收手 ----------
// 都回 { ok:false, reason }（什麼都沒改，除了自動收手 auto），或 { ok:true, … lines, left, auto }
const eckBase = (w, house, day, e, auto) => ({ left: Math.max(0, NUM.casino.econ.perDay - e.n), auto: auto || null, houseAfter: house.bankroll, budgetAfter: house.budget, seaAfter: house.sea });
export function casEconStart(w, house, day, uid, cardIdx, cards, rnd = RNG) {
  const C = eckC(), E = NUM.casino.econ;
  if (!C || !C.on || typeof rnd !== "function") return { ok: false, reason: "沒有這個設定" };
  const auto = casEconSettle(w, house, day, uid), e = casEconFix(w, day);
  if (eckRun(e)) return { ok: false, reason: CAS_ECON.cardBusy, auto };
  if (e.n >= E.perDay) return { ok: false, reason: CAS_ECON.none, auto };
  const list = Array.isArray(cards) && cards.length ? cards : casEconCards(day, null), k = Math.floor(+cardIdx), card = list[k], tier = C.tiers[k];
  if (!card || !tier) return { ok: false, reason: CAS_ECON.cardBad, auto };
  e.n++; casWkEcon(w, false);
  const lines = CAS_ECON.cheer.slice();
  const run = { day, card: k, stage: 1, pend: tier.a1, title: card.title, fx: card.fx || null, market: card.market || C.push.fallback };
  if (rnd() * 100 < tier.p1) {
    e.run = run;
    lines.push(casFill(CAS_ECON.cardOk, { policy: card.title, stage: 1 }), casFill(CAS_ECON.cardPend, { n: casNum(eckShow(house, day, run.pend)) }), eckPick(CAS_ECON.cardOkBy[1], day + "|" + uid + "|" + e.n + "|ok"));
    return Object.assign(eckBase(w, house, day, e, auto), { ok: true, win: true, bust: false, card: k, stage: 1, pend: eckShow(house, day, run.pend), lines });
  }
  lines.push(CAS_ECON.failBudget, CAS_ECON.failBudget, eckPick(CAS_ECON.cardFailBy[1], day + "|" + uid + "|" + e.n + "|f"));
  const s = eckSink(w, house, e, rnd, true, lines);
  eckRecord(house, run, uid, 0);
  lines.push(CAS_ECON.failEnd);
  return Object.assign(eckBase(w, house, day, e, auto), { ok: true, win: false, bust: false, card: k, stage: 1, pend: 0, sink: s.sink, loot: s.loot, lines });
}
// 送給網頁的結果（functions/casino/core.js 的 econCardDo、開發用的假伺服器共用）。op 是真的做了什麼：過了換日才按追加的，是把昨天那場收手
export const casEconRes = (op, r, ach) => ({ ach, op: r.late ? "stop" : op, win: !!r.win, bust: !!r.bust, stage: r.stage, card: r.card, pend: r.pend || 0, amount: r.amount || 0, lost: r.lost || 0, floor: r.floor || 0, world: r.world || 0, sink: r.sink || 0, loot: r.loot || 0, ticket: !!r.ticket, rescued: !!r.rescued, auto: r.auto ? r.auto.line : null, lines: r.lines });
// 過了換日才按收手、追加：昨天那場剛剛自動收手了，就回「收手成功」（不擲）。
// 不能回 ok: false：伺服器那樣就不寫回，下次讀到的還是昨天那場，網頁會壹直卡在那裡（12-25）
const eckLate = (w, house, day, e, auto) => Object.assign(eckBase(w, house, day, e, auto), { ok: true, late: true, card: auto.card, stage: auto.stage, amount: auto.amount, frozen: auto.frozen, dead: auto.dead, tight: auto.tight, ticket: false, rescued: auto.rescued, lines: auto.lines });
export function casEconMore(w, house, day, uid, rnd = RNG) {
  const C = eckC();
  if (!C || !C.on || typeof rnd !== "function") return { ok: false, reason: "沒有這個設定" };
  const auto = casEconSettle(w, house, day, uid), e = casEconFix(w, day), run = eckRun(e);
  if (!run) return auto ? eckLate(w, house, day, e, auto) : { ok: false, reason: CAS_ECON.cardNoRun };
  if (run.stage >= C.stages) return { ok: false, reason: CAS_ECON.cardTop, auto };
  if (house.budget <= 0) return { ok: false, reason: CAS_ECON.cardFrozen, auto };
  if (!(eckBox(house.ecd) && eckDayOk(house.ecd.day) && house.ecd.day > run.day)) eckDayFix(house, run.day).more += 1; // 今天全館追加了幾次（成功、爆掉都算）
  const lines = [CAS_ECON.failBudget, casFill(CAS_ECON.cardMore, { x: eckMultAt(run.card, run.stage + 1) })], key = day + "|" + uid + "|" + e.n + "|" + (run.stage + 1);
  const live = !(eckBox(house.ecd) && eckDayOk(house.ecd.day) && house.ecd.day > run.day), dc = live ? eckDayFix(house, run.day).c[run.card] : null;
  if (rnd() * 100 < casEconOdds(run.card, run.stage + 1, casEconBonus(house, run.day, run.card))) {
    if (dc) dc.ok = eckN(dc.ok) + 1;
    run.pend = eckNext(run); run.stage++;
    lines.push(casFill(CAS_ECON.cardOk, { policy: run.title, stage: run.stage }), casFill(CAS_ECON.cardPend, { n: casNum(eckShow(house, day, run.pend)) }), eckPick(CAS_ECON.cardOkBy[run.stage], key + "|ok"));
    const deep = eckDeep(w, e, run.day, run.stage);
    if (deep) lines.push(casFill(CAS_ECON.deepGot, { n: C.deepAt }));
    return Object.assign(eckBase(w, house, day, e, auto), { ok: true, win: true, bust: false, card: run.card, stage: run.stage, pend: eckShow(house, day, run.pend), deep, lines });
  }
  const lost = eckShow(house, day, run.pend);
  e.run = null;
  lines.push(CAS_ECON.failBudget, CAS_ECON.failBudget, eckPick(CAS_ECON.cardBustBy[run.stage + 1], key + "|b"), CAS_ECON.cardBust);
  const s = eckSink(w, house, e, rnd, false, lines);
  casCount(house, "econBust");
  if (live) { const d = eckDayFix(house, run.day); d.bust += 1; dc.bust = eckN(dc.bust) + 1; }
  const fl = casEconFloor(run.card, run.stage), world = Math.floor(run.pend * eckClamp(+C.bustWorld || 0, 0, 100) / 100); // 對世界的效果：錢沒撥下來也算
  let floor = 0;
  if (fl > 0) { const pl = [], r = eckPay(w, house, run.day, uid, Object.assign({}, run, { pend: fl }), null, pl, true, world); floor = r.amount; lines.push(casFill(CAS_ECON.cardFloor, { n: casNum(floor) }), ...pl); } // 保底：當成收手記（不抽券、不算自己的紀錄）
  else eckRecord(house, run, uid, world);
  if (world > 0) lines.push(casFill(CAS_ECON.cardWorld, { p: C.bustWorld }));
  e.run = null;
  lines.push(CAS_ECON.failEnd);
  return Object.assign(eckBase(w, house, day, e, auto), { ok: true, win: false, bust: true, card: run.card, stage: run.stage + 1, pend: 0, lost, floor, world, sink: s.sink, loot: 0, lines });
}
export function casEconStop(w, house, day, uid, rnd = RNG) {
  const C = eckC();
  if (!C || !C.on) return { ok: false, reason: "沒有這個設定" };
  const auto = casEconSettle(w, house, day, uid), e = casEconFix(w, day), run = eckRun(e);
  if (!run) return auto ? eckLate(w, house, day, e, auto) : { ok: false, reason: CAS_ECON.cardNoRun };
  const lines = [], stage = run.stage, card = run.card, r = eckPay(w, house, day, uid, run, rnd, lines);
  lines.unshift(casFill(CAS_ECON.cardStop, { n: casNum(r.amount) }));
  return Object.assign(eckBase(w, house, day, e, auto), { ok: true, card, stage, amount: r.amount, frozen: r.frozen, dead: r.dead, tight: r.tight, ticket: r.ticket, rescued: r.rescued, lines });
}

// ---------- 換日（shared/casino/wallet.js 的 casHouseDaily，在 whTick 之前）----------
// 1 全館今天撥最多的那張卡 → 明天的政策；2 每張卡的成績 → 推那張卡的市場（house.ecp，wmTick 讀）；3 換週 → 本週結果，好、爛推共同因子
// 回 { pol, push, week } 給測試和日報看；什麼都沒有就是 null
export function casEconDaily(house, day) {
  const C = eckC(); if (!C || !C.on || !eckDayOk(day)) return null;
  const out = { pol: null, push: null, week: null }, P = C.push;
  const held = eckBox(house.ecp) && eckBox(house.ecp.v) ? house.ecp : null; // 上次沒被算掉的推力：併進今天的，不丟掉
  const d = house.ecd, B = eckBand(d && d.day), old = B !== C.week, mid = old ? (B.good + B.bad) / 2 : P.mid, half = old ? (B.good - B.bad) / 2 : P.half;
  if (eckBox(d) && eckDayOk(d.day) && d.day < day && Array.isArray(d.c)) {
    let best = -1;
    d.c.forEach((c, i) => { if (eckN(c && c.paid) > 0 && (best < 0 || eckN(c.paid) > eckN(d.c[best].paid))) best = i; });
    if (best >= 0 && ECON_CARD_FX.includes(d.fx[best])) { house.pol = { idx: -1, fx: d.fx[best], day: d.day, name: String(d.t[best] || "") }; out.pol = house.pol; }
    const v = {};
    d.c.forEach((c, i) => {
      const ppl = c && eckBox(c.p) ? Object.values(c.p).filter(x => Array.isArray(x) && eckN(x[0]) > 0) : [];
      if (!ppl.length) return;
      const score = ppl.reduce((a, x) => a + eckN(x[1]) / eckN(x[0]), 0) / ppl.length, s = eckClamp((score - mid) / half, -1, 1);
      if (s < 0 && ppl.length < P.downPeople) return; // 往下推要多人（故意爆掉是壹個人能控制的）
      const mk = eckMk(d.m[i]) || P.fallback;
      v[mk] = (v[mk] || 0) + P.max * s * Math.min(1, ppl.length / P.full);
    });
    for (const k of Object.keys(v)) v[k] = Math.round(eckClamp(v[k], -P.max, P.max) * 1000) / 1000;
    if (Object.keys(v).some(k => v[k] !== 0)) {
      const all = Object.assign({}, v); if (held) for (const k of Object.keys(held.v)) all[k] = (all[k] || 0) + held.v[k];
      house.ecp = held && held.c ? { day, v: all, c: held.c } : { day, v: all }; out.push = v;
    }
  }
  if (held && eckBox(house.ecp)) house.ecp.day = day; // wmTick 只認今天的
  eckDayFix(house, day);
  const W = eckWeekFix(house, day), wk = casEconMonday(day);
  if (W.wk !== wk) {
    const res = casEconWeekRes(W);
    W.res[W.wk] = res;
    const keep = Object.keys(W.res).sort().slice(-C.week.keep); for (const k of Object.keys(W.res)) if (!keep.includes(k)) delete W.res[k];
    if (res !== "flat") { if (!eckBox(house.ecp)) house.ecp = { day, v: {} }; house.ecp.day = day; house.ecp.c = res === "up" ? C.week.cPush : -C.week.cPush; }
    out.week = { wk: W.wk, res, n: W.n, people: Object.keys(W.p).length };
    house.ecw = { wk, n: 0, paid: 0, p: {}, res: W.res };
  }
  return out.pol || out.push || out.week ? out : null;
}
