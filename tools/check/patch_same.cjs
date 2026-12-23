// 銀行「只換有變的地方」跟「整頁重做」做的事壹不壹樣（npm run bank:same，12-23）。
// 只換有變的時候，沒換的按鈕還抓著上壹次的資料：畫面看起來對，按下去可能是舊的（買到別支、用舊的上限）。看圖看不出來，所以真的按。
// 做法：同壹筆新資料畫兩次，壹次走 refreshQuiet()（只換有變的），壹次走 rerender()（整頁重做）。
//   1 畫面的 HTML 要壹樣。2 每壹顆能按的都按壹次：送給伺服器的東西、UI 的狀態、跳出來的小視窗、按完的畫面，兩邊都要壹樣。
// 資料怎麼變（CASES）：什麼都沒變、價錢變、錢變少、清單多壹支／少壹支／換順序、我的持股變、各種上限變、少壹筆部位或掛單。真的伺服器不會碰到（NET.call 換成假的）。
// 沒變、多壹支、少壹筆（部位、掛單、借款少掉第壹筆，單號畫面上看不出來）：每顆都按。其他情況每 10 顆按壹顆（資料壹變按鈕就全部換新）；--every 全部都按。只跑改到的頁籤；全部要跑就壹次兩三個頁籤，電腦才不會卡住。
// 用法：npm run bank:same [-- --tabs stock,save --states 掛單,集團股 --cases 價錢,少壹支 --size d1440 --url http://localhost:5173 --json 檔案]。要瀏覽器，不在 npm test；改了銀行的畫面上線前跑。
const fs = require("fs");
const U = require("./ui_check.cjs"), { SIZES } = require("./ui_reach.cjs");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const TABS = ["home", "report", "cash", "stock", "fx", "fxa", "copy", "save", "loan", "bond"];
// 同壹頁籤裡的幾種樣子（UI 的狀態）。bankStock 寫 "us"、"tw"、"in" ＝ 那個市場的第壹支
const STATES = { stock: [["", {}], ["美股", { bankStock: "us" }], ["賣", { bankStock: "us", bankSide: "sell" }], ["台股槓桿", { bankStock: "tw", bankTrade: "lev" }], ["掛單", { bankStock: "in", bankTrade: "order" }], ["持倉紀錄", { bankDV: "pos" }], ["集團股", { bankGrp: "grp" }]] };
const CASES = ["沒變", "價錢", "錢變少", "多壹支", "少壹支", "換順序", "持股", "上限", "少壹筆"];

// 在頁面裡跑：準備好 window.__same.run(tab, kase)
const SETUP = `(async () => {
  const core = await import("/src/core/ui_core.js"), dom = await import("/src/core/ui_dom.js"), net = await import("/src/core/net_firebase.js"), hall = await import("/src/rooms/bank/bank_hall.js");
  const UI = dom.UI, NET = net.NET, T = Date.now(); Date.now = () => T;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const base = UI.bankHall ? structuredClone(UI.bankHall) : null;
  if (!base) return "銀行的資料還沒來";
  base.demo = false;
  // 假伺服器沒有借款、定存、館債的話，拿示範資料的補上，才有鈕可以按
  { const d = (await import("/src/rooms/bank/bank_demo.js")).fakeBankHall(); for (const [k, f] of [["loan", "list"], ["save", "terms"], ["bonds", "held"]]) if (base[k] && d[k] && !(base[k][f] || []).length && (d[k][f] || []).length) base[k][f] = structuredClone(d[k][f]); if (!base.bonds && d.bonds) base.bonds = structuredClone(d.bonds);
    // 每種都多放壹筆長得壹模壹樣、只有單號不同的：少掉第壹筆的時候，剩下那筆按下去要是自己的單號
    const twin = l => { if (!Array.isArray(l) || !l.length) return; const x = structuredClone(l[0]), k = x.no != null ? "no" : "id"; x[k] = typeof x[k] === "number" ? x[k] + 900 : x[k] + "-2"; l.unshift(x); };
    [base.stocks && base.stocks.positions, base.stocks && base.stocks.orders, base.fx && base.fx.positions, base.fx && base.fx.pos, base.fx && base.fx.orders, base.fxa && base.fxa.orders, base.loan && base.loan.list, base.save && base.save.terms, base.bonds && base.bonds.held].forEach(twin); }
  const copy = v => { try { return structuredClone(v); } catch (e) { return v; } };
  const SKIP_UI = /^(timers|cleanup|lastInput|bankAt|bankHall|bankLoading|quietDraw|rafs?)$/;
  const snap = () => Object.fromEntries(Object.entries(UI).filter(([k]) => !SKIP_UI.test(k)).map(([k, v]) => [k, copy(v)]));
  const back = s => { for (const k of Object.keys(UI)) if (!SKIP_UI.test(k) && !(k in s)) delete UI[k]; for (const [k, v] of Object.entries(s)) UI[k] = copy(v); };
  const seen = v => JSON.stringify(v, (k, x) => (x instanceof Set ? [...x] : x instanceof Map ? [...x] : typeof x === "function" ? "f" : x instanceof Node ? "node" : x));
  const uiText = () => seen(Object.fromEntries(Object.entries(UI).filter(([k, v]) => !SKIP_UI.test(k) && !(v && typeof v === "object" && seen(v).includes('"activeSec"'))).sort((a, b) => (a[0] < b[0] ? -1 : 1))));
  const clean = el => { if (!el) return ""; const c = el.cloneNode(true), live = el.querySelectorAll("input, select, textarea"); c.querySelectorAll("input, select, textarea").forEach((x, i) => x.setAttribute("value", live[i].type === "checkbox" ? live[i].checked : live[i].value)); /* 看現在的字，不是一開始的 */ c.querySelectorAll(".rm-crowd, .rm-omens, .rm-bunting").forEach(x => (x.parentElement && x.parentElement !== c ? x.parentElement : x).remove()); /* 背景光影層跟銀行無關 */ [c, ...c.querySelectorAll("*")].forEach(x => { if (!x.classList) return; [...x.attributes].forEach(a => { if (/^data-s[xy]/.test(a.name)) x.removeAttribute(a.name); }); ["enter", "sy", "sy-more", "sx", "sx-more", "sx-back", "is-focus"].forEach(k => x.classList.remove(k)); if (x.getAttribute("class") === "") x.removeAttribute("class"); if (x.getAttribute("style") === "") x.removeAttribute("style"); }); return c.outerHTML; };
  let calls = []; NET.call = async (name, data) => { if (!/"act":"(giver|peek)"/.test(seen(data))) calls.push(name + " " + seen(data)); /* 交代人頭像壹天只報到壹次、定時查錢包：跟按哪顆鈕無關 */ throw new Error("測試：不送出去"); };
  const listOf = v => v.stocks && v.stocks.list;
  const change = { "沒變": v => v, "價錢": v => { (listOf(v) || []).forEach((s, i) => { if (i % 3 === 0) { s.price = +(s.price * 1.013).toFixed(2); s.chg = (s.chg || 0) + 0.013; } }); return v; },
    "錢變少": v => { v.cash = Math.floor(v.cash / 7); v.net = Math.floor((v.net || 0) * .9); return v; },
    "多壹支": v => { const l = listOf(v); if (l) l.splice(2, 0, Object.assign(structuredClone(l[1]), { id: "zz-new", name: "測試新股", mine: 0 })); return v; },
    "少壹支": v => { const l = listOf(v); if (l) l.splice(1, 1); return v; },
    "換順序": v => { const l = listOf(v); if (l) { const x = l[3]; l[3] = l[4]; l[4] = x; } return v; },
    "少壹筆": v => { const cut = l => { if (Array.isArray(l) && l.length > 1) l.shift(); }; if (v.stocks) { cut(v.stocks.positions); cut(v.stocks.orders); } if (v.fx) { cut(v.fx.positions); cut(v.fx.pos); cut(v.fx.orders); } if (v.fxa) cut(v.fxa.orders); if (v.loan) cut(v.loan.list); if (v.save) cut(v.save.terms); if (v.bonds) cut(v.bonds.held); return v; },
    "持股": v => { (listOf(v) || []).forEach((s, i) => { if (s.mine > 0) { s.mine = Math.max(1, Math.floor(s.mine / 2)); if (s.value) s.value /= 2; } else if (i % 9 === 0) { s.mine = 3; s.value = 3 * s.price; } }); return v; },
    "上限": v => { if (v.loan) { v.loan.room = Math.floor((v.loan.room || 0) / 3); v.loan.max = Math.floor((v.loan.max || 0) / 3); } if (v.save) { v.save.cap = Math.floor((v.save.cap || 0) / 3); v.save.max = Math.floor((v.save.max || 0) / 3); } if (v.stocks) { v.stocks.inCap = Math.floor((v.stocks.inCap || 0) / 3); if (v.stocks.lev) v.stocks.lev.max = Math.max(1, Math.floor((v.stocks.lev.max || 2) / 2)); } return v; } };
  const room = () => document.querySelector("#room"), layers = () => [...document.querySelectorAll("body > .mini-layer, body > .nb-layer, .mini-layer")];
  const btns = () => [...room().querySelectorAll("button, summary, [role=button], input[type=checkbox], input[type=radio], select")].filter(e => !e.disabled && e.getClientRects().length);
  const label = e => (e.innerText || e.getAttribute("aria-label") || e.className || "").replace(/\\s+/g, " ").trim().slice(0, 24);
  const start = snap(), kept0 = Object.entries(localStorage); // 收起哪壹組、按股數還是按金額記在瀏覽器裡，每次都要還原
  const draw = (tab, kase, patched, extra) => { localStorage.clear(); kept0.forEach(([k, v]) => localStorage.setItem(k, v)); layers().forEach(l => l.remove()); back(start); Object.assign(UI, { screen: "bank", bankTab: tab, bankLoading: false, bankBusy: false, bankAt: T }, extra); if (typeof UI.bankStock === "string") UI.bankStock = Math.max(0, (listOf(base) || []).findIndex(s => s.market === UI.bankStock)); UI.bankHall = structuredClone(base); core.rerender(); hall.putHall(change[kase](structuredClone(base))); UI.bankAt = T; let r = null; if (patched) { r = core.refreshNow(); if (!r) r = { full: true, swapped: -1 }; } else core.rerender(); calls = []; return r; };
  const press = async (tab, kase, patched, k, extra) => { draw(tab, kase, patched, extra); const e = btns()[k]; if (!e) return { gone: true }; const name = label(e); e.click(); await wait(0); core.refreshNow(); /* 按了去拿資料的（7日、30日走勢），等它回來畫好再比 */ const got = { name, calls: calls.slice(), ui: uiText(), layer: layers().map(clean).join(""), room: clean(room().firstElementChild) }; if (e.tagName === "SUMMARY") await wait(80); /* 「點開」的通知晚壹點才到，等它過去，不要算到下壹顆 */ return got; };
  window.__same = { run: async (tab, kase, extra, every) => { const out = [];
    draw(tab, kase, false, extra); const full = clean(room().firstElementChild), n = btns().length, names = btns().map(label);
    const kept = draw(tab, kase, true, extra), patch = clean(room().firstElementChild);
    if (full !== patch) { let i = 0; while (full[i] === patch[i]) i++; out.push({ what: "畫面不壹樣", full: full.slice(Math.max(0, i - 60), i + 80), patch: patch.slice(Math.max(0, i - 60), i + 80) }); }
    const step = every || /沒變|多壹支|少壹筆/.test(kase) ? 1 : 10; let hit = 0;
    for (let k = 0; k < n; k += step) { hit++; const a = await press(tab, kase, false, k, extra), b = await press(tab, kase, true, k, extra);
      for (const f of ["name", "calls", "ui", "layer", "room"]) if (seen(a[f]) !== seen(b[f])) { const x = String(seen(a[f])), y = String(seen(b[f])); let i = 0; while (x[i] === y[i] && i < x.length) i++; out.push({ what: "按下去不壹樣：" + f, btn: names[k], full: x.slice(Math.max(0, i - 50), i + 90), patch: y.slice(Math.max(0, i - 50), i + 90) }); break; } }
    layers().forEach(l => l.remove()); return { n: hit, kept, out }; } };
  const S = base.stocks || {}, F = base.fx || {}; return "好了：" + ["股票 " + (S.list || []).length, "持股 " + (S.list || []).filter(s => s.mine > 0).length, "部位 " + (S.positions || []).length, "掛單 " + (S.orders || []).length, "借款 " + ((base.loan || {}).list || []).length, "外匯部位 " + (F.positions || F.pos || []).length, "外匯掛單 " + (F.orders || []).length].join("、");
})()`;

async function main() {
  const a = process.argv.slice(2), val = (k, d) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : d; };
  const only = val("--states", "") ? val("--states").split(",") : null, tabs = val("--tabs", TABS.join(",")).split(","), cases = val("--cases", CASES.join(",")).split(","), size = SIZES[val("--size", "d1440")];
  let srv = null, base = val("--url", null); if (!base) { srv = await U.startServer(await U.freePort()); base = srv.url; }
  const B = await U.openBrowser(true), rows = [];
  try {
    await B.send("Emulation.setDeviceMetricsOverride", { width: size[0], height: size[1], deviceScaleFactor: 1, mobile: !!size[2] });
    await B.send("Page.navigate", { url: `${base}/?same=1#bank:${encodeURIComponent("股票")}` /* 不用「首頁」：那份示範資料沒有外匯報價、掛單 */ }); await sleep(5000); await B.evaluate(U.DISMISS); await sleep(500);
    const ok = await B.evaluate(SETUP); if (!/^好了/.test(ok)) throw new Error(ok); console.log(ok);
    for (const t of tabs) for (const [sn, ex] of (STATES[t] || [["", {}]]).filter(s => !only || only.includes(s[0]))) for (const k of cases) { const r = await B.evaluate(`__same.run(${JSON.stringify(t)}, ${JSON.stringify(k)}, ${JSON.stringify(ex)}, ${a.includes("--every")})`); rows.push({ tab: t, state: sn, kase: k, ...r }); console.log(`${r.out.length ? "✗" : "✓"} ${t}${sn ? "（" + sn + "）" : ""}・${k}：按了 ${r.n} 顆${r.kept.full ? "，整頁換" : `，留 ${r.kept.kept} 塊、換 ${r.kept.swapped} 塊`}${r.out.length ? `，${r.out.length} 個不壹樣` : ""}`); for (const o of r.out.slice(0, 3)) console.log(`    ${o.what}${o.btn ? `「${o.btn}」` : ""}\n      整頁重做：${o.full}\n      只換有變：${o.patch}`); }
  } finally { B.close(); if (srv) srv.proc.kill(); }
  if (val("--json", null)) fs.writeFileSync(val("--json"), JSON.stringify(rows));
  const bad = rows.filter(r => r.out.length); console.log(bad.length ? `\n${bad.length} 組不壹樣` : `\n全部壹樣：${rows.length} 組、按了 ${rows.reduce((n, r) => n + r.n, 0)} 顆`); process.exit(bad.length ? 1 : 0);
}
module.exports = { TABS, CASES, STATES, SETUP };
if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
