// 銀行檢查用的測試資料：有哪些頁籤和樣子、資料會怎麼變、哪些東西要多放一筆長得一樣的（12-23，翊文：「測試用的資料有沒有都留下來，下次可以重複用跟改進」）
// 誰在用：patch_same.cjs（只換有變的跟整頁重做比對）、bank_live.cjs（一直更新時好不好用）。查到新的壞法，把那種資料變化加進 CHANGES，兩支都會跑到。
// 這裡的函式會變成文字送進瀏覽器裡跑：只能用參數，不能用這支檔外面的東西。
const TABS = ["home", "report", "cash", "stock", "fx", "fxa", "copy", "save", "loan", "bond"];
// 同壹頁籤裡的幾種樣子（UI 的狀態）。bankStock 寫 "us"、"tw"、"in" ＝ 那個市場的第壹支
const STATES = { stock: [["", {}], ["美股", { bankStock: "us" }], ["賣", { bankStock: "us", bankSide: "sell" }], ["台股槓桿", { bankStock: "tw", bankTrade: "lev" }], ["掛單", { bankStock: "in", bankTrade: "order" }], ["持倉紀錄", { bankDV: "pos" }], ["集團股", { bankGrp: "grp" }]] };
const listOf = v => v.stocks && v.stocks.list;
// 資料怎麼變：吃一份銀行資料，改好還回去
const CHANGES = { "沒變": v => v, "價錢": v => { (listOf(v) || []).forEach((s, i) => { if (i % 3 === 0) { s.price = +(s.price * 1.013).toFixed(2); s.chg = (s.chg || 0) + 0.013; } }); return v; },
  "錢變少": v => { v.cash = Math.floor(v.cash / 7); v.net = Math.floor((v.net || 0) * .9); return v; },
  "多壹支": v => { const l = listOf(v); if (l) l.splice(2, 0, Object.assign(structuredClone(l[1]), { id: "zz-new", name: "測試新股", mine: 0 })); return v; },
  "少壹支": v => { const l = listOf(v); if (l) l.splice(1, 1); return v; },
  "換順序": v => { const l = listOf(v); if (l) { const x = l[3]; l[3] = l[4]; l[4] = x; } return v; },
  "少壹筆": v => { const cut = l => { if (Array.isArray(l) && l.length > 1) l.shift(); }; if (v.stocks) { cut(v.stocks.positions); cut(v.stocks.orders); } if (v.fx) { cut(v.fx.positions); cut(v.fx.pos); cut(v.fx.orders); } if (v.fxa) cut(v.fxa.orders); if (v.loan) cut(v.loan.list); if (v.save) cut(v.save.terms); if (v.bonds) cut(v.bonds.held); return v; },
  "持股": v => { (listOf(v) || []).forEach((s, i) => { if (s.mine > 0) { s.mine = Math.max(1, Math.floor(s.mine / 2)); if (s.value) s.value /= 2; } else if (i % 9 === 0) { s.mine = 3; s.value = 3 * s.price; } }); return v; },
  "上限": v => { if (v.loan) { v.loan.room = Math.floor((v.loan.room || 0) / 3); v.loan.max = Math.floor((v.loan.max || 0) / 3); } if (v.save) { v.save.cap = Math.floor((v.save.cap || 0) / 3); v.save.max = Math.floor((v.save.max || 0) / 3); } if (v.stocks) { v.stocks.inCap = Math.floor((v.stocks.inCap || 0) / 3); if (v.stocks.lev) v.stocks.lev.max = Math.max(1, Math.floor((v.stocks.lev.max || 2) / 2)); } return v; } };
// 假伺服器沒有借款、定存、館債的話，拿示範資料的補上，才有鈕可以按
function fill(base, d) {
  for (const [k, f] of [["loan", "list"], ["save", "terms"], ["bonds", "held"]]) if (base[k] && d[k] && !(base[k][f] || []).length && (d[k][f] || []).length) base[k][f] = structuredClone(d[k][f]); if (!base.bonds && d.bonds) base.bonds = structuredClone(d.bonds);
  // 每種都多放壹筆長得壹模壹樣、只有單號不同的：少掉第壹筆的時候，剩下那筆按下去要是自己的單號
  const twin = l => { if (!Array.isArray(l) || !l.length) return; const x = structuredClone(l[0]), k = x.no != null ? "no" : "id"; x[k] = typeof x[k] === "number" ? x[k] + 900 : x[k] + "-2"; l.unshift(x); };
  [base.stocks && base.stocks.positions, base.stocks && base.stocks.orders, base.fx && base.fx.positions, base.fx && base.fx.pos, base.fx && base.fx.orders, base.fxa && base.fxa.orders, base.loan && base.loan.list, base.save && base.save.terms, base.bonds && base.bonds.held].forEach(twin);
  return base;
}
// 給頁面裡用的程式碼：{ listOf, change, fill }
const PAGE = `(() => { const listOf = ${listOf}, change = {${Object.entries(CHANGES).map(([k, f]) => JSON.stringify(k) + ": " + f).join(",\n")}}; ${fill}; return { listOf, change, fill }; })()`;
// 拿到網頁自己在用的那壹份程式：開發伺服器改過檔以後網址會多 ?t=…，直接 import("/src/…") 會拿到另壹份空的，更新全部出錯卻看不出來（12-23）
const MOD = "(p => import(((performance.getEntriesByType('resource').map(e => e.name).filter(u => new URL(u).pathname === p)).pop()) || p))";
module.exports = { MOD, TABS, STATES, CASES: Object.keys(CHANGES), CHANGES, fill, PAGE };
