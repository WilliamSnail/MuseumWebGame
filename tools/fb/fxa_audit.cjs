// 外資帳戶（決定 0177，docs/規劃/經濟/外資帳戶規劃.md 第二、六、十一節）的正式站只讀對帳：fb_task.cjs 的 fxa-audit 用。
// 翊文 12-05：「三件都派」（主 session 交給整理 session）。只讀，不寫任何東西（決定 0158）。
//   搬家前（開關還關著）：所有錢包和跟單、帶單帳戶裡的美股股數、市值（籌碼）、美股掛單、美股槓桿。最後一行 FXA_BASE 是基準，存起來。
//   搬家後：搬了幾個錢包、還沒搬幾個；股數合計對基準；市值（美金 × 即時匯率）對基準差多少；
//           外幣每種「所有人的餘額＋鎖住的＋外匯保證金帳戶＋美金保證金」對 house.fxa.led 的合計；海外那一池 house.ext、最新日報的 gap（casBookGap）。
//   開關沒開、欄位還沒有：照實印「還沒開」「沒有這個欄位」，不算錯。
//   只印合計和人數，不印名字、uid、email。
// 欄位照數值平衡 12-05 定的（實作若改名，改下面的 F）：搬家旗標 w.fxa.mig ＝ 搬家那天；外幣 w.fxa.bal、鎖住的 w.fxa.hold（{ USD, JPY, EUR }，最小單位）；
//   帳 house.fxa.led ＝ { USD: { 來源: 最小單位 }, … }；對帳式：每種幣 Σ(bal + hold)（USD 再加開著的美金美股槓桿 margin）＝ led 那種幣的總和
const F = {
  mig: "mig",          // w.fxa.mig：這個錢包搬過了
  curs: ["USD", "JPY", "EUR"],
  usdMarginCents: true, // 美股槓桿的美金保證金（pos.margin，cur: "USD"）存美分整數（數值平衡 12-05 定；舊單沒有 cur、legacy: true，保證金是籌碼）
  usdPair: "fx_usdtwd", usdScale: 1000, // stocksFx/latest 的 px.fx_usdtwd ＝ 美元兌台幣 × 1000（shared/stock/fx.js 的 FX_PAIRS）
};
const ST_FRAC = 10000;
const nz = v => (Number.isFinite(+v) ? +v : 0);
const box = o => o && typeof o === "object" && !Array.isArray(o);

// 錢包裡有股票的「帳戶」：錢包本身、帶單帳戶、每個跟單帳戶（shared/casino/copy.js 的小錢包，結構跟錢包一樣有 stk、lev）
function accounts(w) {
  const out = [{ kind: "main", a: w }];
  const C = w && box(w.cp) ? w.cp : null;
  if (C && box(C.lead)) out.push({ kind: "copy", a: C.lead });
  if (C && box(C.f)) for (const f of Object.values(C.f)) if (box(f)) out.push({ kind: "copy", a: f });
  return out;
}
const unitsOf = (S, id) => (box(S) ? nz(box(S.own) && S.own[id]) * ST_FRAC + nz(box(S.frac) && S.frac[id]) : 0);

// 美元兌台幣（一美元約合多少籌碼）：stocksFx/latest 的 cv.USD，沒有就用 px.fx_usdtwd ÷ 1000
function usdRateOf(fxDoc) {
  if (!box(fxDoc)) return 0;
  if (box(fxDoc.cv) && nz(fxDoc.cv.USD) > 0) return nz(fxDoc.cv.USD);
  return box(fxDoc.px) && nz(fxDoc.px[F.usdPair]) > 0 ? nz(fxDoc.px[F.usdPair]) / F.usdScale : 0;
}

// 純函式：算對帳的數字。house、wallets（錢包物件的陣列）、usIds、px（id → 價：開關關著是籌碼、開著是美金）、on（外資開關）、usdRate、gap（最新日報的 gap，沒有給 null）
function audit({ house, wallets, usIds, px, on, usdRate, gap = null }) {
  const H = box(house) ? house : {};
  const r = { on: !!on, wallets: wallets.length, holders: 0, units: {}, unitsTotal: 0, valueTwd: 0, valueUsd: 0, copyUnits: 0,
    orders: 0, orderUnits: 0, orderHold: 0, lev: 0, levMarginTwd: 0, levMarginUsd: 0, levLegacy: 0,
    fxaField: false, holdTwd: 0, migrated: 0, notMigrated: 0, bal: {}, locked: {}, fxm: {}, led: null, ledTotal: {}, diff: {}, ext: box(H) && "ext" in H ? nz(H.ext) : null, gap, usdRate: nz(usdRate) };
  for (const c of F.curs) { r.bal[c] = 0; r.locked[c] = 0; r.fxm[c] = 0; }
  for (const id of usIds) r.units[id] = 0;
  for (const w of wallets) {
    if (!box(w)) continue;
    let held = false;
    for (const { kind, a } of accounts(w)) {
      const S = box(a.stk) ? a.stk : null;
      for (const id of usIds) {
        const u = unitsOf(S, id);
        if (!u) continue;
        held = true; r.units[id] += u; r.unitsTotal += u; if (kind === "copy") r.copyUnits += u;
        const p = nz(px[id]);
        if (on) { const usd = Math.floor(Math.round(p * 100) * u / ST_FRAC) / 100; r.valueUsd += usd; r.valueTwd += Math.floor(usd * nz(usdRate)); }
        else r.valueTwd += Math.floor(Math.round(p * 100) * u / ST_FRAC / 100);
      }
      for (const o of S && Array.isArray(S.orders) ? S.orders : []) if (o && usIds.includes(o.id)) { r.orders++; r.orderUnits += nz(o.n); r.orderHold += nz(o.lock); }
      for (const p of box(a.lev) && Array.isArray(a.lev.pos) ? a.lev.pos : []) {
        if (!p || !usIds.includes(p.id)) continue;
        r.lev++;
        if (p.cur === "USD") r.levMarginUsd += nz(p.margin) / (F.usdMarginCents ? 100 : 1); else { r.levMarginTwd += nz(p.margin); if (p.legacy) r.levLegacy++; }
      }
    }
    if (held) r.holders++;
    if (box(w.fxa)) { r.fxaField = true; if (w.fxa[F.mig]) r.migrated++; else r.notMigrated++; } else r.notMigrated++;
    // 外幣：錢包本身加上跟單、帶單子錢包（12-06 數值平衡：子錢包也有自己的 fxa.bal、hold、holdTwd）
    // 外匯保證金帳戶（決定 0179，w.fxm.bal）裡的外幣也算（shared/stock/fxa_wallet.js 的 fxaOwned）
    for (const { a } of accounts(w)) {
      const M = box(a.fxm) && box(a.fxm.bal) ? a.fxm.bal : null;
      if (M) for (const c of F.curs) r.fxm[c] += Math.max(0, Math.floor(nz(M[c])));
      if (!box(a.fxa)) continue;
      r.fxaField = true;
      for (const c of F.curs) {
        r.bal[c] += nz(box(a.fxa.bal) && a.fxa.bal[c]);
        r.locked[c] += nz(box(a.fxa.hold) && a.fxa.hold[c]);
      }
      r.holdTwd += nz(a.fxa.holdTwd);
    }
  }
  const led = box(H.fxa) && box(H.fxa.led) ? H.fxa.led : null;
  if (led) {
    r.led = true;
    for (const c of F.curs) {
      r.ledTotal[c] = box(led[c]) ? Object.values(led[c]).reduce((s, v) => s + nz(v), 0) : nz(led[c]);
      const have = r.bal[c] + r.locked[c] + r.fxm[c] + (c === "USD" ? Math.round(r.levMarginUsd * 100) : 0); // 美金保證金也算在美金那本帳裡（規劃第二節守恆測試第 2 點）；帳是美分
      r.diff[c] = have - r.ledTotal[c];
    }
  }
  return r;
}

// 基準：「base:股數單位合計,市值籌碼」，放在固定動作的「名字」欄（跑搬家後那次時填）
const baseText = r => `base:${r.unitsTotal},${r.valueTwd}`;
function parseBase(s) { const m = /^base:(\d+),(-?\d+)$/.exec(String(s || "").trim()); return m ? { units: +m[1], valueTwd: +m[2] } : null; }

const fmt = n => Math.round(nz(n)).toLocaleString("en-US");
// 要印的行（純函式，測試看得到）
function lines(r, base) {
  const L = [];
  const sh = u => (u / ST_FRAC).toLocaleString("en-US", { maximumFractionDigits: 4 });
  L.push(`外資帳戶開關：${r.on ? "開著" : "還沒開"}　錢包 ${r.wallets} 個，有美股的 ${r.holders} 個`);
  L.push(`美股股數合計：${sh(r.unitsTotal)} 股（其中跟單、帶單帳戶裡 ${sh(r.copyUnits)} 股）`);
  for (const [id, u] of Object.entries(r.units)) if (u) L.push(`  ${id}：${sh(u)} 股`);
  L.push(r.on ? `美股市值：$${r.valueUsd.toFixed(2)}，約合 ${fmt(r.valueTwd)} 籌碼（美元兌台幣 ${r.usdRate || "抓不到"}）` : `美股市值：${fmt(r.valueTwd)} 籌碼`);
  L.push(`美股掛單：${r.orders} 張，${sh(r.orderUnits * ST_FRAC)} 股，鎖住 ${fmt(r.orderHold)}`);
  L.push(`美股槓桿：${r.lev} 筆，籌碼保證金 ${fmt(r.levMarginTwd)}${r.levLegacy ? `（舊單 ${r.levLegacy} 筆）` : ""}，美金保證金 $${r.levMarginUsd.toFixed(2)}`);
  if (!r.fxaField) L.push("搬家：錢包還沒有 fxa 這個欄位（還沒開或還沒人被搬）");
  else L.push(`搬家：搬了 ${r.migrated} 個錢包，還沒搬 ${r.notMigrated} 個`);
  if (base) {
    L.push(`對基準：股數 ${r.unitsTotal === base.units ? "一樣" : `差 ${sh(r.unitsTotal - base.units)} 股`}；市值差 ${fmt(r.valueTwd - base.valueTwd)} 籌碼（${base.valueTwd ? ((r.valueTwd - base.valueTwd) / base.valueTwd * 100).toFixed(3) : "-"}%）`);
  }
  if (r.led) for (const c of F.curs) L.push(`外幣 ${c}：餘額 ${fmt(r.bal[c])}＋鎖住 ${fmt(r.locked[c])}＋外匯保證金帳戶 ${fmt(r.fxm[c])}${c === "USD" ? `＋美金保證金 ${fmt(r.levMarginUsd * 100)}` : ""}（最小單位）對帳本 ${fmt(r.ledTotal[c])}：${r.diff[c] === 0 ? "對得上" : `差 ${fmt(r.diff[c])}`}`);
  else L.push("外幣帳：莊家還沒有 fxa.led 這個欄位");
  if (r.fxaField) L.push(`排隊、掛單鎖住的籌碼（fxa.holdTwd，含跟單、帶單子錢包）：${fmt(r.holdTwd)}`);
  L.push(`海外那一池 house.ext：${r.ext == null ? "沒有這個欄位" : fmt(r.ext)}　最新日報的 gap：${r.gap == null ? "沒有" : fmt(r.gap)}`);
  L.push(`FXA_BASE ${baseText(r)}`);
  return L;
}
// 每天自動對帳（fb_task 的 daily-audit）算不算失敗：外幣帳有建立而且哪種幣差不是 0、或最新日報的 gap 不是 0。帳還沒建立、沒有日報照實印，不算失敗
function problems(r) {
  const bad = [];
  if (r.led) for (const c of F.curs) if (r.diff[c] !== 0) bad.push(`外幣 ${c} 對不上帳本：差 ${fmt(r.diff[c])}（最小單位）`);
  if (r.gap != null && nz(r.gap) !== 0) bad.push(`最新日報的 gap（casBookGap）不是 0：${fmt(r.gap)}`);
  return bad;
}
module.exports = { F, audit, lines, problems, baseText, parseBase, usdRateOf, accounts };
