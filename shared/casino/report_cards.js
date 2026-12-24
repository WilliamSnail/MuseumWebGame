// ================================================================
//  Yuga Bot 日報的小卡（12-24 翊文：「有點擠在一起分不太清楚寫什麼」）
//  純函式：把 report.js 已經算好的東西分成「四個大數字、館內近況、壹張張小卡」給畫面排版。這裡不算新的數字。
//  回傳 { top: [{ t, v | big, d, note }], news: [句子], cards: [{ id, t, n | big, d | note, groups: [{ t, rows: [{ name, n, u }], plain }], lines, fine }] }
//    n、v＝籌碼（畫面自己縮成億、萬）；big＝直接寫的字；d＝這段時間變多少（第壹份日報是 null）；u＝單位（沒寫就是籌碼）；plain＝不寫正負號
//    lead＝點開的第壹行，寫完整的數字（標題列的大數字是縮短的，手機看不到 title）
//  舊日報有的數字這裡壹個都不能少（12-24 翊文：「要注意有沒有任何資訊被遺漏」）：test/casino/casino_book.test.cjs 會壹個壹個比
//  report.js 會 import 這支，所以這支不能 import report.js；來源的名字用傳進來的 label。介面上的字用「壹」。
// ================================================================
import { CAS_MENU } from "./text.js";

const num0 = v => Math.round(+v) || 0;
const txt = v => num0(v).toLocaleString("en-US");
const sgn = n => (n > 0 ? "＋" : n < 0 ? "－" : "") + txt(Math.abs(n));
// { 來源: 數字 } → 明細，大的在前
const rowsOf = (obj, name) => Object.entries(obj || {}).filter(([, v]) => v).map(([k, v]) => ({ name: name(k), n: num0(v) })).sort((a, b) => Math.abs(b.n) - Math.abs(a.n));
const group = (t, rows, plain) => (rows.length ? [Object.assign({ t, rows }, plain ? { plain: true } : null)] : []);
const some = list => list.filter(a => a[1] > 0).map(a => ({ name: a[0], n: num0(a[1]) }));

// x：{ doc, first, say, bankFlow, label, minted, burned, mint, burn, cm, dcm, seaNote, gdpLines }；say＝{ house, who, world, budget, news, fix } 各段的句子
export function casReportCards(x) {
  const { doc, first, say, label } = x, s = doc.snap, d = doc.diff, H = s.house, dn = v => (first ? null : num0(v));
  const N = H.npcs || {}, C = N.crowd || {}, people = num0(N.people) + num0(C.people), ix = doc.gdp && doc.index;
  const top = [], ago = v => (first ? "" : `（這段時間 ${sgn(num0(v))}）`), lead = (n, v) => `現在 ${n < 0 ? "－" : ""}${txt(Math.abs(n))} 籌碼${ago(v)}。`, ago2 = v => (first ? "" : `，這段時間 ${sgn(num0(v))}`);
  if (ix) top.push({ t: "今天的景氣", big: ix.label, note: `指數 ${ix.b > 0 ? "＋" : ix.b < 0 ? "－" : ""}${Math.abs(ix.b).toFixed(2)}` });
  top.push({ t: "莊家", v: num0(H.bankroll), d: dn(d.bankroll) }, { t: "博物館資金", v: num0(H.budget), d: dn(d.budget) });
  if (people > 0) top.push({ t: "昨天來的人", big: txt(people) + " 位", note: [C.people > 0 ? `散客 ${txt(C.people)}` : "", N.people > 0 ? `旅客 ${txt(N.people)}` : ""].filter(Boolean).join("・") });

  const cards = [], card = (id, t, o) => cards.push(Object.assign({ id, t, d: null, groups: [], lines: [], fine: [] }, o));
  const DB = H.debt || {};
  card("house", "莊家", { n: num0(H.bankroll), d: dn(d.bankroll), lead: lead(num0(H.bankroll), d.bankroll), groups: [...group("這段時間的進出", rowsOf(x.bankFlow, k => label(k))), ...group("莊家欠的錢（賺了錢會先還）", some([["博物館資金", DB.budget], ["文化部持有的館債", DB.culture], ["已知世界", DB.world]]), true)], lines: say.house, fine: say.fix });
  // 來的人花了多少、餐車賣了什麼
  const menu = Object.entries(N.menu || {}).map(([k, m]) => ({ name: (CAS_MENU.find(c => c.id === k) || {}).name || k, n: num0(m.npc) + num0(m.crowd), u: "份" })).filter(r => r.n > 0).sort((a, b) => b.n - a.n);
  const spent = some([["散客的門票", C.ticket], ["散客在店裡花的", C.shop], ["旅客的門票", N.ticket], ["旅客在店裡花的", N.shop]]).sort((a, b) => b.n - a.n);
  const came = [C.people > 0 ? `散客 ${txt(C.people)} 位（${txt(C.groups)} 組）` : "", N.people > 0 ? `館外的旅客 ${txt(N.people)} 位` : ""].filter(Boolean).join("、");
  if (people > 0 || say.who.length || menu.length) card("who", "昨天來的人", { big: people > 0 ? txt(people) + " 位" : "", lead: [came ? came + "。" : "", N.total > 0 ? `旅客帶進館 ${txt(N.total)} 籌碼。` : ""].join(""), groups: [...group("他們花了多少", spent, true), ...group("餐車賣給館外的客人", menu, true)], lines: say.who });
  card("budget", "博物館資金", { n: num0(H.budget), d: dn(d.budget), lead: lead(num0(H.budget), d.budget), lines: say.budget });
  if (ix) card("gdp", "景氣（館內 GDP）", { big: ix.label, lead: `今天的${top[0].note}。`, groups: group("這段時間的組成", [["消費", doc.gdp.C], ["投資", doc.gdp.I], ["政府支出", doc.gdp.G], ["淨出口", doc.gdp.NX]].map(a => ({ name: a[0], n: num0(a[1]) })), true), lines: x.gdpLines });
  if (H.world != null) card("world", "外面的世界", { n: num0(H.world), d: dn(d.world), lead: "已知世界" + lead(num0(H.world), d.world), groups: group("跟已知世界的往來", rowsOf(d.wflow, k => label(k, "world"))), lines: say.world });
  if (H.gb != null && (H.gb || (H.gbx && (H.gbx.dep || H.gbx.loan)) || (d.gflow && Object.keys(d.gflow).length))) {
    const X = H.gbx || {};
    card("gb", "佩佩銀行的準備金", { n: num0(H.gb), d: dn(d.gb), lead: lead(num0(H.gb), d.gb), groups: [...group("存在這裡的、借出去的", [{ name: "集團存在這裡", n: num0(X.dep) }, { name: "集團借走", n: num0(X.loan) }].concat(some([["借給館友，還沒收回", X.loansOut], ["館債", X.bond], ["莊家存在這裡", X.hdep], ["銀行欠博物館資金", X.debt]])), true), ...group("準備金的進出", rowsOf(d.gflow, k => label(k, "gb")))] });
  }
  if (H.ext != null && (H.ext || (d.xflow && Object.keys(d.xflow).length))) card("ext", "海外（真實市場）", { n: num0(H.ext), d: dn(d.ext), lead: lead(num0(H.ext), d.ext), groups: group("跟海外的往來", rowsOf(d.xflow, k => label(k, "ext"))), fine: H.ext < 0 ? ["負數＝館友在真實市場賺回來的，比投出去的多。"] : [] });
  card("rest", "其他的錢", { big: "", note: "修繕基金、稅收、海底", groups: group("現在有多少", [{ name: `修繕基金${ago(d.museum)}`, n: num0(H.museum) }, { name: `稅收（公共機構底下${ago2(d.gov)}）`, n: num0(H.gov) }, { name: `館友的錢包合計（${s.wallets} 位）`, n: num0(s.chips) }, { name: "海底的水位（B4 的水下）", n: x.cm, u: "公分" }], true),
    lines: (x.dcm > 0 ? [`水位這段時間升了 ${txt(x.dcm)} 公分。`] : []).concat(x.seaNote || []),
    fine: ["修繕基金：來自參觀者的門票，之後用在修繕、捐款、預算公投。", "稅收：證交稅（賣台股、館內股）、營業稅（NPC、散客在店裡花的錢）、娛樂稅（NPC、散客的門票）；每天換日整筆搬進公共機構，再由補助和公共採購流回已知世界。"] });
  const mint = rowsOf(x.minted, k => x.mint[k] || k), burn = rowsOf(x.burned, k => x.burn[k] || k).map(r => ({ name: r.name, n: -r.n }));
  const total = rows => rows.reduce((a, r) => a + Math.abs(r.n), 0);
  card("mint", H.world != null ? "憑空來的、消失的" : "館外進來的、消失的", { n: [...mint, ...burn].reduce((a, r) => a + r.n, 0), sign: true, lead: (mint.length ? `從館外進來 ${txt(total(mint))} 籌碼` : "這段時間沒有從館外進來的籌碼") + (burn.length ? `，消失 ${txt(total(burn))} 籌碼。` : "，沒有消失的籌碼。"), groups: [...group("多出來的", mint), ...group("消失的", burn)] });
  return { top, news: say.news, cards };
}
// 明細壹次先看幾筆（多壹筆就直接列完，不收）
export const CAS_REPORT_ROWS = 5;
// 大數字縮短：1.81 億、96.7 萬（完整的數字在明細和 title）
export function casShort(n) {
  const a = Math.abs(n), f = (v, k) => v.toLocaleString("en-US", { maximumFractionDigits: v >= 100 ? 0 : k });
  return (n < 0 ? "－" : "") + (a >= 1e8 ? f(a / 1e8, 2) + " 億" : a >= 1e5 ? f(a / 1e4, 1) + " 萬" : a.toLocaleString("en-US"));
}
