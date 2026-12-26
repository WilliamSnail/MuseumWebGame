// ================================================================
//  館藏名冊：展出過的畫現在在誰手上、經過誰（決定 0229；翊文 12-24：「有沒有一個區域看所有整體畫的庫存現在哪一幅畫是屬於誰的」）
//  文件 casinoArtBook/main（只有 Functions 碰得到）：{ v, filled, works: { 畫 id: { own: { uid: 暱稱 }, at: { uid: 拿到的日子 }, npcId: 旅客 id|null, npc: 旅客名字, h: [{ d, to, u, amt, how }] } } }
//  filled＝改版前的主人補完了（tools/fb/art_backfill.cjs）。賣回、掛拍、收標會核對名冊。
//  館友手上幾份以莊家的 house.art.own 和存檔為準；旅客拿走哪幾幅只記在這裡；名冊不管錢。
//  Firestore 一份最多 1 MB：一幅約幾百位元組，一年一千幅上下，兩三年要分年放（清單讀多份即可）。
//  改版以前買的沒有記名字：house.art.own 比名冊多的那幾份，清單上寫「館友」。
//  純函式：只改傳進來的 book。
// ================================================================
import { NUM } from "../core/config.js";
import { npcNameNow } from "../npc/core.js";

const abkBox = v => !!v && typeof v === "object" && !Array.isArray(v);
const abkN = v => (Number.isFinite(+v) ? Math.max(0, Math.floor(+v)) : 0);
const abkName = s => String(s || "").slice(0, 24);
const ABK_KEEP = 12; // 每幅的經過最多留幾筆

export function casArtBookFix(doc) {
  const b = abkBox(doc) ? doc : {};
  b.v = 1;
  if (!abkBox(b.works)) b.works = {};
  return b;
}
function abkWork(book, id) {
  const w = abkBox(book.works[id]) ? book.works[id] : (book.works[id] = {});
  if (!abkBox(w.own)) w.own = {};
  if (!abkBox(w.at)) w.at = {};
  if (!Array.isArray(w.h)) w.h = [];
  return w;
}
// 記一筆。e：{ day, how: "buy"（跟館方買）|"sell"（賣回館方）|"auction"（館友得標）|"npc"（旅客買走）|"return"（旅客捐回館裡）, uid, name, npcId（旅客）, from（原主人 uid，館友拍賣）, fromNpc（賣出的那份原本是旅客的）, amt }
export function casArtBookAdd(book, id, e) {
  if (!abkBox(book) || !abkBox(book.works) || typeof id !== "string" || !id || id === "__proto__" || !abkBox(e)) return;
  const w = abkWork(book, id);
  if (e.from) { delete w.own[e.from]; delete w.at[e.from]; }
  if (e.fromNpc) { delete w.npc; delete w.npcId; delete w.paid; delete w.pw; } // 只有賣出的那份原本是旅客的才清
  if (e.how === "buy" || e.how === "auction") { if (e.uid) { w.own[e.uid] = abkName(e.name); w.at[e.uid] = String(e.day || ""); } }
  else if (e.how === "sell") { if (e.uid) { delete w.own[e.uid]; delete w.at[e.uid]; } }
  else if (e.how === "npc") { w.npc = abkName(e.name); w.npcId = String(e.npcId || "?").slice(0, 40); w.npcAt = String(e.day || ""); w.paid = abkN(e.amt); w.pw = Math.min(abkN(e.pw), w.paid); }
  else if (e.how === "return") { delete w.npc; delete w.npcId; delete w.npcAt; delete w.paid; delete w.pw; }
  else return;
  w.h.push({ d: String(e.day || ""), to: abkName(e.name), ...(e.uid ? { u: String(e.uid) } : {}), amt: abkN(e.amt), how: e.how, ...(e.how === "npc" && e.npcId ? { npc: String(e.npcId).slice(0, 40) } : {}), ...(e.at ? { at: abkN(e.at) } : {}) }); // npc：哪位旅客（改名、開旅客卡認得出）。at：幾點買的（毫秒，旅客在畫廊買的才有，決定 0269）
  w.h = w.h.slice(-ABK_KEEP);
}
// 能不能賣回、掛拍：畫要已經展出，會核對名冊
export function casArtBookMay(book, uid, work, day) {
  if (!work || typeof work.date !== "string" || work.date > day) return false;
  if (!book || !book.filled) return true;
  const w = abkBox(book.works[work.id]) ? book.works[work.id] : null;
  return !!(w && abkBox(w.own) && Object.prototype.hasOwnProperty.call(w.own, uid));
}
// 這幅賣出過沒有（館友買、得標、旅客買走都算）：館內 GDP 只算第一次賣出
export const casArtBookSold = (book, id) => !!(book && abkBox(book.works) && abkBox(book.works[id]) && Array.isArray(book.works[id].h) && book.works[id].h.length);
// 旅客手上有這幅（或正拿出來拍）
export const casArtBookNpc = (book, id) => !!(book && abkBox(book.works) && abkBox(book.works[id]) && (book.works[id].npcId || book.works[id].sale));
// 館友手上的份，照拿到的日子排：沒記到人的排最前面（改版前的）。回 { copies, unknown, uids }
export function casArtCopies(house, book, id) {
  const art = house && abkBox(house.art) ? house.art : {}, n = abkN(art.own && art.own[id]);
  const w = book && abkBox(book.works) && abkBox(book.works[id]) ? book.works[id] : {}, at = abkBox(w.at) ? w.at : {};
  const uids = abkBox(w.own) ? Object.keys(w.own).sort((a, b) => String(at[a] || "").localeCompare(String(at[b] || ""))).slice(0, n) : [];
  return { copies: n, unknown: Math.max(0, n - uids.length), uids };
}
// 這幅畫現在的主人：{ names: [館友暱稱], unknown: 沒記到名字的幾份, npc: 旅客名字|null, copies: 館友手上幾份 }
export function casArtHolders(house, book, id) {
  const art = house && abkBox(house.art) ? house.art : {}, copies = abkN(art.own && art.own[id]);
  const w = book && abkBox(book.works) && abkBox(book.works[id]) ? book.works[id] : {};
  const names = abkBox(w.own) ? Object.values(w.own).slice(0, copies).map(n => n || "館友") : [];
  const npcId = typeof w.npcId === "string" && w.npcId ? w.npcId : null, npc = npcId ? String(npcNameNow(npcId, w.npc) || "") : null;
  return { names, unknown: Math.max(0, copies - names.length), npc, npcId, copies };
}
// 收回庫房的畫哪天再拿出來拍（決定 0229 第 5 條；翊文 12-24：「可以，滿 14 天自動再開一場」）。只有兩種：
//   拍賣才買得到的（珍藏、孤品、標了 auction 的）沒人要，從收標那天算；館友賣回館方的，從賣回那天算。架上到期沒人買的尋常畫不會開。
// 不另外記，從名冊最後一筆和展出日算；還是沒賣掉就再隔 reopenDays 天。回這一場（拍到一半）或下一場的開拍日，不會再開的回 null。有沒有人拿著由呼叫端看。
export function casArtReopenDay(wk, book, day) {
  const C = NUM.auction, w = book && abkBox(book.works) && abkBox(book.works[wk.id]) ? book.works[wk.id] : null;
  const last = w && Array.isArray(w.h) && w.h.length ? w.h[w.h.length - 1] : null, rare = !!wk.auction || abkN(wk.tier) >= C.minTier;
  const plus = (d, n) => new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10);
  const from = last ? (last.how === "sell" || (last.how === "return" && rare) ? last.d : null) : rare ? plus(wk.date, C.closeDays) : null;
  if (!(C.reopenDays > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(from || "")) return null;
  const step = C.reopenDays + C.closeDays, first = plus(from, C.reopenDays), past = Math.round((Date.parse(day) - Date.parse(first)) / 86400000);
  return past <= 0 ? first : plus(first, (Math.floor(past / step) + (past % step > C.closeDays ? 1 : 0)) * step);
}
// 全館清單。works：**已經展出**的畫 [{ id, date, tier, title, auction }]（呼叫端要先濾掉還沒展出的）；auctionDoc：拍賣文件；shelfDays：架上放幾天
// where："auction" 拍賣中、"player" 館友、"npc" 館外的收藏家、"shelf" 架上、"vault" 館方庫房
// who(uid, 記下的暱稱) → { name 現在的暱稱, g 分組代號（看不出 uid）}。沒有給就用記下的。
export function casArtCatalog(works, house, book, auctionDoc, day, shelfDays, who2 = (uid, nick) => ({ name: nick, g: null })) {
  const person = (uid, nick) => { const p = who2(uid, nick) || {}; return { name: p.name || nick || "館友", g: p.g || null }; };
  const open = new Set((auctionDoc && Array.isArray(auctionDoc.open) ? auctionDoc.open : []).map(a => a.work));
  const age = d => Math.round((Date.parse(day) - Date.parse(d)) / 86400000);
  // 經過裡旅客那幾筆只存了名字：名冊裡還有那位旅客拿著的畫，就認得出是誰，換成現在的名字；認不出的照存的寫
  const renamed = new Map(Object.values(book && abkBox(book.works) ? book.works : {}).filter(w => abkBox(w) && w.npcId && w.npc).map(w => [w.npc, npcNameNow(w.npcId, w.npc)]));
  const nameThen = e => (e.how === "npc" || e.how === "return" ? renamed.get(e.to) || e.to : e.to);
  return (Array.isArray(works) ? works : []).filter(x => abkBox(x) && typeof x.date === "string" && x.date <= day).map(x => {
    const who = casArtHolders(house, book, x.id), w = book && abkBox(book.works) ? book.works[x.id] : null, h = w && Array.isArray(w.h) ? w.h : [];
    const held = h.slice().reverse().find(e => e.how === "npc"); // 現在拿著的旅客就是最後買走的那壹筆（舊紀錄沒記 id，靠這個認）
    const where = open.has(x.id) ? "auction" : who.copies > 0 ? "player" : who.npc !== null ? "npc" : !x.auction && age(x.date) < shelfDays ? "shelf" : "vault";
    const last = h.slice().reverse().find(e => e.how !== "sell" && e.amt > 0);
    const c = casArtCopies(house, book, x.id), names = c.uids.map((u, i) => ({ ...person(u, w.own[u]), no: c.unknown + i + 1 }));
    const back = where === "vault" ? casArtReopenDay(x, book, day) : null; // 庫房裡哪天再拿出來拍；今天以前的不寫（剛收標，明天起算下一場）
    return { id: x.id, date: x.date, tier: x.tier, title: x.title || "", where, ...(back && back > day ? { back } : {}), names, copies: c.copies, unknown: who.unknown, npc: who.npc, npcId: who.npcId, last: last ? last.amt : null, history: h.map(e => { const id = e.npc || (who.npcId && e === held ? who.npcId : null); return { d: e.d, ...(e.u ? (p => ({ to: p.name, g: p.g }))(person(e.u, e.to)) : { to: id ? npcNameNow(id, e.to) : nameThen(e) }), ...(id ? { npcId: id } : {}), ...(e.at ? { at: e.at } : {}), amt: e.amt, how: e.how }; }) };
  }).sort((a, b) => (a.date === b.date ? (a.id < b.id ? -1 : 1) : a.date < b.date ? 1 : -1));
}

// 旅客買走過哪些（看板和「旅客的」最上面用），新的在前：[{ x 那幅, e 那壹筆 }]。架上帶走和拍賣得標在名冊裡都記 npc，分不出來
export const casArtNpcBuys = list => (list || []).flatMap(x => x.history.filter(e => e.how === "npc" && e.d).map(e => ({ x, e }))).sort((a, b) => b.e.d.localeCompare(a.e.d) || (b.e.at || 0) - (a.e.at || 0));
// 這位旅客現在手上的畫，新買的在前（旅客卡用）。拿出去拍、還沒收標的也算他的
export function casArtNpcOwns(list, id) {
  const got = x => x.history.filter(e => e.how === "npc").pop() || {};
  return (list || []).filter(x => id && x.npcId === id).sort((a, b) => String(got(b).d || "").localeCompare(String(got(a).d || "")) || (got(b).at || 0) - (got(a).at || 0));
}
export const casArtClock = at => new Date(at + 8 * 3600000).toISOString().slice(11, 16); // 台灣時間幾點幾分

// ---------- 跟我有關的（「我的收藏」用；x 是 casArtCatalog 給的壹幅，me 是自己的分組代號） ----------
const abkMine = (x, me) => !!me && x.names.some(n => n.g === me);
// 以前是我的、現在不是
export const casArtWasMine = (x, me) => !!me && !abkMine(x, me) && x.history.some(e => e.g === me);
// 這幅有沒有我可能還不知道的事：別人買走、旅客帶走、捐回館裡，或我在拍賣得標（收標時人不壹定在）。自己按的買下、賣回不算。還在手上的只有得標算。只看最後壹筆，newsDays 天內的才算。回 { key, e } 或 null；看過沒有記在存檔的 fresh
export function casArtNews(x, me, day) {
  const e = x.history[x.history.length - 1];
  if (!e || !(abkMine(x, me) ? e.g === me && e.how === "auction" : casArtWasMine(x, me) && e.g !== me)) return null; // 還在我手上、最後壹筆卻是別人的：舊的多份的畫，是別份的事
  const age = Math.round((Date.parse(day) - Date.parse(e.d)) / 86400000);
  return age >= 0 && age <= NUM.art.newsDays ? { key: `${e.d}:${e.how}:${e.g || e.to || ""}`, e } : null;
}
// 經過誰，照順序：["館方", "小華", "你"]；賣回、捐回館裡＝回到館方
export const casArtPath = (x, me) => ["館方"].concat(x.history.map(e => (e.how === "sell" || e.how === "return" ? "館方" : e.g && e.g === me ? "你" : e.to || (e.how === "npc" ? "館外的收藏家" : "館友")))).filter((n, i, l) => n !== l[i - 1]);
