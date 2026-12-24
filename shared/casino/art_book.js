// ================================================================
//  館藏名冊：展出過的畫現在在誰手上、經過誰（決定 0229；翊文 12-24：「有沒有一個區域看所有整體畫的庫存現在哪一幅畫是屬於誰的」）
//  文件 casinoArtBook/main（只有 Functions 碰得到）：{ v, works: { 畫 id: { own: { uid: 暱稱 }, npcId: 旅客 id|null, npc: 旅客名字, h: [{ d, to, amt, how }] } } }
//  館友手上幾份以莊家的 house.art.own 和存檔為準；旅客拿走哪幾幅只記在這裡；名冊不管錢。
//  Firestore 一份最多 1 MB：一幅約幾百位元組，一年一千幅上下，兩三年要分年放（清單讀多份即可）。
//  改版以前買的沒有記名字：house.art.own 比名冊多的那幾份，清單上寫「館友」。
//  純函式：只改傳進來的 book。
// ================================================================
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
  if (!Array.isArray(w.h)) w.h = [];
  return w;
}
// 記一筆。e：{ day, how: "buy"（跟館方買）|"sell"（賣回館方）|"auction"（館友得標）|"npc"（旅客買走）, uid, name, npcId（旅客）, from（原主人 uid，館友拍賣）, amt }
export function casArtBookAdd(book, id, e) {
  if (!abkBox(book) || !abkBox(book.works) || typeof id !== "string" || !id || id === "__proto__" || !abkBox(e)) return;
  const w = abkWork(book, id);
  if (e.from) delete w.own[e.from];
  if (e.how === "buy" || e.how === "auction") { if (e.uid) w.own[e.uid] = abkName(e.name); delete w.npc; delete w.npcId; }
  else if (e.how === "sell") { if (e.uid) delete w.own[e.uid]; }
  else if (e.how === "npc") { w.npc = abkName(e.name); w.npcId = String(e.npcId || "?").slice(0, 40); }
  else return;
  w.h.push({ d: String(e.day || ""), to: e.how === "sell" ? "" : abkName(e.name), amt: abkN(e.amt), how: e.how });
  w.h = w.h.slice(-ABK_KEEP);
}
// 這幅畫現在的主人：{ names: [館友暱稱], unknown: 沒記到名字的幾份, npc: 旅客名字|null, copies: 館友手上幾份 }
export function casArtHolders(house, book, id) {
  const art = house && abkBox(house.art) ? house.art : {}, copies = abkN(art.own && art.own[id]);
  const w = book && abkBox(book.works) && abkBox(book.works[id]) ? book.works[id] : {};
  const names = abkBox(w.own) ? Object.values(w.own).slice(0, copies) : [];
  const npcId = typeof w.npcId === "string" && w.npcId ? w.npcId : null, npc = npcId ? String(w.npc || "") : null;
  return { names, unknown: Math.max(0, copies - names.length), npc, npcId, copies };
}
// 全館清單。works：**已經展出**的畫 [{ id, date, tier, title, auction }]（呼叫端要先濾掉還沒展出的）；auctionDoc：拍賣文件；shelfDays：架上放幾天
// where："auction" 拍賣中、"player" 館友、"npc" 館外的收藏家、"shelf" 架上、"vault" 館方庫房
export function casArtCatalog(works, house, book, auctionDoc, day, shelfDays) {
  const open = new Set((auctionDoc && Array.isArray(auctionDoc.open) ? auctionDoc.open : []).map(a => a.work));
  const age = d => Math.round((Date.parse(day) - Date.parse(d)) / 86400000);
  return (Array.isArray(works) ? works : []).filter(x => abkBox(x) && typeof x.date === "string" && x.date <= day).map(x => {
    const who = casArtHolders(house, book, x.id), w = book && abkBox(book.works) ? book.works[x.id] : null, h = w && Array.isArray(w.h) ? w.h : [];
    const where = open.has(x.id) ? "auction" : who.copies > 0 ? "player" : who.npc !== null ? "npc" : !x.auction && age(x.date) < shelfDays ? "shelf" : "vault";
    const last = h.slice().reverse().find(e => e.how !== "sell" && e.amt > 0);
    return { id: x.id, date: x.date, tier: x.tier, title: x.title || "", where, names: who.names, unknown: who.unknown, npc: who.npc, npcId: who.npcId, last: last ? last.amt : null, history: h.map(e => ({ d: e.d, to: e.to, amt: e.amt, how: e.how })) };
  }).sort((a, b) => (a.date === b.date ? (a.id < b.id ? -1 : 1) : a.date < b.date ? 1 : -1));
}
