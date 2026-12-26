// ================================================================
//  藝術市場第一步：跟館方買賣每日特展的畫（11-14；翊文：「藝術市場也是一個市場機制」「畫可以當像富人買用來避險的感覺」）
//  規劃：docs/規劃/經濟/經濟體系規劃/README.md 2.10 節。這份只做「跟館方買賣」；稀有的畫之後另外開拍賣（還沒做）。
//  定位：畫是避險資產，不是賭博。價格每天只動一點點、景氣差的時候撐住（甚至微漲）、買賣有價差，所以短線進出一定虧，放著才有一點點增值。
//  價格（casArtPrice）＝ 底價 × (1 ＋ 放久了 ＋ 景氣 ＋ 搶手)：
//    底價：照稀有度四級（casArtTier）。放久了（casArtAge）：展出後前 ageFastDays 天每天 ＋ageFastPct%（為了兩個禮拜內回本），之後每天只 ＋ageUpPct%，最多 ＋ageCapPct%（到頂就停，不是穩賺）。
//    景氣：反向，景氣差（house.econ.b < 0）畫價微漲、景氣好微跌，最多 ±moodPct%（casFxMood 只讀）。
//    搶手：架上多快賣掉（當天 ＋demandCapPct%，放到最後一天幾乎沒有）；沒記到的舊畫照持有份數，每份 ＋demandPct%。
//  錢怎麼動（守恆，shared/casino/book.js）：買＝錢包 → 莊家（casHouseMove "art"）；賣回＝莊家 → 錢包，只付 sellPct%，差額留在莊家。
//    莊家現金不夠付就不收（reason），不印錢、不讓博物館資金墊。
//  存檔：P.art（這間博物館的，跟收藏一起，不是某位參觀者的；舊存檔沒有，casArtFix 補）：
//    { v, own: { 畫 id: { tier, date, d 買的那天, paid 付了多少, title } }, buys: { 日期: 買了幾幅 } }
//  莊家 house.art = { own: { 畫 id: 全館持有幾份 } }（舊的莊家沒有，用到時補）
//  一幅一主（決定 0229）：own 有這幅、或名冊記著旅客拿走了，館方就不賣；改版前賣掉的好幾份照舊留著。
//  旅客拿走的記在名冊（casinoArtBook，art_book.js）不記在莊家：一年好幾百幅，莊家那份每次下注都讀寫。
//  純函式：「今天」從參數來，不碰亂數。伺服器入口在 functions/casino/art.js。
// ================================================================
import { NUM } from "../core/config.js";
import { casCount, casHouseMove } from "./book.js";
import { casFxMood } from "./gdp.js";
import { wmE } from "../world/core.js";
import { casNum } from "./core.js";
import { galleryInsp, mulberry32, secretSeed } from "../core/logic_base.js";
import { casArtCopies, casArtHolders, casArtBookSold } from "./art_book.js";

const arBox = v => !!v && typeof v === "object" && !Array.isArray(v);
const arN = v => (Number.isFinite(+v) ? Math.max(0, Math.floor(+v)) : 0);
const arDay = s => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const arUTC = s => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d); };
const arDiff = (a, b) => Math.round((arUTC(b) - arUTC(a)) / 86400000);
const arFill = (s, o) => Object.keys(o).reduce((t, k) => t.split("{" + k + "}").join(String(o[k])), s);
const arHas = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const arTierOf = n => Math.min(NUM.art.tiers.length - 1, arN(n));

// 畫面和回覆的字。草稿，Yuga 可以改
export const CAS_ART = {
  title: "藝術市場",
  sub: "放著就放著。畫的價格壹天只動壹點點，景氣差的時候反而撐得住；買賣有價差，進進出出會虧。",
  buy: "買下", sell: "賣回", owned: "已收藏", held: "我收藏的畫",
  price: "館方價", back: "賣回拿",
  buyOk: "買下「{title}」，付了 {n}。放著就好。",
  sellOk: "「{title}」賣回館方，拿回 {n}（買的時候付了 {paid}）。",
  hoaxHint: "有人說《{title}》可能不是原作，館方明天要重新鑑定。",
  risk: "畫也有風險：價格每天會小小地漲跌；偶爾有「贗品疑雲」，壹次掉一到三成，前壹天會先有線索。",
  bad: "這幅畫沒辦法買賣。",
  nomode: "要用挑戰模式的參觀者才能收藏畫。",
  notToday: "這幅畫已經不在架上了，館方不賣了。",
  dup: "這幅你已經收藏了。",
  sold: "這幅畫已經被別人買走了，壹幅畫只賣給壹個人。沒有扣錢。",
  soldTo: "已賣給 {who}",
  copyNo: "第 {no} 份，共 {n} 份", copiesAll: "共 {n} 份", notOnBook: "館方的名冊上沒有你拿著這幅畫，不能賣回或拿去拍。覺得不對請找館長。",
  npcName: "館外的收藏家",
  member: "館友",
  poor: "籌碼不夠。",
  dayCap: "今天已經買了 {n} 幅，明天再來。",
  full: "收藏架放滿了（最多 {n} 幅），先賣回壹幅。",
  none: "你沒有收藏這幅畫。",
  rare: "這幅是稀有的畫，只在拍賣買得到。",
  locked: "這幅畫正在拍賣，不能賣回。",
  houseShort: "館方現在手頭緊，收不起這幅，過幾天再來。",
  quota: "館方今天收的畫夠多了，明天再來。",
  sellCap: "今天已經賣回 {n} 幅，明天再來。",
  heldFull: "館方的收藏架現在放不下更多畫，過幾天再來。",
  be: "再放 {n} 天，賣回才回本",
  beDone: "現在賣回已經拿得回買進價",
  empty: "還沒收藏任何畫。",
  rule: "壹天最多買 {perDay} 幅，最多收藏 {holdMax} 幅，壹幅畫只賣給壹個人，先買先得；旅客逛到畫廊也會買。賣回只拿現價的 {sellPct}%，架上 {shelfDays} 天都是同壹個價，大約放壹兩個禮拜回本；回本之後漲得很慢，不是賺錢的東西。",
};

// 稀有度 0～3。內容可以直接寫 rarity（0～3）；沒寫的話：金色畫框、有理智檢定、藏著線索，有任何壹個就是「少見」（1），都沒有是「尋常」（0）。
// 珍藏（2）、孤品（3）只能手寫 rarity（11-14 數值平衡：三個標記各加壹級的話孤品永遠不會出現，少見又太多）
export function casArtTier(w) {
  if (!arBox(w)) return 0;
  if (w.rarity != null && Number.isFinite(+w.rarity)) return arTierOf(w.rarity);
  return w.frame === "gold" || w.san || w.clue ? 1 : 0;
}
// 展出 d 天的「放久了」漲幅（%）：前 ageFastDays 天每天 ageFastPct，之後每天 ageUpPct，最多 ageCapPct
export function casArtAge(d) {
  const C = NUM.art, n = Math.max(0, Number.isFinite(+d) ? +d : 0), f = Math.min(n, C.ageFastDays);
  return Math.min(C.ageCapPct, f * C.ageFastPct + (n - f) * C.ageUpPct);
}

// 存檔：P.art 補欄位、丟掉壞的。P 不是物件就回 null
export function casArtFix(P) {
  if (!arBox(P)) return null;
  if (!arBox(P.art)) P.art = {};
  const A = P.art, own = {};
  A.v = 1;
  if (arBox(A.own)) {
    for (const id of Object.keys(A.own)) {
      const x = A.own[id];
      if (id === "__proto__" || !arBox(x) || !arDay(x.date)) continue;
      own[id] = { tier: arTierOf(x.tier), date: x.date, d: arDay(x.d) ? x.d : x.date, paid: arN(x.paid), title: typeof x.title === "string" ? x.title.slice(0, 40) : "" };
      if (typeof x.lock === "string" && x.lock) own[id].lock = x.lock.slice(0, 40); // 正在拍賣（shared/casino/auction.js）：不能賣回、不能再拍
    }
  }
  A.own = own;
  const buys = {};
  if (arBox(A.buys)) for (const d of Object.keys(A.buys)) if (arDay(d) && arN(A.buys[d]) > 0) buys[d] = arN(A.buys[d]);
  A.buys = buys;
  const sells = {};
  if (arBox(A.sells)) for (const d of Object.keys(A.sells)) if (arDay(d) && arN(A.sells[d]) > 0) sells[d] = arN(A.sells[d]);
  A.sells = sells;
  const prem = {}; // 靠拍賣收到的溢價（每天，shared/casino/auction.js）
  if (arBox(A.prem)) for (const d of Object.keys(A.prem)) if (arDay(d) && arN(A.prem[d]) > 0) prem[d] = arN(A.prem[d]);
  if (Object.keys(prem).length) A.prem = prem; else delete A.prem;
  // 再看畫的紀錄（viewed：畫 → 最後領靈感的日子；inspDay：今天收藏合計領了幾點）。viewed 只留最近的 60 幅
  const viewed = {};
  if (arBox(A.viewed)) Object.keys(A.viewed).filter(id => id !== "__proto__" && arDay(A.viewed[id])).sort((a, b) => (A.viewed[b] < A.viewed[a] ? -1 : 1)).slice(0, 60).forEach(id => { viewed[id] = A.viewed[id]; });
  if (Object.keys(viewed).length) A.viewed = viewed; else delete A.viewed;
  if (arBox(A.inspDay) && arDay(A.inspDay.day) && arN(A.inspDay.n) > 0) A.inspDay = { day: A.inspDay.day, n: Math.floor(arN(A.inspDay.n)) }; else delete A.inspDay;
  return A;
}
// 莊家：house.art 補欄位
export function casArtHouse(house) {
  if (!arBox(house.art)) house.art = {};
  if (!arBox(house.art.own)) house.art.own = {};
  for (const id of Object.keys(house.art.own)) { const n = arN(house.art.own[id]); if (n > 0) house.art.own[id] = n; else delete house.art.own[id]; }
  house.art.paid = arN(house.art.paid); // 全館持有的畫的買進價合計
  if (!arBox(house.art.out) || !arDay(house.art.out.day)) house.art.out = { day: "", n: 0 }; // 今天館方已經付出去的賣回金額
  house.art.out.n = arN(house.art.out.n);
  return house.art;
}

// 隨機的祕密：伺服器每次處理前設進來（Functions 的 stocksTwSecret/main，玩家讀不到）。沒設（網頁、測試）用壹個固定字串——網頁拿不到真的走勢，只拿伺服器算好的價
let ART_SECRET = "art-secret-unset";
export function casArtSecret(s) { if (typeof s === "string" && s) ART_SECRET = s; return ART_SECRET; }
const arGauss = rnd => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
// 那天（d）這幅畫有沒有贗品疑雲：回傳掉的比例（0 ＝ 沒有）。種子 ＝ 祕密＋畫＋日期，沒有祕密猜不到
function arHoax(id, d) {
  const C = NUM.art;
  if (!(C.hoaxPct > 0)) return 0;
  const rnd = mulberry32(secretSeed(`${ART_SECRET}|${id}|${d}|hoax`, d));
  return rnd() < C.hoaxPct / 100 ? (C.hoaxMin + rnd() * (C.hoaxMax - C.hoaxMin)) / 100 : 0;
}
const arAddDays = (s, n) => new Date(arUTC(s) + n * 86400000).toISOString().slice(0, 10);
// 隨機的部分：展出後到 day，每天 walkSd% 的隨機走（累計夾 ±walkCap%）、贗品疑雲的掉價。回傳乘在價格上的倍數
function arRandom(item, id, day) {
  const C = NUM.art, n = Math.min(400, Math.max(0, arDiff(item.date, day)));
  let w = 0, hit = 1;
  for (let i = 1; i <= n; i++) {
    const d = arAddDays(item.date, i);
    if (C.walkSd > 0) w = Math.max(-C.walkCap / 100, Math.min(C.walkCap / 100, w + C.walkSd / 100 * arGauss(mulberry32(secretSeed(`${ART_SECRET}|${id}|${d}|walk`, d)))));
    hit *= 1 - arHoax(id, d);
  }
  return (1 + w) * hit;
}
// 明天這幅有贗品疑雲嗎（前壹天的線索，畫面給收藏的畫看）：回傳 true／false
export function casArtHoaxTomorrow(item, id, day) {
  if (!arBox(item) || !arDay(item.date) || !arDay(day)) return false;
  const d = arAddDays(day, NUM.art.hoaxHintDays);
  return arDiff(item.date, d) >= 1 && arHoax(id, d) > 0;
}
// 現價。item：{ tier, date }（畫出現的那天）；id：算「搶手」和隨機用的；det：true ＝ 不算隨機的部分（算回本天數的預測用，不洩漏未來）
export function casArtPrice(item, id, day, house, det) {
  // 借展期間畫價凍結（劇情經濟事件 artFreeze，shared/world/econ_events.js）：窗口內第壹次報的價記下來，窗口內都用它（不漲不跌）
  const fz = house && arBox(house.art) && arBox(house.art.freeze) ? house.art.freeze : null;
  if (fz && !det && typeof id === "string" && arDay(day) && day >= fz.from && day <= fz.until && arBox(fz.cache) && fz.cache[id] > 0) return fz.cache[id];
  const p = casArtPriceRaw(item, id, day, house, det);
  if (fz && !det && typeof id === "string" && arDay(day) && day >= fz.from && day <= fz.until && arBox(fz.cache)) fz.cache[id] = p;
  return p;
}
// 賣給館方的價用的畫價：凍結期間取「凍結價」和「當下真的價」比較低的（決定 0097）。凍結只是不漲不跌，不能拿來躲贗品疑雲或景氣掉價
export function casArtSellBase(item, id, day, house) {
  const p = casArtPrice(item, id, day, house), fz = house && arBox(house.art) && arBox(house.art.freeze) ? house.art.freeze : null;
  if (fz && typeof id === "string" && arDay(day) && day >= fz.from && day <= fz.until) return Math.min(p, casArtPriceRaw(item, id, day, house, false));
  return p;
}
function casArtPriceRaw(item, id, day, house, det) {
  const C = NUM.art, base = C.tiers[arTierOf(item && item.tier)].base;
  const age = arDay(item && item.date) && arDay(day) ? casArtAge(Math.max(0, arDiff(item.date, day))) : 0;
  const b = casFxMood(house), mood = Number.isFinite(b) ? -b * C.moodPct : 0;
  const own = house && arBox(house.art) && arBox(house.art.own) ? arN(house.art.own[id]) : 0;
  // 搶手看當初多快賣掉（art.fast，買的時候記的）；以前賣的沒有記，照舊看持有份數
  const fast = house && arBox(house.art) && arBox(house.art.fast) ? house.art.fast[id] : undefined;
  const demand = Number.isFinite(fast) ? Math.max(0, Math.min(C.demandCapPct, fast)) : Math.min(C.demandCapPct, own * C.demandPct);
  const K = NUM.casino.worldDoc.market.econ, arts = K ? K.artPct * wmE(house, "arts") : 0; // 拚經濟推文化藝術市場：畫價 ±artPct%（12-18；賣回只拿 sellPct%，短線吃不到）
  const rnd = !det && arDay(item && item.date) && arDay(day) && typeof id === "string" ? arRandom(item, id, day) : 1;
  return Math.max(C.unit, Math.round(base * (1 + (age + mood + demand + arts) / 100) * rnd / C.unit) * C.unit);
}
// 架上價：七天都是同一個固定的價＝展出那天的價（不含景氣、藝術市場、搶手），看到多少付多少（決定 0229 第 3 點，翊文 12-24）。
// 藝術市場被拚經濟推很高時，買了馬上賣回會賺一點：翊文接受（一人一天最多兩幅）
export function casArtShelfPrice(item, id, day, house) {
  return item && arDay(item.date) && item.date <= day ? casArtPriceRaw(item, id, item.date, null, false) : casArtPrice(item, id, day, house);
}
// 館方手上還有沒有這幅：有人收藏（house.art.own）或旅客買走（名冊的 npcId）就沒有
export function casArtTaken(house, book, id) {
  const art = house && arBox(house.art) ? house.art : {};
  return arN(art.own && arHas(art.own, id) ? art.own[id] : 0) > 0 || casArtHolders(house, book, id).npc !== null;
}
// 賣回館方拿多少
export const casArtSellPrice = price => Math.floor(arN(price) * NUM.art.sellPct / 100);
// 再放幾天，賣回才拿得回買進價（paid）。照「現在的景氣和搶手」往後算；已經拿得回就是 0；四百天內都不行就是 null
export function casArtBreakEven(item, id, day, house, paid) {
  if (!arDay(day) || !(arN(paid) > 0)) return null;
  const cur = arN(paid), now = casArtPrice(item, id, day, house), nowDet = casArtPrice(item, id, day, house, true), k = nowDet > 0 ? now / nowDet : 1; // k：現在已經發生的隨機偏離（未來的隨機不能預測，不算）
  for (let n = 0; n <= 400; n++) {
    const d = arAddDays(day, n), p = n === 0 ? now : Math.round(casArtPrice(item, id, d, house, true) * k);
    if (casArtSellPrice(p) >= cur) return n;
  }
  return null;
}
// 賣回壹天全館最多付多少：莊家的錢 × sellQuotaPct% ＋ sellQuotaBase（當天第壹筆不受限，不然比額度貴的畫永遠賣不掉）
const arQuota = house => Math.floor(Math.max(0, Number.isFinite(+house.bankroll) ? +house.bankroll : 0) * NUM.art.sellQuotaPct / 100) + NUM.art.sellQuotaBase;

const buysToday = (A, day) => arN(A.buys[day]);
// 「已賣給誰」：名冊有名字用名字，沒有（改版以前買的）寫「館友」
function arSoldTo(house, book, id) {
  const h = casArtHolders(house, book, id), names = h.names.concat(h.unknown ? [CAS_ART.member] : []);
  return arFill(CAS_ART.soldTo, { who: names.length ? names.join("、") : h.npc || CAS_ART.npcName });
}
// 旅客拿著的：另外給是哪壹位（網頁要能按名字開旅客卡），今天買的帶時間。句子還是照舊給，舊網頁看得懂
function arSoldNpc(house, book, id, day) {
  const h = casArtHolders(house, book, id);
  if (h.names.length || h.unknown || !h.npcId) return null;
  const e = ((book.works[id] || {}).h || []).filter(x => x.how === "npc").pop();
  return { id: h.npcId, name: h.npc || CAS_ART.npcName, ...(e && e.d === day && e.at ? { at: e.at } : {}) };
}
// 買。work：{ id, date, tier, title }（伺服器從登記的畫裡查，不信瀏覽器）
export function casArtBuy(w, house, P, work, day, book = null) {
  const C = NUM.art, A = casArtFix(P);
  if (!A) return { ok: false, reason: CAS_ART.nomode };
  if (!arDay(day) || !arBox(work) || typeof work.id !== "string" || !work.id || !arDay(work.date)) return { ok: false, reason: CAS_ART.bad };
  if (arDiff(work.date, day) < 0 || arDiff(work.date, day) >= C.shelfDays) return { ok: false, reason: CAS_ART.notToday };
  if (work.id === "__proto__") return { ok: false, reason: CAS_ART.bad };
  if (work.auction) return { ok: false, reason: CAS_ART.rare }; // 稀有的畫（伺服器查登記時標 auction：珍藏孤品或內容標了）只在拍賣買
  if (arHas(A.own, work.id)) return { ok: false, reason: CAS_ART.dup };
  if (buysToday(A, day) >= C.perDay) return { ok: false, reason: arFill(CAS_ART.dayCap, { n: C.perDay }) };
  if (Object.keys(A.own).length >= C.holdMax) return { ok: false, reason: arFill(CAS_ART.full, { n: C.holdMax }) };
  casArtHouse(house);
  if (casArtTaken(house, book, work.id)) return { ok: false, reason: CAS_ART.sold };
  const tier = arTierOf(work.tier), title = String(work.title || "").slice(0, 40);
  const price = casArtShelfPrice({ tier, date: work.date }, work.id, day, house);
  if (!Number.isFinite(+w.chips) || w.chips < price) return { ok: false, reason: CAS_ART.poor };
  if (house.art.paid + price > Math.max(0, Number.isFinite(+house.bankroll) ? +house.bankroll : 0) * C.heldPct / 100) return { ok: false, reason: CAS_ART.heldFull };
  w.chips -= price; casHouseMove(house, "art", price); house.art.paid += price;
  if (!casArtBookSold(book, work.id)) casCount(house, "artFirst", price); // 館內 GDP 只算第一次賣出
  if (!arBox(house.art.fast)) house.art.fast = {};
  house.art.fast[work.id] = Math.round(C.demandCapPct * Math.max(0, C.shelfDays - arDiff(work.date, day)) / C.shelfDays * 100) / 100; // 上架當天就賣掉＝滿，放越久越少
  house.art.own[work.id] = arN(house.art.own[work.id]) + 1;
  A.own[work.id] = { tier, date: work.date, d: day, paid: price, title };
  A.buys[day] = buysToday(A, day) + 1;
  for (const d of Object.keys(A.buys)) if (arDiff(d, day) > 14) delete A.buys[d]; // 舊的日期不留
  return { ok: true, price, id: work.id, lines: [arFill(CAS_ART.buyOk, { title, n: casNum(price) })] };
}
// 賣回
export function casArtSell(w, house, P, id, day) {
  const A = casArtFix(P);
  if (!A) return { ok: false, reason: CAS_ART.nomode };
  if (!arDay(day)) return { ok: false, reason: CAS_ART.bad };
  const x = typeof id === "string" && arHas(A.own, id) ? A.own[id] : null;
  if (!x) return { ok: false, reason: CAS_ART.none };
  if (x.lock) return { ok: false, reason: CAS_ART.locked };
  casArtHouse(house);
  const pay = casArtSellPrice(casArtSellBase(x, id, day, house));
  if (arN(A.sells[day]) >= NUM.art.sellPerDay) return { ok: false, reason: arFill(CAS_ART.sellCap, { n: NUM.art.sellPerDay }) };
  if (!Number.isFinite(+house.bankroll) || house.bankroll < pay) return { ok: false, reason: CAS_ART.houseShort };
  if (house.art.out.day !== day) house.art.out = { day, n: 0 };
  if (house.art.out.n > 0 && house.art.out.n + pay > arQuota(house)) return { ok: false, reason: CAS_ART.quota };
  casHouseMove(house, "art", -pay); w.chips += pay;
  house.art.out.n += pay; house.art.paid = Math.max(0, house.art.paid - arN(x.paid)); A.sells[day] = arN(A.sells[day]) + 1;
  for (const d of Object.keys(A.sells)) if (arDiff(d, day) > 14) delete A.sells[d];
  delete A.own[id];
  const left = arN(house.art.own[id]) - 1;
  if (left > 0) house.art.own[id] = left; else { delete house.art.own[id]; if (house.art.fast) delete house.art.fast[id]; } // 沒人持有就不留搶手，文件才不會一直長
  return { ok: true, pay, paid: x.paid, id, lines: [arFill(CAS_ART.sellOk, { title: x.title, n: casNum(pay), paid: casNum(x.paid) })] };
}

// 畫面要的。works：今天特展上、館方有登記的畫 [{ id, date, tier, title }]。只讀，不改任何東西（P、house 也不補欄位）
export function casArtView(w, house, P, works, day, book = null, uid = "") {
  const C = NUM.art, A = arBox(P) && arBox(P.art) ? P.art : {}, own = arBox(A.own) ? A.own : {};
  const bought = arBox(A.buys) ? arN(A.buys[day]) : 0, chips = w && Number.isFinite(+w.chips) ? Math.floor(+w.chips) : 0;
  const tierName = t => C.tiers[arTierOf(t)].name;
  const items = (Array.isArray(works) ? works : []).filter(x => arBox(x) && typeof x.id === "string" && arDay(x.date)).map(x => {
    const price = casArtShelfPrice(x, x.id, day, house), mine = arBox(own[x.id]), taken = !mine && casArtTaken(house, book, x.id);
    return { id: x.id, tier: arTierOf(x.tier), tierName: tierName(x.tier), price, owned: mine, sellPrice: mine ? casArtSellPrice(casArtSellBase(own[x.id], x.id, day, house)) : 0, canBuy: !mine && !taken && !x.auction && bought < C.perDay && chips >= price, auction: !!x.auction, sold: taken ? arSoldTo(house, book, x.id) : null, ...(taken && arSoldNpc(house, book, x.id, day) ? { soldNpc: arSoldNpc(house, book, x.id, day) } : {}) };
  });
  const mine = Object.keys(own).filter(id => arBox(own[id]) && arDay(own[id].date)).map(id => {
    const x = own[id], price = casArtPrice(x, id, day, house);
    const c = casArtCopies(house, book, id), i = c.uids.indexOf(uid), copyText = c.copies < 2 ? null : i < 0 ? arFill(CAS_ART.copiesAll, { n: c.copies }) : arFill(CAS_ART.copyNo, { no: c.unknown + i + 1, n: c.copies });
    return { id, copyText, title: String(x.title || ""), tier: arTierOf(x.tier), tierName: tierName(x.tier), paid: arN(x.paid), price, base: casArtSellBase(x, id, day, house), sellPrice: casArtSellPrice(casArtSellBase(x, id, day, house)), lock: typeof x.lock === "string" && x.lock ? x.lock : null, breakEven: casArtBreakEven(x, id, day, house, arN(x.paid)), hint: casArtHoaxTomorrow(x, id, day) ? arFill(CAS_ART.hoaxHint, { title: String(x.title || id) }) : null };
  });
  return { items, mine, left: Math.max(0, C.perDay - bought), perDay: C.perDay, holdMax: C.holdMax, sellPct: C.sellPct, chips, risk: CAS_ART.risk };
}

// ---------- 再看收藏的畫（規劃 2.10b；翊文 11-14：「我收藏的畫也可以看，而且也可以扣理智或加靈感」）----------
// 壹幅畫壹天最多領壹次靈感（今日特展看同壹幅也算，共用 P.art.viewed）；全部收藏壹天合計 NUM.art.viewInspDay；
// 靈感 ＝ 這個人沒看過這幅用 .first、看過用 .review（危險度照 galleryInsp），再加稀有度（viewRarityBonus）；
// 可怕的畫每次看都擲理智；上限滿了之後只剩文字：沒有靈感也不擲理智。
// 回傳 { insp, again（今天這幅領過了）, capped（今天收藏的靈感滿了）, roll（要不要擲理智） }
export function casArtViewCredit(P, id, tier, first, ex, today) {
  const A = casArtFix(P), out = { insp: 0, again: false, capped: false, roll: true };
  if (!A || !today) return out;
  const used = A.inspDay && A.inspDay.day === today ? A.inspDay.n : 0, room = Math.max(0, NUM.art.viewInspDay - used);
  if (A.viewed && A.viewed[id] === today) { out.again = true; return out; }
  if (room <= 0) { out.capped = true; out.roll = false; return out; }
  const gi = galleryInsp(ex), want = (first ? gi.first : gi.review) + (NUM.art.viewRarityBonus[Math.min(NUM.art.viewRarityBonus.length - 1, arTierOf(tier))] || 0);
  out.insp = Math.min(want, room);
  P.insp += out.insp;
  if (!A.viewed) A.viewed = {};
  A.viewed[id] = today; A.inspDay = { day: today, n: used + out.insp };
  return out;
}
// 今日特展那邊領了靈感：同壹天收藏的再看不再給（沒有存檔的 P.art 就先補好）
export function casArtMarkViewed(P, id, today) { const A = casArtFix(P); if (A) { if (!A.viewed) A.viewed = {}; A.viewed[id] = today; } }
