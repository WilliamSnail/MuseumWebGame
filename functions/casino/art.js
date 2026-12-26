import "../options.js"; // 地區、initializeApp：一定要最先（見 options.js）
// ================================================================
//  藝術市場第一步（11-14，shared/casino/art.js；規劃 docs/規劃/經濟/經濟體系規劃/README.md 2.10 節）：跟館方買賣每日特展的畫。
//  art  act "quote"（只讀：今天特展上能買的畫、現價、我收藏的畫）、"buy"（d.id）、"sell"（d.id）
//  買賣在 casino.js 的 playCore 裡做：錢包、莊家、存檔（P.art）在同一個 Firestore 交易，錢只搬不生（casHouseMove "art"）。
//  畫的登記（id、日期、畫框…）是 tools/release/copy_shared.cjs 打包進來的 shared/art_data.js，價格和稀有度都在伺服器算，不信瀏覽器。
// ================================================================
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { CAS_ART, casArtBuy, casArtSecret, casArtSell, casArtShelfPrice, casArtTier, casArtView } from "../shared/casino/art.js";
import { casArtNpcBuy, casArtNpcTrips } from "../shared/casino/art_npc.js";
import { casArtBookAdd, casArtBookFix, casArtBookMay, casArtCatalog } from "../shared/casino/art_book.js";
import { hashStr } from "../shared/core/logic_base.js";
import { npcCounters } from "../shared/npc/core.js";
import { twSecret } from "../stock/tw.js";
import { NPC_LIST } from "../shared/npc_list_data.js";
import { ECON_EVENTS } from "../shared/npc_data.js";
import { casEconActive } from "../shared/world/econ_events.js";
import { casHouseFix, casWalletFix } from "../shared/casino/wallet.js";
import { ART_WORKS } from "../shared/art_data.js";
import { NUM } from "../shared/core/config.js";
import { taipeiDay } from "../shared/core/logic.js";
import { needMember, now } from "../coop/party.js";
import { no, playCore, shape } from "./core.js";

const db = () => getFirestore();
const parse = s => (s.exists ? JSON.parse(s.data().data) : null);
const DAY_MS = 86400000;
const dayNum = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / DAY_MS;

// 館方現在賣的畫：登記裡「日期在 shelfDays 天內」的
export function shelfWorks(day, lib = ART_WORKS) {
  const out = [];
  for (const id of Object.keys(lib)) {
    const x = lib[id];
    if (!x || typeof x.date !== "string") continue;
    const age = dayNum(day) - dayNum(x.date);
    if (age >= 0 && age < NUM.art.shelfDays) out.push({ id, date: x.date, tier: casArtTier(x), title: x.title || "", auction: !!x.auction || casArtTier(x) >= NUM.auction.minTier });
  }
  return out;
}
export const workOf = (id, lib = ART_WORKS) => {
  const x = typeof id === "string" && Object.prototype.hasOwnProperty.call(lib, id) ? lib[id] : null;
  return x && typeof x.date === "string" ? { id, date: x.date, tier: casArtTier(x), title: x.title || "", auction: !!x.auction || casArtTier(x) >= NUM.auction.minTier } : null;
};

export const BOOK_PATH = "casinoArtBook/main"; // 館藏名冊（誰手上、經過誰）
const AUC_PATH = "casinoAuction/main";
// 買賣在交易裡做的事
export const actArt = (ctx, d, lib = ART_WORKS) => {
  const op = String((d && d.op) || "");
  let r;
  const book = casArtBookFix(ctx.docs && ctx.docs[BOOK_PATH]);
  if (op === "buy") { const wk = workOf(d.id, lib); r = wk ? casArtBuy(ctx.w, ctx.house, ctx.P, wk, ctx.day, book) : { ok: false, reason: "館方沒有登記這幅畫" }; }
  else if (op === "sell" && casAucSelling(casAucDocFix(ctx.docs && ctx.docs[AUC_PATH]), ctx.uid, String(d.id || ""))) r = { ok: false, reason: CAS_ART.locked }; // 正在拍的不能賣回：以拍賣文件為準
  else if (op === "sell") r = casArtBookMay(book, ctx.uid, workOf(d.id, lib), ctx.day) ? casArtSell(ctx.w, ctx.house, ctx.P, String(d.id || ""), ctx.day) : { ok: false, reason: CAS_ART.notOnBook };
  else r = { ok: false, reason: "沒有這個動作" };
  if (!r.ok) return no(r);
  ctx.saveDirty = true; // P.art 在存檔裡，同一個交易寫
  casArtBookAdd(book, String(d.id), { day: ctx.day, how: op, uid: ctx.uid, name: ctx.nick, amt: op === "buy" ? r.price : r.pay });
  (ctx.extraDocs || (ctx.extraDocs = [])).push([BOOK_PATH, { data: JSON.stringify(book) }]);
  return shape(ctx, { lines: r.lines, art: casArtView(ctx.w, ctx.house, ctx.P, shelfWorks(ctx.day, lib), ctx.day, book, ctx.uid) });
};

// 旅客逛到畫廊買畫（決定 0269）：有新的一趟到了才補算（莊家和名冊同一個交易）。每小時的排程和有人開畫廊時叫
export async function artNpcShelf() {
  const t = now(), day = taipeiDay(t);
  const seen = await db().doc("casinoHouse/main").get();
  if (!seen.exists) return;
  const h0 = casHouseFix(parse(seen), day).house, a = h0.artNpc, secret = await twSecret();
  const done = a && a.day === day ? a.done : [];
  if (a && a.day === day && !Array.isArray(done)) return; // 改版那一天舊做法已經買過
  if (!casArtNpcTrips(day, NPC_LIST, secret, npcCounters(h0.npcc)).some(v => v.at <= t && !(done || []).includes(v.key))) return;
  casArtSecret(secret);
  await db().runTransaction(async tx => {
    const [hs, bs, as] = await Promise.all([tx.get(db().doc("casinoHouse/main")), tx.get(db().doc(BOOK_PATH)), tx.get(db().doc(AUC_PATH))]);
    if (!hs.exists) return;
    const house = casHouseFix(parse(hs), day).house, book = casArtBookFix(parse(bs));
    const bought = casArtNpcBuy(house, book, shelfWorksAll(day), day, NPC_LIST, secret, casAucNpcLead(casAucDocFix(parse(as)), day), { now: t, counters: npcCounters(house.npcc) });
    const put2 = (ref, obj) => tx.set(ref, { data: JSON.stringify(obj), updatedAt: FieldValue.serverTimestamp() });
    put2(db().doc("casinoHouse/main"), house);
    if (bought.length) put2(db().doc(BOOK_PATH), book);
  });
}
const npcShelfSafe = async () => { try { await artNpcShelf(); } catch (e) { console.error("旅客帶走架上的畫失敗", e && e.message); } };

export const art = onCall(async req => {
  const me = await needMember(req);
  const d = req.data || {}, act = String(d.act || "");
  if (act === "quote") { // 只讀：不建錢包、不寫東西
    await npcShelfSafe();
    const day = taipeiDay(now());
    const [ws, hs, ss, bs] = await Promise.all([db().doc(`casinoWallets/${me.uid}`).get(), db().doc("casinoHouse/main").get(), db().doc(`saves/${me.uid}`).get(), db().doc(BOOK_PATH).get()]);
    const S = parse(ss), P = S && S.profiles && S.profiles.challenge ? S.profiles.challenge : null;
    const w = casWalletFix(parse(ws), day), house = casHouseFix(parse(hs), day).house;
    casArtSecret(await twSecret()); // 價格含隨機走勢，要用跟交易同一個祕密
    return { ok: true, chips: w.chips, art: P ? casArtView(w, house, P, shelfWorks(day), day, casArtBookFix(parse(bs)), me.uid) : null };
  }
  if (act === "catalog") { // 館藏名冊（只讀）：展出過的畫、現在在誰手上。還沒展出的不送出去（shelfWorksAll 只給日期到了的）
    await npcShelfSafe();
    const day = taipeiDay(now());
    const [hs, bs, as] = await Promise.all([db().doc("casinoHouse/main").get(), db().doc(BOOK_PATH).get(), db().doc("casinoAuction/main").get()]);
    const house = casHouseFix(parse(hs), day).house;
    casArtSecret(await twSecret()); // 架上價要跟買的時候同一個
    // 分類（現在買得到、館友、旅客、庫房照哪一週）由畫面做；這裡多給架上價、旅客屬於哪個集團
    const book = casArtBookFix(parse(bs)), uids = new Set();
    for (const w of Object.values(book.works)) { for (const u of Object.keys((w && w.own) || {})) uids.add(u); for (const h of (w && w.h) || []) if (h.u) uids.add(h.u); }
    const nicks = {}; // 名字用現在的暱稱（改名、同名不會分錯人）；分組代號看不出 uid
    for (const m of uids.size ? await db().getAll(...[...uids].map(u => db().doc(`members/${u}`))) : []) if (m.exists) nicks[m.id] = m.data().nick;
    const salt = await twSecret(), code = u => "g" + hashStr(`${salt}|art|${u}`).toString(36);
    const works = casArtCatalog(shelfWorksAll(day), house, book, casAucDocFix(parse(as)), day, NUM.art.shelfDays, (u, old) => ({ name: nicks[u] === undefined ? old : nicks[u], g: code(u) }));
    for (const x of works) {
      if (x.where === "shelf") x.price = casArtShelfPrice(x, x.id, day, house);
      if (x.npcId) { const n = NPC_LIST.find(p => p.id === x.npcId); x.npcUnit = (n && n.job && n.job.unit) || null; }
    }
    return { ok: true, works, me: code(me.uid) }; // me：自己的分組代號，畫面才知道哪幾幅經過自己
  }
  if (act === "auctions") return auctionView(me);
  if (act === "bid" || act === "list" || act === "cancel") { const r = await auctionOp(me, d); return r; }
  if (act === "trade") return playCore(me, "", { save: true, read: String(d.op || "") === "sell" ? [BOOK_PATH, AUC_PATH] : [BOOK_PATH] }, ctx => actArt(ctx, d));
  throw new HttpsError("invalid-argument", "不認得的動作");
});

// ================================================================
//  藝術市場第二步：畫的拍賣（11-14，shared/casino/auction.js；規劃 docs/規劃/經濟/經濟體系規劃/README.md 2.10b 節）
//  casinoAuction/main（data：JSON 字串，只有 Functions 碰得到；舊封閉場的出價瀏覽器永遠讀不到）
//  art  act "auctions"（看：開放中的拍賣、最近收標的得標價、我的出價）、"bid"（d.id、d.amt、d.pub：公開喊價喊壹口，新網頁才會帶 pub；舊場是出價或加價）、
//       "list"（d.id 畫的 id、d.reserve 底價：把自己的畫拿去拍）、"cancel"（d.id 拍賣 id：沒人出價才能取消）
//  每個動作都先「摸壹下」拍賣（auctionTouch）：補開館方的拍賣、旅客拿畫出來拍（壹天壹次）、收掉時間到了的。沒有人在線的時候不會收，下次有人摸到才收（lazy），另外每小時有排程摸壹次。
//  收標壹場壹個交易：拍賣文件、所有出價人的錢包、得標人和賣家的存檔、莊家一起寫，所以重跑不會付兩次。
// ================================================================
import { onSchedule } from "firebase-functions/v2/scheduler";
import { FieldValue } from "firebase-admin/firestore";
import { casAucMails, casAucBid, casAucCancel, casAucDocFix, casAucDue, casAucList, casAucNpcCry, casAucNpcLead, casAucNpcMay, casAucOpenHouse, casAucOpenNpc, casAucOutLine, casAucPeople, casAucReopen, casAucSelling, casAucSellNews, casAucSettle, casAucSoon, casAucSoonMay, casAucView, casAucWallet, CAS_AUC } from "../shared/casino/auction.js";
import { inbox, rtdb } from "../coop/party.js";
import { MAIL_DAYS } from "../shared/social/mailbox.js";
import { worldTick } from "../world/core.js";

const aucRef = () => db().doc(AUC_PATH);
const walletRef = uid => db().doc(`casinoWallets/${uid}`);
const houseRef = () => db().doc("casinoHouse/main");
const saveRef = uid => db().doc(`saves/${uid}`);
const put = (tx, ref, obj) => tx.set(ref, { data: JSON.stringify(obj), updatedAt: FieldValue.serverTimestamp() });
const profileOf = S => (S && S.profiles && S.profiles.challenge ? S.profiles.challenge : null);
const saveWrite = (tx, uid, snap, S) => { const rev = snap.data().rev + 1; tx.set(saveRef(uid), { data: JSON.stringify(S), rev, updatedAt: FieldValue.serverTimestamp() }); return rev; };
const bad = reason => ({ ok: false, reason });

// 館方還有哪些稀有的畫沒開拍（只算要不要開，開的時候在交易裡）
const needOpen = (doc, t, day) => {
  const probe = { open: doc.open.slice() };
  return casAucOpenHouse(probe, shelfWorksAll(day), day, t, null) > 0;
};
// 已經展出（日期 ≤ 今天）、要拍的畫（不論展出幾天）：從登記裡找
export function shelfWorksAll(day, lib = ART_WORKS) {
  const out = [];
  for (const id of Object.keys(lib)) { const x = lib[id]; if (x && typeof x.date === "string" && x.date <= day) out.push({ id, date: x.date, tier: casArtTier(x), title: x.title || "", auction: !!x.auction || casArtTier(x) >= NUM.auction.minTier }); }
  return out;
}

// 收壹場（時間到了的）。交易失敗（被別人先收了、衝突）就當作沒事，下次再收
async function settleOne(id, t, day) {
  const done = await db().runTransaction(async tx => {
    const as = await tx.get(aucRef());
    const doc = casAucDocFix(parse(as));
    const a = doc.open.find(x => x.id === id);
    if (!a || t < a.closeAt) return null; // 已經被收了（別的請求先到）
    const people = casAucPeople(a);
    const bs = await tx.get(db().doc(BOOK_PATH));
    const [hs, ...rest] = await Promise.all([tx.get(houseRef()), ...people.map(u => tx.get(walletRef(u))), ...people.map(u => tx.get(saveRef(u)))]);
    const house = casHouseFix(parse(hs), day).house, wallets = {}, saves = {}, saveSnaps = {}, S = {};
    people.forEach((u, i) => {
      if (rest[i].exists) wallets[u] = casWalletFix(parse(rest[i]), day);
      const ss = rest[people.length + i];
      if (ss.exists) { saveSnaps[u] = ss; S[u] = parse(ss); const P = profileOf(S[u]); if (P) saves[u] = P; }
    });
    const book = casArtBookFix(parse(bs)), npcLot = a.kind === "npc";
    const r = casAucSettle(doc, id, { house, wallets, saves, day, nowMs: t, npcList: NPC_LIST, secret: await twSecret(), econ: casEconActive(ECON_EVENTS, day), book });
    if (!r.ok) return null;
    if (npcLot) put(tx, db().doc(BOOK_PATH), book); // 旅客的畫：賣掉、流標都在 casAucSettle 裡記好了
    else if (r.sold) { // 名冊：誰拿到、多少錢。館友的暱稱從 members 拿（讀要在寫之前）
      const ms = r.winner ? await tx.get(db().doc(`members/${r.winner}`)) : null;
      casArtBookAdd(book, a.work, r.npc ? { day, how: "npc", name: r.npc, npcId: r.npcId, from: a.seller, amt: r.price, pw: r.pw } : { day, how: "auction", uid: r.winner, name: ms && ms.exists ? ms.data().nick : "", from: a.seller, amt: r.price });
      put(tx, db().doc(BOOK_PATH), book);
    }
    for (const u of r.touched) if (wallets[u]) put(tx, walletRef(u), wallets[u]);
    const revs = {}; // 存檔有動的：得標的人（拿到畫）、賣家（畫賣出或解鎖）
    for (const u of [r.winner, a.seller]) if (u && !revs[u] && saveSnaps[u] && saves[u]) revs[u] = saveWrite(tx, u, saveSnaps[u], S[u]);
    put(tx, houseRef(), house); put(tx, aucRef(), doc);
    // 收標通知信（得標、賣家、沒拍到的各壹封；編號用拍賣編號，同壹場不會寄兩次）。只寄信，不發 Discord
    const mails = casAucMails(id, a, r.notes, day, MAIL_DAYS);
    for (const x of mails) tx.set(db().doc(`mail/${x.uid}/items/${x.mail.id}`), Object.assign(JSON.parse(JSON.stringify(x.mail)), { fromId: null, createdAt: FieldValue.serverTimestamp() }));
    return { revs, mails };
  });
  if (done) for (const u of Object.keys(done.revs)) { try { await inbox(u, { t: "save_changed", rev: done.revs[u], why: "auction" }); } catch (e) { console.warn("拍賣：通知不到", u, e && e.message); } }
  if (done) for (const x of done.mails) { try { await inbox(x.uid, { t: "mail_new", kind: "auction", from: x.mail.from, text: x.mail.note }); } catch (e) { /* 信已經寫了，通知晚點看信箱也看得到 */ } }
  return !!done;
}
// 拍賣有變（有人喊、上架、取消、收標）：在 Realtime Database 的 auctionLive 寫壹個時間，開著拍賣頁的人聽到才重讀，不用壹直問伺服器。只有時間，沒有內容
const live = async () => { const at = now(); try { await rtdb().ref("auctionLive").set({ at }); } catch (e) { console.error("auctionLive：寫不進去", e && e.message); } return at; };
// 被超過的那位：錢在 casAucBid／casAucNpcCry 裡退好了，這裡把壹句話留在錢包、寄壹封信（壹場只留壹封，再被超過就換成最新的價，不會塞滿信箱），要在交易裡叫
function outbidMail(tx, uid, w, a, day) {
  const text = casAucOutLine(a), L = casAucWallet(w);
  L.notes = L.notes.concat(text).slice(-5);
  noteMail(tx, "out", uid, text, a, day, CAS_AUC.outTitle);
  return { uid, text };
}
// 寄信：被超過（out）、賣家的「有人喊價」（sell）、快收標的提醒（soon），kind 看 CAS_AUC_MAIL。同壹種壹場壹封，再寄就換成最新的句子。要在交易裡叫
function noteMail(tx, kind, uid, text, a, day, title) {
  for (const x of casAucMails(a.id, a, { [uid]: [text] }, day, MAIL_DAYS, title, kind)) tx.set(db().doc(`mail/${uid}/items/${x.mail.id}`), Object.assign(JSON.parse(JSON.stringify(x.mail)), { fromId: null, createdAt: FieldValue.serverTimestamp() }));
}
// 賣家：自己的畫有人喊價。信每壹口都換成最新的價，第壹口才跳通知。回傳要跳的（沒有就 null）
function sellMail(tx, a, day) {
  const x = casAucSellNews(a); if (!x) return null;
  noteMail(tx, "sell", x.uid, x.text, a, day, CAS_AUC.sellTitle);
  return x.first ? { uid: x.uid, text: x.text } : null;
}
// kind：out 被超過、sell 自己的畫有人喊、soon 快收標（畫面照這個決定怎麼跳，web/src/rooms/visit_news.js）
const tell = async (x, kind) => { try { await inbox(x.uid, { t: "mail_new", kind: "auction", [kind]: true, from: CAS_AUC.mailFrom, text: x.text }); } catch (e) { /* 信已經寫了 */ } };
// 旅客到了、要喊的場（公開喊價）：最高是館友的話，他的鎖要退、要通知他。先看拍賣文件有沒有可能，有才讀莊家、開交易。回傳有沒有人喊
async function npcCryTouch(seen, t, day) {
  const secret = await twSecret(), ctx = { npcList: NPC_LIST, secret, econ: casEconActive(ECON_EVENTS, day), day, nowMs: t };
  if (!seen.open.some(a => casAucNpcMay(a, ctx))) return false;
  const blank = () => ({ chips: 0, auc: { bids: {}, notes: [] } });
  const [h0, b0] = await Promise.all([houseRef().get(), db().doc(BOOK_PATH).get()]);
  const probe = casAucDocFix(JSON.parse(JSON.stringify(seen))), ph = casHouseFix(parse(h0), day).house;
  ctx.book = casArtBookFix(parse(b0)); // 看他手上有幾幅（只讀）
  const ids = probe.open.filter(a => casAucNpcCry(probe, a, ph, ctx, blank())).map(a => a.id);
  if (!ids.length) return false;
  const told = await db().runTransaction(async tx => {
    const [as, hs] = await Promise.all([tx.get(aucRef()), tx.get(houseRef())]);
    const doc = casAucDocFix(parse(as)), house = casHouseFix(parse(hs), day).house;
    const list = doc.open.filter(a => ids.includes(a.id)), uids = Array.from(new Set(list.map(a => a.top && a.top.u).filter(Boolean)));
    const snaps = await Promise.all(uids.map(u => tx.get(walletRef(u)))), W = {};
    uids.forEach((u, i) => { if (snaps[i].exists) W[u] = casWalletFix(parse(snaps[i]), day); });
    const out = [], sold = [];
    let n = 0;
    for (const a of list) {
      const u = a.top && a.top.u, c = casAucNpcCry(doc, a, house, ctx, u ? W[u] : null);
      if (c) n++;
      if (c && c.outbid) out.push(outbidMail(tx, c.outbid, W[c.outbid], a, day));
      const s = c && sellMail(tx, a, day); if (s) sold.push(s);
    }
    if (!n) return null; // 別人先摸到了：什麼都不寫
    for (const u of new Set(out.map(x => x.uid))) put(tx, walletRef(u), W[u]);
    put(tx, aucRef(), doc);
    return { out, sold };
  });
  if (!told) return false;
  await Promise.all(told.out.map(x => tell(x, "out")).concat(told.sold.map(x => tell(x, "sell"))));
  return true;
}

// 旅客把手上的畫拿出來拍、收回庫房滿天數的再開壹場：壹天看壹次（拍賣、莊家、名冊同壹個交易）。回傳有沒有新的場
async function npcOfferTouch(seen, t, day) {
  if (seen.offerDay === day) return false;
  return db().runTransaction(async tx => {
    const [as, hs, bs] = await Promise.all([tx.get(aucRef()), tx.get(houseRef()), tx.get(db().doc(BOOK_PATH))]);
    const doc = casAucDocFix(parse(as));
    if (!hs.exists || doc.offerDay === day) return false;
    const house = casHouseFix(parse(hs), day).house, book = casArtBookFix(parse(bs));
    const n = casAucOpenNpc(doc, house, book, shelfWorksAll(day), day, t, NPC_LIST);
    const again = casAucReopen(doc, house, book, shelfWorksAll(day), day, t);
    put(tx, aucRef(), doc); put(tx, houseRef(), house);
    if (n) put(tx, db().doc(BOOK_PATH), book);
    return n + again > 0;
  });
}

// 快收標了：提醒喊過的館友和賣家。壹場只提醒壹次（記在那場上，跟信同壹個交易寫，重試、同時兩個人來看都不會寄兩次）
async function soonTouch(seen, t, day) {
  if (!seen.open.some(a => casAucSoonMay(a, t))) return;
  const list = await db().runTransaction(async tx => {
    const doc = casAucDocFix(parse(await tx.get(aucRef()))), out = [];
    for (const a of doc.open) { const m = casAucSoon(a, t) || {}; for (const uid of Object.keys(m)) { noteMail(tx, "soon", uid, m[uid], a, day, CAS_AUC.soonTitle); out.push({ uid, text: m[uid] }); } }
    if (out.length) put(tx, aucRef(), doc);
    return out;
  });
  await Promise.all(list.map(x => tell(x, "soon")));
}

// 摸壹下：補開館方的拍賣、旅客拿畫出來拍、收時間到的。回傳目前的拍賣文件（只讀用）
export async function auctionTouch() {
  const t = now(), day = taipeiDay(t);
  casArtSecret(await twSecret()); // 這裡和收標都會算畫的現價，要跟買賣同壹個祕密
  let doc = casAucDocFix(parse(await aucRef().get()));
  if (needOpen(doc, t, day)) {
    await db().runTransaction(async tx => {
      const [as, hs] = await Promise.all([tx.get(aucRef()), tx.get(houseRef())]);
      const d = casAucDocFix(parse(as)), house = casHouseFix(parse(hs), day).house;
      if (casAucOpenHouse(d, shelfWorksAll(day), day, t, house) > 0) put(tx, aucRef(), d);
    });
    doc = casAucDocFix(parse(await aucRef().get()));
  }
  let moved = false;
  try { if (await npcOfferTouch(doc, t, day)) { moved = true; doc = casAucDocFix(parse(await aucRef().get())); } } catch (e) { console.error("拍賣：旅客拿畫出來拍失敗", e && e.message); }
  try { if (await npcCryTouch(doc, t, day)) { moved = true; doc = casAucDocFix(parse(await aucRef().get())); } } catch (e) { console.error("拍賣：旅客喊價失敗", e && e.message); }
  try { await soonTouch(doc, t, day); } catch (e) { console.error("拍賣：快收標的提醒寄不出去", e && e.message); } // 每小時 05 分那次通常會先到；有人來看拍賣也會做
  const due = casAucDue(doc, t);
  for (const id of due) { try { if (await settleOne(id, t, day)) moved = true; } catch (e) { console.error("拍賣：收標失敗", id, e && e.message); } }
  if (moved) await live();
  return due.length ? casAucDocFix(parse(await aucRef().get())) : doc;
}

// 出價、拿去拍、取消：壹個交易（拍賣文件、錢包、存檔、莊家）
async function auctionOp(me, d) {
  const op = String(d.act), t = now(), day = taipeiDay(t), secret = await twSecret();
  casArtSecret(secret); // 底價範圍照現價算
  const id = String(d.id || "");
  const out = await db().runTransaction(async tx => {
    const [as, ws, ss, hs, bs] = await Promise.all([tx.get(aucRef()), tx.get(walletRef(me.uid)), tx.get(saveRef(me.uid)), tx.get(houseRef()), tx.get(db().doc(BOOK_PATH))]);
    const doc = casAucDocFix(parse(as)), w = casWalletFix(parse(ws), day), S = ss.exists ? parse(ss) : null, P = profileOf(S), house = casHouseFix(parse(hs), day).house;
    let r, prevUid = null, prevW = null;
    if (op === "bid") { // 公開喊價：被超過的那位要馬上退錢，先把他的錢包讀進來（讀要在寫之前）
      const a = doc.open.find(x => x.id === String(d.id || "")), u = a && a.top && a.top.u && a.top.u !== me.uid ? a.top.u : null;
      if (u) { const s = await tx.get(walletRef(u)); if (s.exists) { prevUid = u; prevW = casWalletFix(parse(s), day); } }
      r = casAucBid(doc, w, P, me.uid, String(d.id || ""), d.amt, day, t, { name: me.nick, pub: d.pub === true, prevWallet: prevW, npcList: NPC_LIST, secret, house, econ: casEconActive(ECON_EVENTS, day), book: casArtBookFix(parse(bs)) });
    }
    else if (op === "list") r = !casArtBookMay(casArtBookFix(parse(bs)), me.uid, workOf(id), day) ? bad(CAS_ART.notOnBook) : casAucList(doc, w, P, me.uid, house, String(d.id || ""), d.reserve, day, t, me.nick);
    else if (op === "cancel") r = casAucCancel(doc, P, me.uid, String(d.id || ""));
    else r = bad("沒有這個動作");
    if (!r.ok) return r;
    if (op === "bid") r.sellTell = sellMail(tx, doc.open.find(x => x.id === r.id), day); // 會在這場上記「跳過了」，所以要在寫 doc 之前
    put(tx, aucRef(), doc);
    if (op === "bid") {
      put(tx, walletRef(me.uid), w);
      if (prevW && r.outbid === prevUid) { // 錢已經退回他的錢包，跟我這壹口同壹個交易寫
        r.tell = outbidMail(tx, prevUid, prevW, doc.open.find(x => x.id === r.id), day);
        put(tx, walletRef(prevUid), prevW);
      }
    }
    let rev = null;
    if (op !== "bid") rev = saveWrite(tx, me.uid, ss, S);
    return Object.assign({}, r, { rev, chips: w.chips, view: casAucView(doc, w, me.uid, day, t) });
  });
  if (!out.ok) return out;
  if (out.tell) await tell(out.tell, "out");
  if (out.sellTell) await tell(out.sellTell, "sell");
  for (const k of ["tell", "sellTell", "outbid", "outbidLine", "seq"]) delete out[k]; // 別人的 uid 不回給畫面
  return Object.assign(out, { live: await live() }); // live：自己這壹下的時間，畫面聽到同壹個就不用再重讀
}

export const auctionTick = onSchedule({ schedule: "5 * * * *", timeZone: "Asia/Taipei", retryCount: 0, timeoutSeconds: 120 }, async () => {
  await npcShelfSafe(); // 沒有人進館的日子，旅客也照樣來帶架上到期的畫
  await auctionTouch();
  try { await worldTick(); } catch (e) { console.error("世界經濟：換日紀錄失敗", e && e.message); } // 世界文件（W2，決定 0086）：每小時看一次，換日第一次才寫；失敗不影響拍賣（排程只有 3 個，併在這裡）
});

// 看：只讀（不建錢包）。有收標的結果通知就順手清掉
export async function auctionView(me) {
  const t = now(), day = taipeiDay(t), doc = await auctionTouch();
  const ws = await walletRef(me.uid).get(), w = casWalletFix(parse(ws), day);
  const view = casAucView(doc, w, me.uid, day, t);
  if (view.notes.length && ws.exists) {
    try { await db().runTransaction(async tx => { const s = await tx.get(walletRef(me.uid)); if (!s.exists) return; const x = casWalletFix(parse(s), day); casAucWallet(x).notes = []; put(tx, walletRef(me.uid), x); }); } catch (e) { /* 下次再清 */ }
  }
  return { ok: true, chips: w.chips, auctions: view };
}
