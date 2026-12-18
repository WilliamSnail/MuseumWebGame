// ================================================================
//  拚經濟（舊 Discord 21 點的玩法，決定 0052）
//  全館共用的莊家（大家共用的那份錢）跟著拚：成功了莊家賺，失敗了莊家的預算石沉大海。
//  舊的數字照搬：亂數 r 是 0～100 的整數；r > 30 成功，莊家 +r×30000（約 93 萬～300 萬）、約 8% 多一張大禮包券（要先開過今天的大禮包）；
//  否則失敗，莊家 -r×10000，約 55% 按的人撈到同額的籌碼（油水，這份是從莊家虧掉的那份流給他，所以兩邊加起來守恆）。
//  新的：一人一天最多 perDay 次（舊的沒有上限）；一天用台灣 05:00 換日。
//  莊家是負的（破產中）時拚回正：回 rescued，畫面說「把莊家拚回來了」。莊家的 houseReopen（換日還是負的，Yuga 借錢重開）不用改：拚回正之後就不會被借。
//  錢從哪裡來（翊文 11-10，決定 0056、0057）：成功時莊家多的那份從「博物館資金」（house.budget）扣；失敗時莊家虧的那份，被撈走的進錢包，
//  沒撈走的沉到「海底」（house.sea，翊文：「這個放到另一個地方」）。博物館資金、海底、莊家、錢包加起來不變（不再憑空生錢、憑空消失）。
//  博物館資金不夠可以是負的，只記帳，玩法先不變；兩個地方之後要接什麼再討論。
//  文字界線（決定 0048）：沒有真人名字、綽號、頭銜、政黨；失敗和撈油水的句子不接任何政策名字。
//  純函式：亂數用參數 rnd（預設 RNG，測試可以換）；「今天」從參數來。不碰網路和 DOM。
//  錢包欄位 ec：{ day, n 今天拚幾次, wins 累計成功, fails 累計失敗, loot 累計撈到的油水, rescues 累計把莊家拚回正 }；舊錢包沒有，這裡補。
// ================================================================
import { NUM } from "../core/config.js";
import { casCount, casHouseMove } from "./book.js";
import { CAS_FX_TEXT, casFxMul, casFxPolicy, casFxPolicyOn } from "./gdp.js";
import { CAS_ECON } from "./text.js";
import { casFill, casNum } from "./core.js";
import { RNG } from "../core/logic_base.js";
// 博物館資金夠不夠：撥款是平常的幾 %（決定 0202）。≤ budgetFloor 撥 0；≥ tightAt 撥 100；中間照「剩多少 ÷ tightAt」，最少 freezeKeep（≤ 0 就是舊的凍結）
// 給 day：壹天只算壹次（那天第壹筆撥款時的值，記在 house.ecbp），同壹天先拚、後拚的人打壹樣的折；lock 才寫（畫面只讀）
export function casEconBudgetPct(house, day, lock) {
  const L = house && house.ecbp; if (day && L && L.day === day && Number.isFinite(+L.p)) return +L.p;
  const p = casEconBudgetPctNow(house); if (day && lock && house) house.ecbp = { day, p };
  return p;
}
function casEconBudgetPctNow(house) {
  const C = NUM.casino.econ, b = Math.floor(+(house && house.budget) || 0);
  if (b <= C.budgetFloor) return 0;
  if (!(C.tightAt > 0) || b >= C.tightAt) return 100;
  return Math.max(Math.min(100, C.freezeKeep), Math.floor(100 * Math.max(0, b) / C.tightAt));
}

const ecBox = v => !!v && typeof v === "object" && !Array.isArray(v);
const ecNum = (v, d = 0) => (Number.isFinite(+v) ? Math.max(0, Math.floor(+v)) : d);
// 補欄位、換日歸零（壞資料也不丟錯）
export function casEconFix(w, day) {
  if (!ecBox(w.ec)) w.ec = { day, n: 0, wins: 0, fails: 0, loot: 0, rescues: 0 };
  const e = w.ec;
  if (e.day !== day) { e.day = day; e.n = 0; }
  for (const k of ["n", "wins", "fails", "loot", "rescues"]) e[k] = ecNum(e[k]);
  return e;
}
export const casEconLeft = (w, day) => Math.max(0, NUM.casino.econ.perDay - casEconFix(w, day).n);
// 畫面要的
export const casEconView = (w, day) => ({ left: casEconLeft(w, day), perDay: NUM.casino.econ.perDay });
// 一次的結果（只算數字和文字，不改錢包）：r 是 0～rMax 的整數
export function casEconRoll(rnd = RNG) {
  const C = NUM.casino.econ;
  const r = Math.min(C.rMax, Math.max(0, Math.floor(rnd() * (C.rMax + 1))));
  if (r > C.winAbove) {
    const policy = Math.min(CAS_ECON.policies.length - 1, Math.floor(rnd() * CAS_ECON.policies.length));
    const ticketRoll = rnd() * 100 < C.ticketPct;
    return { win: true, r, amount: r * C.winPer, policy, ticketRoll };
  }
  const lootRoll = rnd() * 100 < C.lootPct;
  return { win: false, r, amount: r * C.losePer, loot: lootRoll && r > 0 };
}
// 按一次「拚經濟」。回傳 { ok:false, reason }（什麼都沒改），或
// { ok:true, win, r, amount, policy（政策的號碼，失敗是 null）, loot（撈到的籌碼）, ticket（多一張券）, rescued, left, lines, houseBefore, houseAfter }
export function casEconPlay(w, house, day, rnd = RNG) {
  const C = NUM.casino.econ;
  if (!C || typeof rnd !== "function") return { ok: false, reason: "沒有這個設定" };
  const e = casEconFix(w, day);
  if (e.n >= C.perDay) return { ok: false, reason: CAS_ECON.none };
  const before = house.bankroll, x = casEconRoll(rnd);
  e.n++;
  const out = { ok: true, win: x.win, r: x.r, amount: x.amount, policy: null, loot: 0, ticket: false, rescued: false, houseBefore: before, budgetBefore: house.budget, seaBefore: house.sea };
  const lines = CAS_ECON.cheer.slice();
  // 景氣和政策的影響（11-14，規劃 2.7 節）：成功的撥款 × 景氣倍率（±10%）× 還有效的政策（多或少一成）
  if (x.win) { x.amount = Math.floor(x.amount * casFxMul(house) * casFxPolicy(house, day, "econ")); out.amount = x.amount; }
  // 預算凍結（翊文 11-13 同意方向，規劃 2.6 節）：博物館資金用完（≤ 0）的時候，成功也只撥平常的 freezeKeep%，不再把錢印出來
  // 12-18 起（決定 0202）：低於 tightAt 就照剩多少打折（casEconBudgetPct），≤ 0 是舊的凍結
  const pct = x.win ? casEconBudgetPct(house, day, true) : casEconBudgetPct(house), frozen = pct < 100 && house.budget <= 0, tight = pct < 100 && !frozen;
  const dead = x.win && house.budget <= C.budgetFloor; // 博物館資金低到硬下限：完全不撥款（不再欠館方更多）
  if (dead) { x.amount = 0; out.amount = 0; out.frozen = true; out.dead = true; }
  else if (x.win && pct < 100) { x.amount = Math.floor(x.amount * pct / 100); out.amount = x.amount; out.frozen = frozen; out.tight = tight ? pct : 0; }
  if (x.win) {
    casHouseMove(house, "econWin", x.amount);
    house.budget -= x.amount; // 從博物館資金撥過來
    e.wins++;
    casCount(house, "econWin");
    out.policy = x.policy;
    const fx = NUM.casino.gdp.policyFx[x.policy];
    if (fx) { house.pol = { idx: x.policy, fx, day }; out.fx = fx; }
    lines.push(casFill(CAS_ECON.okLine, { policy: CAS_ECON.policies[x.policy] }), casFill(CAS_ECON.okHouse, { n: casNum(x.amount) }));
    if (dead) lines.push(CAS_ECON.okDead);
    else if (frozen) lines.push(CAS_ECON.okFrozen);
    else if (tight) lines.push(casFill(CAS_ECON.okTight, { p: pct }));
    if (fx) lines.push(`政策效果：${CAS_FX_TEXT[fx]}，到明天。`);
    if (x.ticketRoll && w.pk && w.pk.opened > 0) { w.tickets += 1; out.ticket = true; lines.push(CAS_ECON.okTicket); } // 舊的：要先開過今天的大禮包
    if (before < 0 && house.bankroll >= 0) { out.rescued = true; e.rescues++; lines.push(CAS_ECON.okRescue, CAS_ECON.okRescueSub); }
  } else {
    casHouseMove(house, x.loot ? "econLoot" : "econSea", -x.amount);
    e.fails++;
    casCount(house, "econFail");
    lines.push(CAS_ECON.failBudget, CAS_ECON.failBudget, CAS_ECON.failBudget);
    lines.push(x.amount > 0 ? casFill(CAS_ECON.failSink, { n: casNum(x.amount) }) : CAS_ECON.failNone);
    if (x.loot) { // 同額，從莊家虧掉的那份流出來：莊家已經少了 amount，錢包多 amount
      out.loot = x.amount; w.chips += x.amount; e.loot += x.amount;
      if (w.st) w.st.chipsMax = Math.max(ecNum(w.st.chipsMax), w.chips);
      lines.push(casFill(CAS_ECON.failLoot, { n: casNum(x.amount) }));
    } else house.sea += x.amount; // 石沉大海：沉到海底（不回博物館資金，決定 0057）
    lines.push(CAS_ECON.failEnd);
  }
  out.houseAfter = house.bankroll;
  out.budgetAfter = house.budget;
  out.seaAfter = house.sea;
  out.left = Math.max(0, C.perDay - e.n);
  out.lines = lines;
  return out;
}

// 大廳要顯示的「現在有效的政策」（11-14，翊文：「這些政策效果能也在大廳展示嗎」，附拚經濟成功抽到「兩岸服務業、貨品貿易協定」、政策效果「門票多一成，到明天」的截圖）。
//   回傳 null＝現在沒有有效的政策；{ name 政策名稱, effect 效果白話, day 哪天抽到, until 有效到哪天（含） }
export function casPolicyView(house, day) {
  if (!casFxPolicyOn(house, day)) return null;
  const p = house.pol, name = typeof p.name === "string" && p.name ? p.name : CAS_ECON.policies[p.idx] || ""; // 小遊戲換日定的政策（決定 0200）帶 name
  const until = new Date(Date.parse(p.day + "T00:00:00Z") + NUM.casino.gdp.polDays * 86400000).toISOString().slice(0, 10);
  return { name, effect: CAS_FX_TEXT[p.fx] || "", day: p.day, until };
}
