// ================================================================
//  藝術市場第二步：畫的拍賣（11-14，規劃 docs/規劃/經濟/經濟體系規劃/README.md 2.10b 節）
//  公開喊價（翊文 12-24，決定 0230）：誰喊到多少大家都看得到；要出更高至少多 stepPct%；只鎖最高那個人的籌碼，被超過馬上退；
//  時間到最高的得標、付自己喊的價。最後 snipeMin 分鐘有人喊就延到喊的時間＋snipeMin 分鐘，最多比原本晚 snipeMaxMin 分鐘。
//  旅客也公開喊（casAucNpcCry），只看館方現價和自己的上限，不看上次成交價。
//  上線前就開拍的那幾場（沒有 pub）照舊規則收完：封閉式、最高價得標、付「第二高」的價，出價不公開。
//  每幅稀有畫（珍藏、孤品，或內容標了 auction）壹場，展出後 closeDays 天、台灣 closeHour 點收標；玩家可以拍自己的畫。
//  拍賣的狀態放在 casinoAuction/main（只有伺服器碰得到）：
//    { v, seq, offerDay 旅客哪天拿過畫出來拍, open: [拍賣], done: [最近收標的結果] }
//    拍賣 { id, kind "house"|"player"|"npc"（旅客拿出來拍的，npc 是他的 id、by 是名字）, work 畫的 id, title, tier, date 展出那天, seller 賣家 uid（館方、旅客是 null）, reserve 底價,
//           ceil 出價上限（只有玩家拍的有，館方的是 0）, opens 開始的那天, closeAt 收標的時間（毫秒）,
//           pub 公開喊價, ref 開拍時的館方價, base 原本的收標時間, top: { u 館友 uid | npc 旅客 id, name, amt, at } | null,
//           hist: [{ u|npc, name, amt, at }] 喊過的（舊到新，最多 histKeep 筆）, by 賣家的暱稱（館友的畫）,
//           bids: { uid: { amt, n 第幾個出價, at } }（只有舊的封閉場用） }
//    結果 { id, kind, work, title, tier, price 得標價（流標是 null）, closedAt }
//  出價鎖籌碼（跟股票的限價單壹樣）：錢包 w.auc = { hold 鎖住的總和, bids: { 拍賣 id: 金額 } }；錢還是玩家的，記帳算在 bkHeld。
//  錢怎麼動（全是「搬」）：
//    出價＝錢包 → 鎖；收標時所有鎖退回，得標的付自己喊的（公開喊價 pub；舊的封閉場才付「第二高價」）：
//    館方的畫 → 莊家（casHouseMove "artAuction"）；玩家的畫 → 賣家（扣 feePct% 進博物館資金，casCount "artFee"）。
//    畫從賣家的 P.art.own 搬到得標的人；house.art.own（全館持有幾份）不變。
//    旅客的畫 → 他的集團（扣 feePct%），名冊和份數一起改（art_npc.js 的 casArtNpcSold）；流標 casArtNpcUnsold。別的旅客也可以喊（決定 0243，casArtNpcResold），自己的不能喊。
//  旅客付錢：自己的錢包先出，不夠的集團補（casArtNpcPay）；缺錢、花太多的不喊（casArtNpcCan），跟買架上的畫同壹套。
//  收標是「下次有人摸到拍賣」時才算（lazy），壹場壹個 Firestore 交易，從 open 搬到 done 跟所有錢包、存檔同壹次寫，所以不會付兩次。
//  純函式：「今天」「現在」從參數來。伺服器入口在 functions/casino/art.js。
// ================================================================
import { NUM } from "../core/config.js";
import { casCount, casHouseMove, casHouseWorldOut, casPoolGain, casPoolWorldOut, casWorldLow, casWorldOut, casWorldRoom } from "./book.js";
import { nwUnitOf } from "../world/core.js";
import { hashStr, mulberry32, secretSeed } from "../core/logic_base.js";
import { casArtFix, casArtHouse, casArtPrice, casArtSellBase, casArtTaken } from "./art.js";
import { casArtBookMay, casArtBookNpc, casArtBookSold, casArtReopenDay } from "./art_book.js";
import { casArtNpcAucCap, casArtNpcCan, casArtNpcDayMax, casArtNpcDid, casArtNpcMax, casArtNpcSpend, casArtNpcOffer, casArtNpcPay, casArtNpcResold, casArtNpcSold, casArtNpcUnsold } from "./art_npc.js";
import { casBondFix } from "../bank/bond.js";
import { casNum } from "./core.js";
import { npcNameNow } from "../npc/core.js";

const auBox = v => !!v && typeof v === "object" && !Array.isArray(v);
const auN = v => (Number.isFinite(+v) ? Math.max(0, Math.floor(+v)) : 0);
const auDay = s => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const auFill = (s, o) => Object.keys(o).reduce((t, k) => t.split("{" + k + "}").join(String(o[k])), s);
const auHas = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const auDiff = (a, b) => { const f = s => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d); }; return Math.round((f(b) - f(a)) / 86400000); };
const auUnit = n => Math.floor(n / NUM.auction.unit) * NUM.auction.unit;

export const CAS_AUC = {
  title: "拍賣", sub: "稀有的畫另外開拍，公開喊價：大家看得到現在最高是誰、多少；時間到最高的人得標，付自己喊的價。",
  cryOk: "「{title}」你喊 {n}，現在最高是你。被超過會馬上退錢。", topNow: "現在最高：{who}，{n}", noTop: "還沒有人喊價",
  outbid: "「{title}」{who}喊到 {n}，超過你了，籌碼退回來了。", counter: ["「{title}」{who}馬上喊到 {n}，你的 {mine} 退回來了。", "「{title}」{who}頭也沒抬，喊了 {n}。你的 {mine} 退回來了。", "「{title}」{who}咳了壹聲，喊 {n}。你的 {mine} 退回來了。", "「{title}」{who}慢慢舉起牌子：{n}。你的 {mine} 退回來了。"], // 旅客當場回喊：每位旅客固定用自己那句
  stepLow: "不夠高，現在至少要喊 {n}。", ceilFull: "這幅已經喊到上限 {n}，先喊到的人得標。", already: "現在最高就是你，不用再喊。", extended: "最後幾分鐘有人喊價，收標延到 {when}。",
  mailFrom: "拍賣行", mailTitle: "拍賣收標：{title}", outTitle: "有人出更高價：{title}",
  sellTitle: "你的畫有人喊價：{title}", sellLine: "你的「{title}」有人喊價了：{who}，{n}。", sellMore: "你的「{title}」現在最高是{who}，{n}。", soonTitle: "快收標了：{title}", soonLine: "「{title}」再 {left} 分鐘收標，現在最高是{who}，{n}。", soonTop: "「{title}」再 {left} 分鐘收標，現在最高還是你，{n}。", soonSell: "你的「{title}」再 {left} 分鐘收標，現在最高是{who}，{n}。",
  house: "館方", player: "館友", bid: "出價", raise: "加價", cancel: "取消", list: "拿去拍", mine: "我的出價", ends: "收標", bidders: "{n} 人出價", none: "還沒有人出價",
  bidOk: "「{title}」出價 {n}，鎖住 {lock} 籌碼，收標前不能撤。", raiseOk: "「{title}」的出價加到 {n}。",
  listOk: "「{title}」放上拍賣，底價 {n}，{when}收標。", cancelOk: "「{title}」取消拍賣，畫回到你手上。",
  wonLine: "拍到「{title}」，付 {n}。", lostLine: "「{title}」沒有拍到，鎖住的籌碼退回。", fullLine: "「{title}」你喊得最高，可是收藏架放滿了，這場流標，籌碼退回。", capLine: "「{title}」你喊得最高，可是賣家今天靠拍賣多收的錢到上限了，這場流標，籌碼退回。", lessLine: "賣家今天多收的錢到上限，少付 {n}，退給你了。", soldLine: "「{title}」賣出，{n}（扣掉 {fee} 手續費）進了你的錢包。", unsoldLine: "「{title}」流標，畫回到你手上。",
  bad: "這場拍賣沒辦法這樣做。", gone: "找不到這場拍賣，可能已經收標了。", reload: "拍賣改成公開喊價了，請重新整理這壹頁再喊。", closed: "這場拍賣已經收標。", nomode: "要用挑戰模式的參觀者才能拍賣。",
  young: "帳號要開了 {n} 天以上才能拍賣，還要 {left} 天。", self: "不能對自己的畫出價。", dup: "這幅畫你已經收藏了，不用再拍。", full: "收藏架放滿了（最多 {n} 幅），先賣回壹幅。",
  low: "出價不能低於底價 {n}。", high: "出價最高 {n}（館友拍賣綁在館方價的 {pct}% 以內）。", up: "出價只能往上加，目前是 {n}。", poor: "籌碼不夠，還差 {n}。", crowd: "這場出價的人已經滿了。",
  notOwn: "你沒有收藏這幅畫。", locked: "這幅畫正在拍賣，不能賣回也不能再拍。", listCap: "壹個人最多同時拍 {n} 幅。",
  npcHintRich: "{t}太貴，旅客大多買不起。",
  priceRange: "底價要在館方價的 {lo}%～{hi}%（{a}～{b}）。", listNet: "底價是你最低願意賣的價。照底價成交，扣手續費拿 {net}；直接賣回館方拿 {back}。", listRange: "現價 {cur}，底價可訂 {a}～{b}。", resLow: "{c} 成，比較好賣", resBack: "不低於賣回", listLess: "照這個底價成交，比直接賣回少拿 {d}。", listSafe: "這個底價成交不會比賣回少拿，但比較常流標。", premium: "你今天靠拍賣收的溢價已經到上限了，明天再來。", hasBids: "已經有人出價了，不能取消。",
  direct: "這幅是稀有的畫，只在拍賣買得到。", npcWho: "館外的收藏家 {name}",
  cryRule: "要更高，至少比現在多 {step}%。只鎖現在最高那位的籌碼，被超過馬上退。最後 {min} 分鐘有人喊，收標就延到他喊的 {min} 分鐘後，最多晚 {max} 分鐘。",
  rule: "稀有的畫（珍藏、孤品）展出後 {days} 天、台灣 {hour} 點收標；館友和收藏家拿出來拍的，從開拍那天算，天數壹樣。旅客喊館友的畫，第壹口就喊他心裡的價，不從底價喊起。館友的畫底價要在館方價的 {lo}%～{hi}%，成交抽 {fee}% 進博物館資金；帳號要開 {age} 天以上。館外的收藏家有時也把手上的畫拿出來拍，底價是當天的館方價，那種場館友和別的旅客都會喊。沒人要的珍藏、賣回館方的畫，過 {again} 天自動再拍壹場，底價是當天的館方價。",
};

// 喊價的規則那句（數字讀 NUM）
export const casAucCryRule = () => auFill(CAS_AUC.cryRule, { step: NUM.auction.stepPct, min: NUM.auction.snipeMin, max: NUM.auction.snipeMaxMin });

// ---------- 時間 ----------
// 展出那天（date）起算 days 天後的 closeHour 點（台灣）＝毫秒。換日是 05:00，所以 22:00 還是同壹天
export const casAucCloseAt = (date, days = NUM.auction.closeDays) => {
  const [y, m, d] = date.split("-").map(Number);
  return Date.UTC(y, m - 1, d + days, NUM.auction.closeHour - 8, 0, 0);
};
const auWhen = ms => { const t = new Date(ms + 8 * 3600000); return `${t.getUTCMonth() + 1}/${t.getUTCDate()} ${String(t.getUTCHours()).padStart(2, "0")}:${String(t.getUTCMinutes()).padStart(2, "0")}`; };

// ---------- 存的東西 ----------
const auKind = k => (k === "player" || k === "npc" ? k : "house");
const auSeller = a => (a.kind === "house" ? CAS_AUC.house : a.kind === "npc" ? auFill(CAS_AUC.npcWho, { name: npcNameNow(a.npc, a.by) || "" }) : a.by || CAS_AUC.player);
// 喊過的壹筆（館友記 uid、旅客記 npc）；uid 只留在伺服器，不給畫面
const auCryRow = t => Object.assign(typeof t.npc === "string" ? { npc: t.npc } : { u: String(t.u || "") }, { name: String(t.name || "").slice(0, 24), amt: auN(t.amt), at: auN(t.at) });
// 拍賣文件補欄位、丟壞的
export function casAucDocFix(d) {
  if (!auBox(d)) d = {};
  d.v = 1; d.seq = auN(d.seq);
  d.open = (Array.isArray(d.open) ? d.open : []).filter(a => auBox(a) && typeof a.id === "string" && typeof a.work === "string" && auBox(a.bids) && Number.isFinite(+a.closeAt)).map(a => {
    const bids = {};
    for (const u of Object.keys(a.bids)) if (u !== "__proto__" && auBox(a.bids[u]) && auN(a.bids[u].amt) > 0) bids[u] = { amt: auN(a.bids[u].amt), n: auN(a.bids[u].n), at: auN(a.bids[u].at) };
    const t = a.top, top = auBox(t) && auN(t.amt) > 0 && (typeof t.u === "string" || typeof t.npc === "string") ? Object.assign(typeof t.u === "string" ? { u: t.u } : { npc: t.npc }, { name: String(t.name || "").slice(0, 24), amt: auN(t.amt), at: auN(t.at) }) : null;
    const pub = a.pub === true ? { pub: true, ref: auN(a.ref), base: Number.isFinite(+a.base) ? +a.base : +a.closeAt, top, ...(a.sellTold === true ? { sellTold: true } : {}), ...(a.soonTold === true ? { soonTold: true } : {}), hist: (Array.isArray(a.hist) ? a.hist : []).filter(x => auBox(x) && auN(x.amt) > 0).map(auCryRow).slice(-NUM.auction.histKeep) } : {};
    if (typeof a.by === "string" && a.by) pub.by = a.by.slice(0, 24);
    if (a.kind === "npc" && typeof a.npc === "string") pub.npc = a.npc;
    return { ...pub, id: a.id, kind: auKind(a.kind), work: a.work, title: String(a.title || "").slice(0, 40), tier: auN(a.tier), date: auDay(a.date) ? a.date : "", seller: typeof a.seller === "string" && a.seller ? a.seller : null,
      reserve: auN(a.reserve), ceil: auN(a.ceil), opens: auDay(a.opens) ? a.opens : "", closeAt: +a.closeAt, bids };
  });
  d.done = (Array.isArray(d.done) ? d.done : []).filter(x => auBox(x) && typeof x.id === "string").map(x => ({ id: x.id, kind: auKind(x.kind), work: String(x.work || ""), title: String(x.title || "").slice(0, 40), tier: auN(x.tier), price: x.price == null ? null : auN(x.price), closedAt: auN(x.closedAt), ...(typeof x.buyer === "string" && x.buyer ? { buyer: x.buyer.slice(0, 24) } : {}), ...(typeof x.who === "string" && x.who ? { who: x.who.slice(0, 24) } : {}), ...(typeof x.by === "string" && x.by ? { by: x.by.slice(0, 24) } : {}), ...(x.back === true ? { back: true } : {}) })).slice(-NUM.auction.recent);
  return d;
}
// 錢包：w.auc
export function casAucWallet(w) {
  if (!auBox(w.auc)) w.auc = {};
  const bids = {};
  if (auBox(w.auc.bids)) for (const k of Object.keys(w.auc.bids)) if (k !== "__proto__" && auN(w.auc.bids[k]) > 0) bids[k] = auN(w.auc.bids[k]);
  w.auc.bids = bids;
  w.auc.notes = (Array.isArray(w.auc.notes) ? w.auc.notes : []).filter(s => typeof s === "string").slice(-5); // 收標的結果（畫面看過就清掉）
  w.auc.hold = Object.keys(bids).reduce((s, k) => s + bids[k], 0); // 永遠由出價算出來，不會對不上
  return w.auc;
}

// ---------- 哪些畫要拍 ----------
// work：{ tier, auction }。稀有的（珍藏、孤品）或內容標了 auction 的，只在拍賣買得到
export const casAucWanted = work => !!work && (auN(work.tier) >= NUM.auction.minTier || !!work.auction);
// 照登記的畫（works：[{ id, date, tier, title, auction }]）補館方的拍賣。只開「已經展出、還沒收標」的；回傳新開了幾場。底價＝展出那天的館方價 × 100%
export function casAucOpenHouse(doc, works, day, nowMs, house) {
  let n = 0;
  for (const wk of works) {
    if (!wk || !casAucWanted(wk) || !auDay(wk.date) || !auDay(day) || typeof wk.id !== "string") continue;
    const id = "h~" + wk.id;
    if (auDiff(wk.date, day) < 0 || doc.open.some(a => a.id === id)) continue;
    const closeAt = casAucCloseAt(wk.date);
    if (closeAt <= nowMs) continue; // 收標的時間已經過了：不補開（上線前的舊畫、收完的不會再開）
    const reserve = auUnit(casArtPrice({ tier: wk.tier, date: wk.date }, wk.id, wk.date, house || null) * NUM.auction.houseReservePct / 100);
    doc.open.push({ id, kind: "house", work: wk.id, title: String(wk.title || "").slice(0, 40), tier: auN(wk.tier), date: wk.date, seller: null, reserve, ceil: 0, opens: wk.date, closeAt, bids: {}, pub: true, ref: reserve, base: closeAt, top: null, hist: [] });
    n++;
  }
  return n;
}

// 收回庫房滿 reopenDays 天的再開一場（哪些、哪天看 casArtReopenDay）。底價＝當天的館方價。跟旅客拿出來拍同一個交易、一天看一次。回傳新開了幾場
export function casAucReopen(doc, house, book, works, day, nowMs) {
  let n = 0;
  for (const wk of works) {
    if (!wk || typeof wk.id !== "string" || !auDay(wk.date) || !auDay(day) || wk.date > day || doc.open.some(a => a.work === wk.id) || casArtTaken(house, book, wk.id)) continue;
    const opens = casArtReopenDay(wk, book, day);
    if (!opens || opens > day) continue;
    const closeAt = casAucCloseAt(opens), reserve = auUnit(casArtPrice({ tier: wk.tier, date: wk.date }, wk.id, day, house));
    if (closeAt <= nowMs) continue;
    doc.open.push({ id: "r~" + (++doc.seq), kind: "house", work: wk.id, title: String(wk.title || "").slice(0, 40), tier: auN(wk.tier), date: wk.date, seller: null, reserve, ceil: 0, opens, closeAt, bids: {}, pub: true, ref: reserve, base: closeAt, top: null, hist: [] });
    n++;
  }
  return n;
}
// 旅客拿手上的畫出來拍（決定 0229 第五題）：每天第壹次摸到時叫，挑畫和名冊在 art_npc.js。底價＝當天的館方價，沒有上限。回傳新開了幾場
export function casAucOpenNpc(doc, house, book, works, day, nowMs, list) {
  if (doc.offerDay === day) return 0;
  doc.offerDay = day;
  const offers = casArtNpcOffer(house, book, works, day, list), closeAt = casAucCloseAt(day);
  for (const o of offers) {
    const wk = works.find(x => x.id === o.id), n = list.find(p => p.id === o.npc);
    doc.open.push({ id: "n~" + (++doc.seq), kind: "npc", npc: o.npc, by: String(n.name || "").slice(0, 24), work: o.id, title: String(wk.title || "").slice(0, 40), tier: auN(wk.tier), date: wk.date, seller: null, reserve: o.price, ceil: 0, opens: day, closeAt, bids: {}, pub: true, ref: o.price, base: closeAt, top: null, hist: [] });
  }
  return offers.length;
}

// ---------- 帳號年齡 ----------
const auAge = (w, day) => { const B = casBondFix(w, day); return B.born && auDay(B.born) ? auDiff(B.born, day) : 0; };
const auYoung = (w, day) => { const a = auAge(w, day); return a < NUM.auction.minAge ? auFill(CAS_AUC.young, { n: NUM.auction.minAge, left: NUM.auction.minAge - a }) : null; };

// ---------- 出價 ----------
// 出價或加價。w 錢包、P 存檔（挑戰模式的）、uid、id 拍賣 id、amt 要出的價。只往上加，不能撤
// opt（公開喊價用）：{ name 我的暱稱, prevWallet 被超過那位的錢包（館友的話一定要給）, npcList, secret, house, econ, book 名冊 }
export function casAucBid(doc, w, P, uid, id, amt, day, nowMs, opt = {}) {
  const C = NUM.auction, A = casArtFix(P);
  if (!A) return { ok: false, reason: CAS_AUC.nomode };
  const a = doc.open.find(x => x.id === id);
  if (!a) return { ok: false, reason: CAS_AUC.gone };
  if (nowMs >= a.closeAt) return { ok: false, reason: CAS_AUC.closed };
  if (a.seller === uid) return { ok: false, reason: CAS_AUC.self };
  const young = auYoung(w, day);
  if (young) return { ok: false, reason: young };
  if (auHas(A.own, a.work)) return { ok: false, reason: CAS_AUC.dup };
  if (Object.keys(A.own).length >= NUM.art.holdMax) return { ok: false, reason: auFill(CAS_AUC.full, { n: NUM.art.holdMax }) };
  amt = Number.isFinite(+amt) ? Math.floor(+amt) : 0;
  if (a.pub && !opt.pub) return { ok: false, reason: CAS_AUC.reload }; // 改版前就開著的網頁：上面寫的還是舊規則，不能照公開喊價鎖他的錢
  if (a.pub) return auCry(doc, a, w, uid, amt, day, nowMs, opt);
  if (amt < a.reserve) return { ok: false, reason: auFill(CAS_AUC.low, { n: casNum(a.reserve) }) };
  if (a.ceil > 0 && amt > a.ceil) return { ok: false, reason: auFill(CAS_AUC.high, { n: casNum(a.ceil), pct: C.ceilPct }) };
  const old = auHas(a.bids, uid) ? a.bids[uid] : null;
  if (!old && Object.keys(a.bids).length >= C.maxBidders) return { ok: false, reason: CAS_AUC.crowd };
  if (old && amt <= old.amt) return { ok: false, reason: auFill(CAS_AUC.up, { n: casNum(old.amt) }) };
  const delta = amt - (old ? old.amt : 0), L = casAucWallet(w);
  if (!Number.isFinite(+w.chips) || w.chips < delta) return { ok: false, reason: auFill(CAS_AUC.poor, { n: casNum(delta - Math.max(0, w.chips)) }) };
  w.chips -= delta; L.bids[id] = amt; L.hold += delta;
  a.bids[uid] = { amt, n: ++doc.seq, at: nowMs };
  return { ok: true, id, amt, lines: [auFill(old ? CAS_AUC.raiseOk : CAS_AUC.bidOk, { title: a.title, n: casNum(amt), lock: casNum(amt) })] };
}

// ---------- 公開喊價 ----------
// 下一口至少要多少：沒人喊就是底價；有人喊就再多 stepPct%（照 unit 進位）。有上限的場，不夠壹口但還沒到頂可以直接喊到頂
export function casAucNext(a) {
  const C = NUM.auction;
  if (!a.top) return a.reserve;
  const n = a.top.amt + Math.max(C.unit, Math.ceil(a.top.amt * C.stepPct / 100 / C.unit) * C.unit);
  return a.ceil > 0 && n > a.ceil && a.top.amt < a.ceil ? a.ceil : n;
}
// 最後 snipeMin 分鐘有人喊：延到現在＋snipeMin 分鐘，最多比原本晚 snipeMaxMin 分鐘。回傳有沒有延
function auExtend(a, nowMs) {
  const C = NUM.auction, to = Math.min(a.base + C.snipeMaxMin * 60000, nowMs + C.snipeMin * 60000);
  if (to <= a.closeAt) return false;
  a.closeAt = to; return true;
}
// 把原本最高那位換掉：館友的鎖住的籌碼馬上退
function auRelease(a, prevWallet) {
  const t = a.top;
  if (!t || !t.u || !prevWallet) return 0;
  const L = casAucWallet(prevWallet), back = auN(L.bids[a.id]);
  if (back) { prevWallet.chips += back; delete L.bids[a.id]; L.hold -= back; }
  return back;
}
// 換成新的最高，記進「喊過的」
function auTop(a, top) { a.top = top; a.hist = (Array.isArray(a.hist) ? a.hist : []).concat(auCryRow(top)).slice(-NUM.auction.histKeep); }
const auTopName = t => (t.npc ? auFill(CAS_AUC.npcWho, { name: npcNameNow(t.npc, t.name) }) : t.name || CAS_AUC.player);
// 「你被超過了」那句：現在最高的是誰、多少（信、通知、拍賣頁都用這壹句）
export const casAucOutLine = a => auFill(CAS_AUC.outbid, { title: a.title, who: auTopName(a.top), n: casNum(a.top.amt) });
// 賣家要知道的那句：自己的畫有人喊價（旅客喊的也算）。first：這場第壹次，要馬上跳；之後只換信裡的價（每壹口都跳會吵）。跳過沒有記在這場上，會改 a
export function casAucSellNews(a) {
  if (!a.pub || a.kind !== "player" || !a.seller || !a.top) return null;
  const first = !a.sellTold; a.sellTold = true;
  return { uid: a.seller, first, text: auFill(first ? CAS_AUC.sellLine : CAS_AUC.sellMore, { title: a.title, who: auTopName(a.top), n: casNum(a.top.amt) }) };
}
// 快收標了要不要提醒：收標前 soonMin 分鐘內、有人喊過、還沒提醒過。看原本的收標時間，延長以後不會再提醒壹次
export const casAucSoonMay = (a, nowMs) => !!a.pub && !!a.top && !a.soonTold && nowMs < a.closeAt && a.base - nowMs <= NUM.auction.soonMin * 60000;
// 提醒喊過這場的館友和賣家：{ uid: 句子 }，沒有要提醒的回 null。提醒過記在這場上，會改 a
export function casAucSoon(a, nowMs) {
  if (!casAucSoonMay(a, nowMs)) return null;
  const o = { title: a.title, left: Math.max(1, Math.round((a.closeAt - nowMs) / 60000)), who: auTopName(a.top), n: casNum(a.top.amt) }, out = {};
  for (const x of a.hist.concat(a.top)) if (x.u) out[x.u] = auFill(x.u === a.top.u ? CAS_AUC.soonTop : CAS_AUC.soonLine, o);
  if (a.kind === "player" && a.seller) out[a.seller] = auFill(CAS_AUC.soonSell, o);
  a.soonTold = true; return out;
}
function auCry(doc, a, w, uid, amt, day, nowMs, opt) {
  if (a.top && a.top.u === uid) return { ok: false, reason: CAS_AUC.already };
  if (a.ceil > 0 && a.top && a.top.amt >= a.ceil) return { ok: false, reason: auFill(CAS_AUC.ceilFull, { n: casNum(a.ceil) }) };
  const next = casAucNext(a);
  if (amt < next) return { ok: false, reason: a.top ? auFill(CAS_AUC.stepLow, { n: casNum(next) }) : auFill(CAS_AUC.low, { n: casNum(a.reserve) }) };
  if (a.ceil > 0 && amt > a.ceil) return { ok: false, reason: auFill(CAS_AUC.high, { n: casNum(a.ceil), pct: NUM.auction.ceilPct }) };
  if (!Number.isFinite(+w.chips) || w.chips < amt) return { ok: false, reason: auFill(CAS_AUC.poor, { n: casNum(amt - Math.max(0, w.chips)) }) };
  const prev = a.top && a.top.u ? a.top.u : null;
  if (prev && !opt.prevWallet) return { ok: false, reason: CAS_AUC.bad }; // 退不了錢就不收這壹口
  auRelease(a, opt.prevWallet);
  const L = casAucWallet(w);
  w.chips -= amt; L.bids[a.id] = amt; L.hold += amt;
  auTop(a, { u: uid, name: String(opt.name || CAS_AUC.player).slice(0, 24), amt, at: nowMs });
  const was = a.closeAt, lines = [auFill(CAS_AUC.cryOk, { title: a.title, n: casNum(amt) })];
  auExtend(a, nowMs);
  const out = { ok: true, id: a.id, amt, lines, outbid: prev, seq: ++doc.seq };
  // 旅客在的話當場回喊（沒有計時器，不能等他「下次」）
  const c = casAucNpcCry(doc, a, opt.house, { npcList: opt.npcList, secret: opt.secret, econ: opt.econ, book: opt.book, day, nowMs }, w);
  if (c) { out.countered = true; lines[0] = auFill(CAS_AUC.counter[hashStr(c.npc) % CAS_AUC.counter.length], { title: a.title, who: c.who, n: casNum(c.amt), mine: casNum(amt) }) + auOwn(opt.npcList, c); }
  if (a.closeAt > was) lines.push(auFill(CAS_AUC.extended, { when: auWhen(a.closeAt) }));
  out.outbidLine = prev ? casAucOutLine(a) : null; // 旅客馬上回喊的話，寫的是旅客
  return out;
}
// 旅客自己的話（content/npc 的 auction.lines.counter）：接在金額那句後面；沒寫就沒有。跟他還肯出多少無關
function auOwn(list, c) {
  const n = (list || []).find(x => x && x.id === c.npc), L = n && n.auction && n.auction.lines && n.auction.lines.counter;
  return L && L.length ? `${c.who}：「${L[hashStr(`${c.npc}|${c.amt}`) % L.length]}」` : "";
}
// 這場有哪幾位旅客想要、各自最多出多少、什麼時候到。用祕密當種子，收標前沒有人知道上限
export function casAucNpcPlan(a, house, ctx) {
  const C = NUM.auction, list = ctx && ctx.npcList;
  if (!a.pub || !Array.isArray(list) || !list.length || !(a.ref > 0) || !C.npcJoinPct) return [];
  const rnd = mulberry32(secretSeed(`${ctx.secret || ""}|${a.id}|npccry`, a.opens));
  const fp = ctx.econ && ctx.econ.foreign ? ctx.econ.foreign.pct : 0;
  const tierName = (NUM.art.tiers[a.tier] || {}).name || "";
  let cand = list.filter(n => n && n.kind !== "trace" && n.id !== a.npc && casArtNpcMax(n) > 0 && n.route && +n.route.auction > 0);
  const out = [], opensAt = a.base - C.closeDays * 86400000;
  for (const pct of [C.npcJoinPct, C.npcSecondPct]) {
    const join = rnd() * 100 < Math.min(100, pct * (1 + fp / 100)), pick = rnd(), m = rnd(), when = rnd();
    const total = cand.reduce((s, n) => s + n.route.auction, 0);
    if (!join || !total) continue;
    let r = pick * total, npc = cand[cand.length - 1];
    for (const n of cand) { r -= n.route.auction; if (r < 0) { npc = n; break; } }
    cand = cand.filter(n => n !== npc);
    const like = (npc.likes || []).includes(tierName) ? 1 + C.npcLikePct / 100 : 1 - C.npcLikePct / 100;
    let limit = auUnit(a.ref * (a.kind === "player" ? (C.npcOwnLoPct + C.npcOwnSpanPct * m) / 100 : 1 + 0.1 * m) * like);
    if (a.kind === "player") limit = Math.min(limit, auUnit(a.ref * C.npcOwnCapPct / 100)); // 收館友的畫有上限：扣掉手續費拿不到超過現價，賣給旅客再買回來壹定虧
    limit = Math.min(limit, casArtNpcMax(npc));
    if (limit >= a.reserve) out.push({ npc, limit, from: Math.floor(opensAt + when * (C.closeDays - 1) * 86400000) });
  }
  return out;
}
// 有沒有哪位旅客可能要喊（只看拍賣文件，不讀莊家）：伺服器先問這個，沒有就不用多讀壹份
export const casAucNpcMay = (a, ctx) => !!a.pub && ctx.nowMs < a.closeAt && casAucNpcPlan(a, null, ctx).some(p => ctx.nowMs >= p.from && p.limit >= casAucNext(a) && !(a.top && a.top.npc === p.npc.id));
// 旅客喊壹口（如果有人想、出得起）。myWallet：最高的是館友時，他的錢包（要退錢）。回傳 { who, amt, outbid } 或 null
export function casAucNpcCry(doc, a, house, ctx, myWallet) {
  const C = NUM.auction;
  if (!a.pub || ctx.nowMs >= a.closeAt || !house || auNpcHas(a, ctx.book)) return null;
  if (a.top && a.top.u && !myWallet) return null;
  if (a.ceil > 0 && a.top && a.top.amt >= a.ceil) return null;
  if (casWorldLow(house, NUM.casino.world)) return null; // 已知世界吃緊：旅客都不喊
  if (a.top && a.top.npc && ctx.nowMs - a.top.at < C.npcGapMin * 60000) return null; // 旅客對旅客至少隔壹陣子：不然每開壹次頁面就漲壹口
  const next = casAucNext(a);
  const fp = ctx.econ && ctx.econ.foreign ? ctx.econ.foreign.pct : 0;
  const dayCap = casArtNpcAucCap(house, fp);
  const closes = x => new Date(x.base + 8 * 3600000).toISOString().slice(0, 10);
  const held = doc.open.filter(x => x !== a && x.pub && x.top && x.top.npc && closes(x) === closes(a));
  const paid = house.art && house.art.npcPaid && house.art.npcPaid.day === closes(a) ? auN(house.art.npcPaid.n) : 0; // 同壹天先收掉的也算
  const byDay = house.art && house.art.npcPaid && house.art.npcPaid.day === closes(a) ? house.art.npcPaid.by || {} : {}; // 每個人那天已經花的（架上、已經收掉的場）
  const sum = paid + held.reduce((s, x) => s + x.top.amt, 0);
  // 他的集團在別場還領先著的（不分哪天收標）：那些錢等於已經答應出去了
  const unitOf = id => { const n = ctx.npcList.find(p => p && p.id === id); return n ? nwUnitOf(house, n) : null; };
  const owed = uid => doc.open.filter(x => x !== a && x.pub && x.top && x.top.npc && unitOf(x.top.npc) === uid).reduce((s, x) => s + x.top.amt, 0);
  // 館友的畫還沒有旅客喊過（館友喊過不算），旅客第壹口就喊他心裡的價（決定 0245）；之後照平常的加價
  const first = a.kind === "player" && !(a.top && a.top.npc) && !(a.hist || []).some(h => h.npc);
  const can = (p, x) => sum + x <= dayCap && held.filter(y => y.top.npc === p.npc.id).reduce((s, y) => s + y.top.amt, 0) + auN(byDay[p.npc.id]) + x <= casArtNpcDayMax(p.npc)
    && casArtNpcCan(house, ctx.book, p.npc, x, ctx.day, owed(nwUnitOf(house, p.npc)))
    && (a.kind !== "player" || x <= casWorldRoom(house, NUM.casino.world)); // 已知世界吃緊時付不出就不喊
  // 額度、存款、集團的錢不夠付心裡的價：喊付得起的，不低於下壹口
  const amtOf = p => {
    const want = first ? Math.max(next, a.ceil > 0 ? Math.min(p.limit, a.ceil) : p.limit) : next;
    if (can(p, want)) return want;
    let lo = next, hi = want;
    for (let mid = auUnit((lo + hi) / 2); mid > lo && mid < hi; mid = auUnit((lo + hi) / 2)) { if (can(p, mid)) lo = mid; else hi = mid; }
    return lo;
  };
  const cand = casAucNpcPlan(a, house, ctx).filter(p => ctx.nowMs >= p.from && p.limit >= next && !(a.top && a.top.npc === p.npc.id) && can(p, next)).sort((x, y) => y.limit - x.limit);
  if (!cand.length) return null;
  const amt = amtOf(cand[0]);
  const npc = cand[0].npc, outbid = a.top && a.top.u ? a.top.u : null;
  auRelease(a, myWallet);
  auTop(a, { npc: npc.id, name: npc.name, amt, at: ctx.nowMs });
  auExtend(a, ctx.nowMs); // 旅客壓著時間喊，館友也要有時間回
  doc.seq++;
  return { who: auTopName(a.top), npc: npc.id, amt, outbid };
}
// 今天收標的場，每位旅客正領先多少：{ 旅客 id: 金額 }。買架上的畫之前要看（casArtNpcBuy）
export function casAucNpcLead(doc, day) {
  const out = {};
  for (const a of doc.open) if (a.pub && a.top && a.top.npc && new Date(a.base + 8 * 3600000).toISOString().slice(0, 10) === day) out[a.top.npc] = auN(out[a.top.npc]) + a.top.amt;
  return out;
}
// 館友的畫收標時還能不能賣：存檔裡有、是這場鎖的，也會核對名冊
const auSellerOk = (a, sellerA, ctx) => !!(sellerA && ctx.wallets[a.seller] && auHas(sellerA.own, a.work) && sellerA.own[a.work].lock === a.id && casArtBookMay(ctx.book, a.seller, { id: a.work, date: a.date }, ctx.day));
// 改版前壹幅可能有好幾份：旅客手上已經有的，不再買館友的第二份（壹幅只記得下壹位旅客）
const auNpcHas = (a, book) => a.kind === "player" && casArtBookNpc(book, a.work);
// 收壹場公開喊價的：時間到最高的得標、付自己喊的價
function auSettlePub(doc, a, ctx) {
  const C = NUM.auction, { house, wallets, saves, day } = ctx, notes = {}, touched = new Set(), seller = a.seller;
  const say = (u, s) => { (notes[u] = notes[u] || []).push(s); if (wallets[u]) { const L = casAucWallet(wallets[u]); L.notes = L.notes.concat(s).slice(-5); } };
  const sellerA = seller && saves[seller] ? casArtFix(saves[seller]) : null;
  const keep = a.kind === "player" ? auSellerOk(a, sellerA, ctx) : true, again = a.kind === "house" && casArtBookSold(ctx.book, a.work); // again：館方以前賣出過，不算新的消費
  const t = a.top, tw = t && t.u ? wallets[t.u] : null;
  if (tw) { const L = casAucWallet(tw), back = auN(L.bids[a.id]); if (back) { tw.chips += back; delete L.bids[a.id]; L.hold -= back; touched.add(t.u); } if (back !== t.amt) a.top = null; } // 鎖對不上的不信
  let sold = null, back2 = false, pw = 0, price = a.top ? a.top.amt : 0, lost = CAS_AUC.lostLine, short = false;
  if (keep && a.top && a.top.npc && !auNpcHas(a, ctx.book)) {
    const n = (Array.isArray(ctx.npcList) ? ctx.npcList : []).find(p => p && p.id === a.top.npc) || { id: a.top.npc }, W = NUM.casino.world; // 名單換掉了：算家計出的
    if (a.kind === "player") {
      if (price <= casWorldRoom(house, NUM.casino.world)) {
        const fee = Math.floor(price * C.feePct / 100), x = sellerA.own[a.work];
        let left = price - fee; // 先付賣家，再付手續費
        pw = casArtNpcPay(house, n, price, day, m => { const p = Math.min(m, left); left -= p; return casWorldOut(wallets[seller], house, "npcArt", p, W) + casPoolWorldOut(house, "budget", "npcArt", m - p); });
        casCount(house, "artFee", fee); casCount(house, "artAuction");
        house.art.paid = Math.max(0, house.art.paid - auN(x.paid)); house.art.own[a.work] = Math.max(0, auN(house.art.own[a.work]) - 1); if (!house.art.own[a.work]) delete house.art.own[a.work];
        delete sellerA.own[a.work]; touched.add(seller);
        say(seller, auFill(CAS_AUC.soldLine, { title: a.title, n: casNum(price - fee), fee: casNum(fee) }) + "（買家是" + auFill(CAS_AUC.npcWho, { name: a.top.name }) + "）");
        sold = { price, fee, winner: null, npc: a.top.name, npcId: a.top.npc };
      }
    } else if (a.kind === "npc") {
      const r = ctx.book ? casArtNpcResold(house, ctx.book, n, { id: a.work, price, day, title: a.title, name: a.top.name }, ctx.npcList) : null; // 旅客跟旅客買：錢、名冊都在裡面
      if (r && r.short) short = true; else if (r) sold = { price, fee: r.fee, winner: null, npc: a.top.name, npcId: a.top.npc };
    } else {
      pw = casArtNpcPay(house, n, price, day, m => casHouseWorldOut(house, "npcArtBuy", m, W)); casCount(house, "artAuction");
      sold = { price, fee: 0, winner: null, npc: a.top.name, npcId: a.top.npc };
    }
    if (sold) { casArtNpcSpend(house, sold.npcId, price, day, true); casArtNpcDid(house, sold.npcId, "buy", a.title, day); }
  } else if (keep && a.top && tw && saves[a.top.u]) {
    const u = a.top.u, WA = casArtFix(saves[u]);
    let prem = 0, fee = 0;
    if (a.kind === "player") { // 賣家每天靠拍賣收的溢價有上限；超過就照上限算（得標的人少付），低過底價就不賣
      const cur = casArtSellBase(sellerA.own[a.work], a.work, day, house), room = Math.max(0, C.premiumDay - auPremToday(sellerA, day));
      price = Math.min(price, cur + room); prem = Math.max(0, price - cur);
    }
    const fit = price >= a.reserve && !auHas(WA.own, a.work) && Object.keys(WA.own).length < NUM.art.holdMax && tw.chips >= price; // 同時領先好幾場：架子滿了的這場流標
    const ns = fit && a.kind === "npc" ? (ctx.book ? casArtNpcSold(house, ctx.book, tw, { id: a.work, title: a.title, price, day, uid: u, name: a.top.name }, ctx.npcList) : null) : null; // 旅客的畫：扣錢、手續費、名冊都在這裡
    if (fit && (a.kind !== "npc" || ns)) {
      if (ns) fee = ns.fee; else tw.chips -= price;
      if (ns) { /* 錢和份數搬好了 */ }
      else if (a.kind === "player") {
        fee = Math.floor(price * C.feePct / 100);
        const x = sellerA.own[a.work];
        wallets[seller].chips += price - fee; casPoolGain(house, "budget", "artFee", fee); casCount(house, "artFee", fee); casCount(house, "artAuction");
        house.art.paid = Math.max(0, house.art.paid - auN(x.paid)) + price;
        delete sellerA.own[a.work];
        if (!auBox(sellerA.prem)) sellerA.prem = {};
        sellerA.prem[day] = auPremToday(sellerA, day) + prem;
        for (const d of Object.keys(sellerA.prem)) if (!auDay(d) || auDiff(d, day) > 14) delete sellerA.prem[d];
        touched.add(seller); say(seller, auFill(CAS_AUC.soldLine, { title: a.title, n: casNum(price - fee), fee: casNum(fee) }));
      } else {
        casHouseMove(house, "artAuction", price); casCount(house, "artAuction");
        house.art.paid += price; house.art.own[a.work] = auN(house.art.own[a.work]) + 1;
      }
      WA.own[a.work] = { tier: a.tier, date: auDay(a.date) ? a.date : day, d: day, paid: price, title: a.title };
      sold = { price, fee, winner: u }; touched.add(u);
      say(u, auFill(CAS_AUC.wonLine, { title: a.title, n: casNum(price) }) + (price < a.top.amt ? auFill(CAS_AUC.lessLine, { n: casNum(a.top.amt - price) }) : ""));
    } else if (price < a.reserve) lost = CAS_AUC.capLine;
    else if (Object.keys(WA.own).length >= NUM.art.holdMax) lost = CAS_AUC.fullLine;
  }
  if (sold && again) casCount(house, "artAgain", price);
  if (tw && (!sold || sold.winner !== t.u)) say(t.u, auFill(lost, { title: a.title }));
  if (!sold && a.kind === "player" && sellerA) {
    if (auHas(sellerA.own, a.work) && sellerA.own[a.work].lock === a.id) delete sellerA.own[a.work].lock;
    touched.add(seller); say(seller, auFill(CAS_AUC.unsoldLine, { title: a.title }));
  }
  if (!sold && a.kind === "npc" && ctx.book) back2 = casArtNpcUnsold(ctx.book, a.work, day, short) && !ctx.book.works[a.work].npcId; // 流標：過陣子再拿出來；流標太多次就捐回館裡
  doc.done.push({ id: a.id, kind: a.kind, work: a.work, title: a.title, tier: a.tier, price: sold ? sold.price : null, closedAt: ctx.nowMs, buyer: sold && sold.npc ? sold.npc : undefined, who: sold && sold.winner ? a.top.name : undefined, by: a.by, ...(back2 ? { back: true } : {}) });
  doc.done = doc.done.slice(-C.recent);
  return { ok: true, sold: !!sold, npc: sold && sold.npc ? sold.npc : null, npcId: sold && sold.npcId ? sold.npcId : null, winner: sold ? sold.winner : null, price: sold ? sold.price : null, fee: sold ? sold.fee : 0, pw, touched: Array.from(touched), notes };
}

// ---------- 玩家拿自己的畫來拍、取消 ----------
// 「不低於賣回」那顆鈕：扣掉手續費後不少於直接賣回的最低底價（照 unit 進位），夾在可訂的範圍裡
export function casAucBackReserve(back, lo, hi, feePct = NUM.auction.feePct) {
  const unit = NUM.auction.unit || 1000, net = r => r - Math.floor(r * feePct / 100);
  let r = Math.ceil(back / (1 - feePct / 100) / unit) * unit;
  while (net(r - unit) >= back) r -= unit;
  while (net(r) < back) r += unit;
  return Math.min(hi, Math.max(lo, r));
}
// 上架時：最低底價超過旅客出得起的上限（收藏家上限；預算只在伺服器，測試擋著沒有旅客更高）就提醒，其他回空字串
export const casAucListHint = (tierName, lo) => (lo > NUM.art.npcCollectorMax ? auFill(CAS_AUC.npcHintRich, { t: tierName }) : "");
export const casAucSellerOpen = (doc, uid) => doc.open.filter(a => a.seller === uid);
// 他是不是正在拍這壹幅：以拍賣文件為準（掛拍、賣回都看這個）
export const casAucSelling = (doc, uid, workId) => casAucSellerOpen(doc, uid).some(a => a.work === workId);
// 這個賣家今天靠拍賣已經收到多少溢價（P.art.prem = { 日期: 溢價 }）
const auPremToday = (A, day) => (auBox(A.prem) ? auN(A.prem[day]) : 0);
// 要拍的畫的底價範圍：{ cur 館方現價, lo, hi }（hi 同時是出價上限）
export function casAucRange(x, id, day, house) {
  const C = NUM.auction, cur = casArtSellBase(x, id, day, house); // 跟賣回館方用同壹個現價
  return { cur, lo: Math.ceil(cur * C.floorPct / 100 / C.unit) * C.unit, hi: auUnit(Math.min(cur * C.ceilPct / 100, cur + C.premiumDay)) };
}
// name：賣家的暱稱（翊文 12-24：名字可以公開）；沒給就寫「館友」
export function casAucList(doc, w, P, uid, house, workId, reserve, day, nowMs, name = "") {
  const C = NUM.auction, A = casArtFix(P);
  if (!A) return { ok: false, reason: CAS_AUC.nomode };
  const young = auYoung(w, day);
  if (young) return { ok: false, reason: young };
  const x = typeof workId === "string" && auHas(A.own, workId) ? A.own[workId] : null;
  if (!x) return { ok: false, reason: CAS_AUC.notOwn };
  if (x.lock || casAucSelling(doc, uid, workId)) return { ok: false, reason: CAS_AUC.locked };
  if (casAucSellerOpen(doc, uid).length >= C.listPerSeller) return { ok: false, reason: auFill(CAS_AUC.listCap, { n: C.listPerSeller }) };
  casArtHouse(house);
  const R = casAucRange(x, workId, day, house);
  reserve = Number.isFinite(+reserve) ? Math.floor(+reserve) : 0;
  if (reserve < R.lo || reserve > R.hi) return { ok: false, reason: auFill(CAS_AUC.priceRange, { lo: C.floorPct, hi: C.ceilPct, a: casNum(R.lo), b: casNum(R.hi) }) };
  if (auPremToday(A, day) >= C.premiumDay) return { ok: false, reason: CAS_AUC.premium };
  const closeAt = casAucCloseAt(day);
  const aid = "p~" + (++doc.seq);
  doc.open.push({ id: aid, kind: "player", work: workId, title: x.title, tier: x.tier, date: x.date, seller: uid, reserve, ceil: R.hi, opens: day, closeAt, bids: {}, pub: true, ref: R.cur, base: closeAt, top: null, hist: [], ...(name ? { by: String(name).slice(0, 24) } : {}) });
  x.lock = aid;
  return { ok: true, id: aid, lines: [auFill(CAS_AUC.listOk, { title: x.title, n: casNum(reserve), when: auWhen(closeAt) })] };
}
export function casAucCancel(doc, P, uid, id) {
  const A = casArtFix(P);
  if (!A) return { ok: false, reason: CAS_AUC.nomode };
  const i = doc.open.findIndex(x => x.id === id);
  if (i < 0) return { ok: false, reason: CAS_AUC.gone };
  const a = doc.open[i];
  if (a.seller !== uid) return { ok: false, reason: CAS_AUC.bad };
  if (Object.keys(a.bids).length > 0 || a.top) return { ok: false, reason: CAS_AUC.hasBids };
  doc.open.splice(i, 1);
  if (auHas(A.own, a.work) && A.own[a.work].lock === id) delete A.own[a.work].lock;
  return { ok: true, lines: [auFill(CAS_AUC.cancelOk, { title: a.title })] };
}

// ---------- 收標 ----------
export const casAucDue = (doc, nowMs) => doc.open.filter(a => nowMs >= a.closeAt).map(a => a.id);
// 這場收標要動到哪些人（伺服器先讀好他們的錢包、存檔）：出價的人、賣家
export const casAucPeople = a => Array.from(new Set(Object.keys(a.bids).concat(a.top && a.top.u ? [a.top.u] : [], a.seller ? [a.seller] : [])));
// NPC 買家（步驟 4）：回 { npc, amt } 或 null。ref 是參考價（玩家的畫：現價；館方的畫：底價）。種子有祕密，收標前沒人知道
export function casAucNpcBid(a, ref, house, ctx) {
  const C = NUM.auction, list = ctx.npcList, day = ctx.day;
  if (!Array.isArray(list) || !list.length || !(ref > 0) || !C.npcJoinPct) return null;
  const rnd = mulberry32(secretSeed(`${ctx.secret || ""}|${a.id}|npcbuy`, a.opens));
  const fp = ctx.econ && ctx.econ.foreign ? ctx.econ.foreign.pct : 0; // 外資 NPC 來得多（劇情經濟事件 foreign）：出價機率和壹天總額都 ×（1＋pct%）
  if (rnd() * 100 >= Math.min(100, C.npcJoinPct * (1 + fp / 100))) return null;
  const A = house.art, spent = A.npcPaid && A.npcPaid.day === day ? A.npcPaid : { day, n: 0, by: {} };
  const dayCap = casArtNpcAucCap(house, fp);
  const tierName = (NUM.art.tiers[a.tier] || {}).name || "";
  const cand = list.filter(n => n && n.kind !== "trace" && n.budget && n.budget.max > 0 && n.route && +n.route.auction > 0);
  const total = cand.reduce((s, n) => s + n.route.auction, 0);
  if (!total) return null;
  let r = rnd() * total, npc = cand[cand.length - 1];
  for (const n of cand) { r -= n.route.auction; if (r < 0) { npc = n; break; } }
  const like = (npc.likes || []).includes(tierName) ? 1 + C.npcLikePct / 100 : 1 - C.npcLikePct / 100;
  const mult = a.kind === "player" ? 0.8 + 0.2 * rnd() : 1 + 0.1 * rnd();
  let amt = auUnit(ref * mult * like);
  amt = Math.min(amt, npc.budget.max, npc.budget.perDay - auN(spent.by[npc.id]), dayCap - auN(spent.n));
  if (amt < a.reserve || amt <= 0) return null;
  if (a.kind === "player" && amt > casWorldRoom(house, NUM.casino.world)) return null; // 玩家賣給 NPC：已知世界付，吃緊時付不出就不出價
  return { npc, amt };
}
// 算壹場。ctx：{ house, wallets: { uid: 錢包 }, saves: { uid: 存檔的 P（挑戰模式的，沒有就沒這個 key） }, day, nowMs, npcList?: NPC 名單, secret?: 伺服器祕密, book: 館藏名冊（核對賣家；旅客的畫壹定要給，會改） }
// 會改 doc、錢包、P、house，壹次做完：open 搬到 done，鎖退回，得標的付自己喊的（舊的封閉場才付第二高價）。
// 回傳 { ok, sold, winner, price, fee, touched: [要寫回的 uid], notes: { uid: [話] } }
export function casAucSettle(doc, id, ctx) {
  const i = doc.open.findIndex(x => x.id === id);
  if (i < 0) return { ok: false, reason: CAS_AUC.gone };
  const a = doc.open[i], C = NUM.auction, { house, wallets, saves, day } = ctx;
  casArtHouse(house);
  doc.open.splice(i, 1); // 先搬走：同壹次寫進去，不會再被算第二次
  if (a.pub) return auSettlePub(doc, a, ctx);
  const notes = {}, touched = new Set();
  const say = (u, s) => { (notes[u] = notes[u] || []).push(s); if (wallets[u]) { const L = casAucWallet(wallets[u]); L.notes = L.notes.concat(s).slice(-5); } };
  // 1 所有鎖退回（鎖對不上的出價不信、不退）
  const ok = [];
  for (const u of Object.keys(a.bids)) {
    const w = wallets[u];
    if (!w) continue;
    const L = casAucWallet(w), amt = a.bids[u].amt;
    if (L.bids[id] !== amt) continue;
    w.chips += amt; delete L.bids[id]; L.hold -= amt; touched.add(u);
    ok.push({ u, amt, n: a.bids[u].n });
  }
  // 2 能拿畫的人，高價先、同價先出的先
  const seller = a.seller, sellerA = seller && saves[seller] ? casArtFix(saves[seller]) : null;
  const ranks = ok.sort((p, q) => q.amt - p.amt || p.n - q.n).filter(b => {
    const A = saves[b.u] ? casArtFix(saves[b.u]) : null;
    return A && !auHas(A.own, a.work) && Object.keys(A.own).length < NUM.art.holdMax && wallets[b.u].chips >= b.amt;
  });
  const keep = a.kind === "player" ? auSellerOk(a, sellerA, ctx) : true; // 賣家的畫不見了、名冊上不是他的：流標
  let sold = null;
  // NPC 買家：出價比最高的玩家高才得標（同價玩家先），得標的 NPC 付的是已知世界的錢
  const refPx = a.kind === "player" ? (sellerA && auHas(sellerA.own, a.work) ? casArtSellBase(sellerA.own[a.work], a.work, day, house) : 0) : a.reserve;
  const nb = keep && !auNpcHas(a, ctx.book) ? casAucNpcBid(a, refPx, house, ctx) : null;
  if (nb && (!ranks.length || nb.amt > ranks[0].amt)) {
    const price = Math.max(a.reserve, ranks.length ? ranks[0].amt : a.reserve), name = nb.npc.name;
    if (a.kind === "player") {
      const fee = Math.floor(price * C.feePct / 100), x = sellerA.own[a.work];
      casWorldOut(wallets[seller], house, "npcArt", price - fee, NUM.casino.world); casPoolWorldOut(house, "budget", "npcArt", fee); casCount(house, "artFee", fee); casCount(house, "artAuction");
      house.art.paid = Math.max(0, house.art.paid - auN(x.paid)); house.art.own[a.work] = Math.max(0, auN(house.art.own[a.work]) - 1); if (!house.art.own[a.work]) delete house.art.own[a.work]; // 變成館外收藏家的收藏
      delete sellerA.own[a.work]; touched.add(seller);
      say(seller, auFill(CAS_AUC.soldLine, { title: a.title, n: casNum(price - fee), fee: casNum(fee) }) + "（買家是館外的收藏家：" + name + "）");
      sold = { price, fee, winner: null, npc: name };
    } else {
      casHouseWorldOut(house, "npcArtBuy", price, NUM.casino.world); casCount(house, "artAuction");
      sold = { price, fee: 0, winner: null, npc: name };
    }
    casArtNpcSpend(house, nb.npc.id, price, day, true);
  } else if (keep && ranks.length) {
    const top = ranks[0], second = Math.max(ranks.length > 1 ? ranks[1].amt : a.reserve, nb ? nb.amt : 0); // NPC 沒贏也會把價格抬到他的出價
    let price = Math.max(a.reserve, Math.min(top.amt, second)), prem = 0;
    if (a.kind === "player") { // 賣家每天靠拍賣收的溢價有上限；超過就照上限算，低過底價就不賣
      const cur = casArtSellBase(sellerA.own[a.work], a.work, day, house), room = Math.max(0, C.premiumDay - auPremToday(sellerA, day));
      price = Math.min(price, cur + room); prem = Math.max(0, price - cur);
    }
    if (price >= a.reserve) {
      const win = wallets[top.u], WA = casArtFix(saves[top.u]);
      win.chips -= price;
      let fee = 0;
      if (a.kind === "player") {
        fee = Math.floor(price * C.feePct / 100);
        const x = sellerA.own[a.work];
        wallets[seller].chips += price - fee; casPoolGain(house, "budget", "artFee", fee); casCount(house, "artFee", fee); casCount(house, "artAuction");
        house.art.paid = Math.max(0, house.art.paid - auN(x.paid)) + price;
        delete sellerA.own[a.work];
        if (!auBox(sellerA.prem)) sellerA.prem = {};
        sellerA.prem[day] = auPremToday(sellerA, day) + prem;
        for (const d of Object.keys(sellerA.prem)) if (!auDay(d) || auDiff(d, day) > 14) delete sellerA.prem[d];
        touched.add(seller); say(seller, auFill(CAS_AUC.soldLine, { title: a.title, n: casNum(price - fee), fee: casNum(fee) }));
      } else {
        casHouseMove(house, "artAuction", price); casCount(house, "artAuction");
        house.art.paid += price; house.art.own[a.work] = auN(house.art.own[a.work]) + 1;
      }
      WA.own[a.work] = { tier: a.tier, date: auDay(a.date) ? a.date : day, d: day, paid: price, title: a.title };
      sold = { price, fee, winner: top.u }; touched.add(top.u);
      say(top.u, auFill(CAS_AUC.wonLine, { title: a.title, n: casNum(price) }));
    }
  }
  for (const b of ok) if (!sold || b.u !== sold.winner) say(b.u, auFill(CAS_AUC.lostLine, { title: a.title }));
  if (!sold && a.kind === "player" && sellerA) { // 流標：畫解鎖
    if (auHas(sellerA.own, a.work) && sellerA.own[a.work].lock === id) delete sellerA.own[a.work].lock;
    touched.add(seller); say(seller, auFill(CAS_AUC.unsoldLine, { title: a.title }));
  }
  doc.done.push({ id, kind: a.kind, work: a.work, title: a.title, tier: a.tier, price: sold ? sold.price : null, closedAt: ctx.nowMs, buyer: sold && sold.npc ? sold.npc : undefined }); // buyer：NPC 買家的名字（公告「得標：館外的收藏家（名字）」）
  doc.done = doc.done.slice(-C.recent);
  return { ok: true, sold: !!sold, npc: sold && sold.npc ? sold.npc : null, npcId: sold && sold.npc ? nb.npc.id : null, winner: sold ? sold.winner : null, price: sold ? sold.price : null, fee: sold ? sold.fee : 0, touched: Array.from(touched), notes };
}

// 拍賣行會寄的信：收標、被超過、自己的畫有人喊價、快收標了，編號開頭各不同，才不會互相蓋掉。
// 伺服器寄信、信箱認信（「去看拍賣」的鈕）都讀這壹份；多壹種信就加在這裡，不要自己寫開頭（12-25：多了兩種，信箱認不得）
export const CAS_AUC_MAIL = { done: "auc", out: "aucx", sell: "aucs", soon: "aucn" };
export const casAucMailId = (kind, id) => { const head = CAS_AUC_MAIL[kind]; if (!head) throw new Error("沒有這種拍賣的信：" + kind); return (head + "-" + id).replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 100); };
export const casAucIsMail = id => Object.values(CAS_AUC_MAIL).includes(String(id).split("-")[0]);
// 收標通知信（11-14，翊文：得標的、賣家、沒拍到的都要收到通知）：casAucSettle 回傳的 notes（{ uid: [句子] }）每人寫成壹封信，
// 寄到伺服器的信箱（mail/{uid}/items/{id}，跟招領、來訪謝禮同壹套）。沒有附件、領了就收進自己的信箱。
// 編號照 casAucMailId（壹場壹人壹種信壹封，重跑不會寄兩次）；kind 不寫就是收標。只有被收標的人收到，不貼 Discord。回傳 [{ uid, mail }]
export function casAucMails(id, a, notes, day, days, title = CAS_AUC.mailTitle, kind = "done") {
  const mid = casAucMailId(kind, id), out = [];
  const [y, m, d] = String(day).split("-").map(Number), exp = new Date(Date.UTC(y, m - 1, d) + (days || 30) * 86400000).toISOString().slice(0, 10);
  for (const uid of Object.keys(notes || {})) {
    const lines = notes[uid];
    if (!Array.isArray(lines) || !lines.length) continue;
    out.push({ uid, mail: { id: mid, from: CAS_AUC.mailFrom, title: auFill(title, { title: (a && a.title) || "" }), note: lines.join(" "), gift: { insp: 0, mood: 0 }, sent: day, expire: exp, claimed: false } });
  }
  return out;
}

// ---------- 畫面要的（只讀）----------
// kind "npc"：館外的收藏家拿出來拍的；done 的 back：流標太多次，捐回館裡了
// 公開喊價的場（pub）給：top 現在最高多少、topName 是誰、topNpc 是不是旅客、mineTop 是不是我、next 下壹口最少多少、full 到上限了、
//   closeAt 收標（會延）、late 已經延過、lastAt 最晚延到幾點、cries 之前誰喊過（新的在前）。舊的封閉場照舊不給別人的出價。uid 都不給。w：我的錢包（算我鎖了多少）
export function casAucView(doc, w, uid, day, nowMs) {
  const C = NUM.auction, bids = w && auBox(w.auc) && auBox(w.auc.bids) ? w.auc.bids : {};
  const tierName = t => NUM.art.tiers[Math.min(NUM.art.tiers.length - 1, auN(t))].name;
  const open = doc.open.filter(a => nowMs < a.closeAt).sort((p, q) => p.closeAt - q.closeAt || (p.id < q.id ? -1 : 1)).map(a => ({
    id: a.id, kind: a.kind, sellerName: auSeller(a), work: a.work, title: a.title, tier: a.tier, tierName: tierName(a.tier),
    reserve: a.reserve, ceil: a.ceil, closeAt: a.closeAt, bidders: Object.keys(a.bids).length,
    mine: auHas(a.bids, uid) ? a.bids[uid].amt : a.top && a.top.u === uid ? a.top.amt : null, mineSeller: a.seller === uid, canCancel: a.seller === uid && Object.keys(a.bids).length === 0 && !a.top,
    ...(a.pub ? { pub: true, top: a.top ? a.top.amt : null, topName: a.top ? auTopName(a.top) : null, topNpc: !!(a.top && a.top.npc), mineTop: !!(a.top && a.top.u === uid), next: casAucNext(a), full: a.ceil > 0 && !!a.top && a.top.amt >= a.ceil,
      late: a.closeAt > a.base, lastAt: a.base + C.snipeMaxMin * 60000, cries: (a.hist || []).slice().reverse().map(x => ({ name: auTopName(x), amt: x.amt, at: x.at, npc: !!x.npc, mine: !!x.u && x.u === uid })) } : {}),
  }));
  const done = doc.done.slice().reverse().map(x => ({ id: x.id, kind: x.kind, sellerName: auSeller(x), ...(x.back ? { back: true } : {}), work: x.work, title: x.title, tier: x.tier, tierName: tierName(x.tier), price: x.price, closedAt: x.closedAt, buyerName: x.price == null ? null : x.buyer ? auFill(CAS_AUC.npcWho, { name: x.buyer }) : x.who || CAS_AUC.player, npcBuyer: !!x.buyer })); // buyerName：成交了才有——旅客「館外的收藏家 某某」、館友寫暱稱（舊封閉場收的寫「館友」）；流標是 null
  return { notes: w && auBox(w.auc) && Array.isArray(w.auc.notes) ? w.auc.notes.filter(s => typeof s === "string").slice(-5) : [], open, done, hold: Object.values(bids).reduce((s, n) => s + auN(n), 0), listLeft: Math.max(0, C.listPerSeller - doc.open.filter(a => a.seller === uid).length), minAge: C.minAge, feePct: C.feePct, floorPct: C.floorPct, ceilPct: C.ceilPct, premiumDay: C.premiumDay, closeDays: C.closeDays, closeHour: C.closeHour, stepPct: C.stepPct, snipeMin: C.snipeMin, snipeMaxMin: C.snipeMaxMin, day };
}
