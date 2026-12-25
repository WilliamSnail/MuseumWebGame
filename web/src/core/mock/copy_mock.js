// 基金（casinoCopy，決定 0169、0182 併帳基金）的假伺服器資料：只有 mock_net.js 載入（開發版）。手寫的，形狀照 functions/casino/copy.js 和 shared/casino/copy.js 的 casCopyView。
// 股票清單拿錄下來的 bankHall 改幾支成「開盤中、帳戶裡有持股」。網址 ?mock&copy=none（沒有基金帳戶、沒持有）、?mock&copy=rd（阿福基金有壹筆贖回排隊中）、?mock&copy=big（自己的基金帳上好幾千萬）、?mock&copy=ex（阿福基金有三筆單：兩筆在等除權息資料、壹筆連開盤壹起等）；不帶＝基金開放中、持有兩檔（阿福那檔有壹筆申購等美股開盤）。契約：docs/規劃/經濟/帶單併帳基金規劃.md 15.5。
// 淨值線：開帳那天 100，照給的最後值走壹條假的彎線
const navOf = (last, days = 24) => Array.from({ length: days }, (_, i) => { const t = i / (days - 1); return [addDays(todayStr(), i - days + 1), Math.round((100 + (last - 100) * t + Math.sin(i * 1.3) * 2.2 * Math.sin(Math.PI * t)) * 100) / 100]; });
import { NUM } from "../../../../shared/core/config.js"; import { fxMock, holdMock } from "./fx_mock.js"; import { addDays } from "../../../../shared/core/logic.js"; import { todayStr } from "../../../../shared/core/logic_base.js";
const PX = { greeneye: 10240, islandforge: 25100, silverapple: 6065, redclaw: 3120, handbrain: 1250 };
const lead = (uid, nick, o) => Object.assign({ uid, nick, eq: 5200000, ret30: 0.084, retAll: 0.213, dd: 0.12, cash: 0.18, followers: 3, spot: [{ id: "greeneye", f: 0.42 }, { id: "islandforge", f: 0.25 }, { id: "silverapple", f: 0.15 }], lev: [],
  tl: [{ d: "2026-11-27", t: 1, id: "greeneye", m: "o", a: "b", n: 120, p: 10100, f: 600 }, { d: "2026-11-28", t: 2, id: "islandforge", m: "o", a: "b", n: 40, p: 24900, f: 500 }, { d: "2026-11-30", t: 3, id: "silverapple", m: "o", a: "lo", n: 300, p: 6000, f: 900, y: "l", v: 2, mk: "us" }] }, o);

let mySay = { text: "", at: 0, n: 0, log: [] }; // 假的「經理人的話」（照 shared/casino/say.js 的形狀）：op say 寫進這裡，重新整理就沒了
export function copyMock(FIX, mode, nope, d) {
  if (d.op === "say") { const t = String(d.text || "").replace(/\s+/g, " ").trim(); if (Array.from(t).length > 40) return Object.assign({}, nope, { ok: false, reason: "最多 40 個字。" }); const at = Date.now(); mySay = { text: t, at, n: mySay.n + 1, log: mySay.log.concat([{ at, len: Array.from(t).length }]).slice(-10) }; d = Object.assign({}, d, { op: "lead" }); }
  if (d.op === "holders") { const none = mode === "none" || mode === "alone", many = mode === "many"; // ?mock&copy=alone 沒人買、many 很多人
    const rows = none ? [] : [{ nick: "名字很長很長的那壹位館友", kind: "member", value: 1354815, since: "2026-11-12" }, { nick: "阿福", kind: "member", value: 903210, since: "2026-11-20" }, { nick: "阿土伯", kind: "npc", value: 120000, since: "2026-12-20" }, { nick: "小雨", kind: "member", value: 609500, since: "2026-12-03" }, { nick: "老K", kind: "npc", value: 8000, since: "2026-12-24" }];
    if (mode === "long" && rows.length) rows[0].nick = "這位館友的暱稱長到二十四個字才放得下喔真的很長很長"; // ?mock&copy=long
    if (many) for (let i = 0; i < 12; i++) rows.push({ nick: "館友" + i, kind: "member", value: 5000 - i, since: "2026-12-24" });
    const total = 5419260, sum = rows.reduce((a, x) => a + x.value, 0);
    return { ok: true, holders: { total, own: total - sum, other: 0, rows, lv: none ? [] : [{ nick: "阿福", kind: "member", side: "long", lev: 3, value: 498500 }, { nick: "阿離", kind: "member", side: "short", lev: 2, value: 100000 }] } }; }
  if (d.op !== "list" && d.op !== "lead") return nope; // lead：銀行切到帶單帳戶時拿畫面
  const hallRes = JSON.parse(JSON.stringify(FIX.responses["casino:bankHall"])), S = JSON.parse(JSON.stringify(hallRes.bankHall.stocks));
  const gone = mode === "lvonly", none = mode === "none" || gone; // lvonly：什麼都沒有，只剩壹筆做高，而且對方已經關掉基金
  S.list.forEach(s => {
    if (PX[s.id]) Object.assign(s, { price: PX[s.id], halted: false, chg: 0.012 });
    if (s.market === "tw" && PX[s.id]) Object.assign(s, { twState: "open", intraday: [PX[s.id] * 0.99, PX[s.id] * 1.004, PX[s.id] * 0.996, PX[s.id]] });
    if (s.market === "us" && PX[s.id]) Object.assign(s, { usState: "open", intraday: [PX[s.id] * 1.006, PX[s.id] * 0.995, PX[s.id]] });
    if (s.id === "greeneye") Object.assign(s, { mine: 180, free: 180, frac: 0.25, value: 1845760 });
    if (s.id === "islandforge") Object.assign(s, { mine: 40, free: 40, value: 1004000 });
  });
  S.positions = [{ no: 3, id: "p3", sid: "silverapple", name: "銀蘋果工坊", market: "us", side: "long", lev: 2, qty: 300, n: 300, margin: 900000, entry: 6000, now: 6065, pnl: 19500, ratio: 1.02, liqPx: 4500, liq: 4500, maintPct: 102, stop: null, take: null, openedDay: "2026-11-30", dayTrade: true }];
  holdMock(S);
  const F = fxMock();
  S.fx = Object.assign(F, { positions: F.positions.slice(0, 1), orders: F.orders.slice(0, 1) });
  const myLead = none ? null : { on: true, chips: 1650000, put: 2100000, eq: 5419260, ret30: 0.067, retAll: 0.129, dd: 0.083, hold: [{ id: "greeneye", n: 180.25, value: 1845760 }, { id: "islandforge", n: 40, value: 1004000 }], lev: [{ no: 3, id: "silverapple", side: "long", lev: 2, margin: 900000, eq: 919500 }], tl: [{ d: "2026-11-27", t: 1, id: "greeneye", m: "o", a: "b", n: 120, p: 10100, f: 600 }, { d: "2026-11-30", t: 2, id: "greeneye", m: "o", a: "b", n: 30.1234, p: 10240, f: 160, by: "sub" }, { d: "2026-11-30", t: 3, id: "islandforge", m: "o", a: "s", n: 8, p: 25100, f: 110, x: 600, g: 8000, by: "red" }] };
  const follows = none ? [] : [
    { uid: "u-fu", k: 3, real: 2.14, nick: "阿福", eq: 1124000, chips: 212000, put: 1000000, hwm: 1080000, paid: 8000, owe: 3200, stop: 30, end: false, ret: 0.124, hold: [{ id: "greeneye", n: 46.1031, value: 472095 }, { id: "islandforge", n: 11.2, value: 281120 }], lev: [{ no: 1, id: "silverapple", side: "short", lev: 2, margin: 150000, eq: 158785 }] },
    { uid: "u-kk", nick: "老K", eq: 276500, chips: 40000, put: 300000, hwm: 300000, paid: 0, stop: 0, end: true, ret: -0.078, hold: [{ id: "redclaw", n: 75.8, value: 236500 }], lev: [] }];
  const leads = [lead("u-fu", "阿福", {}), lead("u-kk", "老K", { ret30: -0.064, retAll: -0.078, dd: 0.21, cash: 0.05, followers: 1, spot: [{ id: "redclaw", f: 0.86 }, { id: "greeneye", f: 0.09 }], lev: [{ no: 2, id: "greeneye", side: "short", lev: 2, f: 0.1 }] }),
    lead("u-xy", "小雨", { ret30: 0.012, retAll: 0.012, dd: 0.004, cash: 1, followers: 0, spot: [], tl: [] }), lead("u-long", "名字很長很長的那壹位館友", { followers: 12 })];
  const nameIt = x => Object.assign(x, { say: x.nick === "阿福" ? { text: "這週加碼美股，臺股先放著。", at: Date.parse("2026-12-06T10:30:00+08:00"), n: 3 } : x.nick === "名字很長很長的那壹位館友" ? { text: "<b>不要買</b> https://example.com/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", at: Date.parse("2026-12-07T09:00:00+08:00"), n: 1 } : null, name: `主動式 ${x.nick} 避險基金`, short: `${x.nick} 基金`, risk: x.lev.length ? 5 : 4, mgrTag: x.nick === "阿福" ? "開館元老" : "館友第 24 天", since: "2026-11-12", nav: navOf(100 * (1 + x.retAll)), spot: x.spot.map(s => Object.assign({ name: s.id }, s)) });
  if (myLead) Object.assign(myLead, { since: "2026-11-12", nav: 112.9, navs: navOf(112.9), name: "主動式 Mock 避險基金", short: "Mock 基金", risk: 5, units: 36000, npcOk: true, npcN: 2, own: 21000, ownValue: 2370900, minOwn: 1000000, holders: 4, say: Object.assign({ max: 40 }, mySay) });
  if (myLead && mode === "npcwait") myLead.npcFrom = new Date(Date.now() + 8 * 86400000).toISOString().slice(0, 10); // ?mock&copy=npcwait 關掉不久又打開
  if (myLead && mode === "big") Object.assign(myLead, { eq: 30000000, chips: 12345678, ownValue: 20006668 }); // 帳上好幾千萬：數字格放不放得下
  follows.forEach(f => Object.assign(f, { net: f.eq - (f.owe || 0), redeemMax: f.eq - (f.owe || 0), rd: null }));
  if (follows.length) follows[0].redeemMax = 960000; // 有外匯部位時部分贖回上限比市值小
  // 併帳基金（15.5）：我持有的 holds、基金小檔案的欄位、排隊中的單。舊的 follows 還留著（舊欄位照填，畫面優先讀 holds）
  const holds = follows.map((f, i) => ({ uid: f.uid, nick: f.nick, name: `主動式 ${f.nick} 避險基金`, short: `${f.nick} 基金`, risk: i === 0 ? 5 : 4, units: Math.round(f.eq / (i === 0 ? 133.5 : 95.35) * 100) / 100, nav: i === 0 ? 133.5 : 95.35, value: f.eq - (f.owe || 0), put: f.put, hwm: f.hwm, stop: f.stop, since: "2026-11-12", paid: f.paid, ret: f.ret,
    pend: i === 0 ? (mode === "rd" ? [{ no: 2, k: "red", units: 2200, t: 1, wait: ["tw", "us"] }] : mode === "ex" ? [{ no: 1, k: "sub", amt: 300000, t: 1, wait: [], ex: true }, { no: 2, k: "red", units: 2200, want: 300000, t: 2, wait: [], ex: true }, { no: 3, k: "sub", amt: 200000, t: 3, wait: ["tw"], ex: true }] : [{ no: 1, k: "sub", amt: 300000, t: 1, wait: ["us"] }]) : [{ no: 1, k: "red", units: 2900, t: 1, wait: ["tw"], auto: true }] })); // 老K 關掉了基金：自動排贖回
  // 館方基金（12-10，shared/bank/house_fund.js 的 casMfView 形狀）：none 就是都沒買
  const mfF = (id, name, kind, desc, mk, nav, prev, hold) => ({ id, name, kind, desc, mk, mkName: mk === "tw" ? "台股" : "美股", ids: (NUM.casino.mf.funds.find(f => f.id === id) || { ids: [] }).ids, nav, base: Object.fromEntries((NUM.casino.mf.funds.find(f => f.id === id) || { ids: [] }).ids.map(x => [x, 9400])), prev, chg: Math.round((nav / prev - 1) * 1e4) / 1e4, open: mk === "us", hold });
  const mf = { on: true, q: none ? [] : [{ no: 3, f: "defense", k: "sub", amt: 200000, u: 0, t: 1 }], due: none ? [] : [{ amt: 150000, d: "2026-12-10" }],
    funds: [mfF("growth", "佩佩館藏成長基金", "積極型", "配置銀蘋果工坊、方窗軟體、彩字搜尋鋪、千面鏡廳、萬箱貨棧，五家平均分", "us", 109.4, 108.1, none ? null : { units: 153930.2, value: 16840000, put: 15400000, ret: 0.0935, since: "2026-12-10" }),
      mfF("leisure", "城裡餐旅消費指數基金", "平衡型", "配置戲院、遊戲老店、踏車俱樂部、大船遊港、下注王國這些吃喝玩樂的店", "us", 106.8, 107.3, none ? null : { units: 86740.4, value: 9263821, put: 8670000, ret: 0.0685, since: "2026-12-10" }),
      mfF("tech", "跨館科技精選基金", "科技股", "配置綠眼顯卡、紅爪晶片與閃電車行", "us", 105.2, 103.9, none ? null : { units: 61787.1, value: 6500000, put: 6180000, ret: 0.0518, since: "2026-12-10" }),
      mfF("defense", "博物館防禦收益基金", "穩健型", "配置台股的電廠、變壓、藥房、鋼條，跌得比較少，但還是會跌", "tw", 100.6, 100.4, null)],
    cfg: { inPct: 0.2, outPct: 0, minAmt: 10000, cap: 500000000, rule: "館方基金照持股的價算淨值；持股的市場開著才成交，收盤時下的單排到下次開盤。申購收 0.2%，贖回不收費，贖回的錢下壹個遊戲日 05:00 入帳。" } };
  mf.total = mf.funds.reduce((n, f) => n + (f.hold ? f.hold.value : 0), 0);
  // 投資首頁的「基金」和淨值（決定 0214）：自己那份、持有的、館方、做高放空，加上等成交、還沒入帳的（基金頁的總值不含最後這兩樣）
  const lvs = gone ? 51500 : none ? 0 : 580700 + 100000, inCopy = (myLead ? myLead.ownValue : 0) + holds.reduce((n, x) => n + x.value + x.pend.reduce((a, p) => a + (p.k === "sub" ? p.amt : 0), 0), 0) + mf.total + mf.due.reduce((n, x) => n + x.amt, 0) + lvs;
  Object.assign(hallRes.bankHall, { copy: inCopy, net: hallRes.bankHall.net + inCopy });
  return Object.assign(hallRes, { mf, leads: leads.filter(x => none || x.uid !== "u-kk").map(nameIt), me: "mock-me", myFollowers: none ? 0 : 4, leadStocks: none ? null : S,
    copy: { earn: none ? 0 : mode === "big" ? 11234567 : 42800, lead: myLead, follows, holds,
      lv: gone ? [{ uid: "u-gone", nick: "阿離", short: "阿離 基金", nav: 101.5, pos: [{ no: 1, side: "long", lev: 2, margin: 50000, entry: 100, value: 51500, pnl: 1500, liqNav: 65, closing: true }], pend: [{ no: 2, k: "close", side: "long", lev: 2, margin: 0, pid: 1, t: 0, wait: ["us"], auto: true }] }] : none || !holds.length ? [] : [{ uid: holds[0].uid, nick: holds[0].nick, short: holds[0].short, nav: 133.5,
        pos: [{ no: 1, side: "long", lev: 3, margin: 498500, entry: 128.2, value: 580700, pnl: 82200, liqNav: 98.47, closing: false }],
        pend: [{ no: 2, k: "open", side: "short", lev: 2, margin: 100000, pid: 0, t: 0, wait: ["us"], auto: false }] }],
      cfg: { lv: { on: true, max: 3, minMargin: 10000, maxPos: 4, forcePct: 30 }, fund: { minSub: 10000, minFeePct: 0.1, waitPct: 10, gatePct: 25, ack: true, ownMinPct: 5, navCap: 1000000000 }, feePct: 10, maxMult: 3, levCap: 5, fxHold: 10, maxFollow: 3, leadMin: 1000000, followMin: 10000, stopPct: 30, minTrade: 100 } } });
}
