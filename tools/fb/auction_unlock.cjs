// 拍賣伺服器要退版以前：把公開場鎖住的籌碼退回去（決定 0230；步驟看 docs/操作/畫的買賣上線和退版.md 第二段）。
//   做兩件：一、公開的場（pub，或編號 n~、r~ 開頭）都收掉、算流標，館友拿出來拍的把畫解鎖。改版前就開拍的場不動。
//          二、掃每一個錢包：鎖著的那一場不見了，或那一場裡沒有這個人的出價，就把籌碼退給他。
//   預設只看（印幾場、幾位、多少籌碼，不印名字和畫名：Actions 紀錄別人看得到）；write 是 true 才寫。重跑沒事。
// **不能引用 shared/**：退版以後還要再跑一次，那時候 shared/casino/auction.js 是上一版的，會把 pub、top 丟掉。所以這裡直接看文件裡的原樣。
const box = v => !!v && typeof v === "object" && !Array.isArray(v);
const num = v => (Number.isFinite(+v) ? Math.max(0, Math.floor(+v)) : 0);
const has = (o, k) => box(o) && Object.prototype.hasOwnProperty.call(o, k);
const parse = s => { try { return s && s.exists ? JSON.parse(s.data().data) : null; } catch (e) { return null; } };
const openOf = doc => (box(doc) && Array.isArray(doc.open) ? doc.open.filter(a => box(a) && typeof a.id === "string") : []);
const locksOf = w => (box(w) && box(w.auc) && box(w.auc.bids) ? Object.keys(w.auc.bids).filter(k => num(w.auc.bids[k]) > 0) : []);

// 要收掉的場：公開喊價的；旅客的（n~）、再開的（r~）上一版不認得，pub 不見了也算
const mustClose = a => a.pub === true || /^[nr]~/.test(a.id);
// 收掉以後要動到誰：{ people 可能鎖著籌碼的人, sellers 拿畫出來拍的館友 }
function touchedBy(doc) {
  const people = new Set(), sellers = new Set();
  for (const a of openOf(doc).filter(mustClose)) {
    if (box(a.top) && typeof a.top.u === "string" && a.top.u) people.add(a.top.u);
    for (const u of Object.keys(box(a.bids) ? a.bids : {})) people.add(u);
    if (typeof a.seller === "string" && a.seller) sellers.add(a.seller);
  }
  return { people: [...people], sellers: [...sellers] };
}
// 收掉公開的場、算流標。saves：{ uid: 挑戰模式的存檔 }，book：館藏名冊。回 { lots 幾場, odd 裡面 n~、r~ 幾場, mine 館友拿出來拍的幾場, freed 解鎖了誰的畫（一幅一筆）, book 名冊有沒有動 }。純函式（只改傳進來的）
function closeLots(doc, saves, book, nowMs) {
  const out = { lots: 0, odd: 0, mine: 0, freed: [], book: false }, gone = openOf(doc).filter(mustClose);
  if (!gone.length) return out;
  doc.open = doc.open.filter(a => !gone.includes(a));
  if (!Array.isArray(doc.done)) doc.done = [];
  for (const a of gone) {
    out.lots++; if (a.seller) out.mine++; if (/^[nr]~/.test(a.id)) out.odd++;
    const P = a.seller && saves[a.seller], x = box(P) && box(P.art) && has(P.art.own, a.work) ? P.art.own[a.work] : null;
    if (box(x) && x.lock === a.id) { delete x.lock; out.freed.push(a.seller); }
    const w = box(book) && has(book.works, a.work) ? book.works[a.work] : null;
    if (/^n~/.test(a.id) && box(w) && w.sale) { delete w.sale; out.book = true; } // 旅客的畫：還在他手上，以後可以再拿出來
    doc.done.push({ id: a.id, kind: a.kind, work: a.work, title: a.title, tier: a.tier, price: null, closedAt: nowMs, ...(a.by ? { by: a.by } : {}) });
  }
  return out;
}
// 這個錢包裡，拍賣文件對不上的鎖：[場的編號]
function strayLocks(doc, uid, w) {
  const open = openOf(doc);
  return locksOf(w).filter(id => { const a = open.find(q => q.id === id); return !(a && ((box(a.top) && a.top.u === uid) || has(a.bids, uid))); });
}
// 退給他。回退了多少；退以前和以後，籌碼加鎖著的要一樣多，不一樣就丟錯（那個錢包不寫）
const held = w => locksOf(w).reduce((s, k) => s + num(w.auc.bids[k]), 0);
function giveBack(doc, uid, w) {
  const ids = strayLocks(doc, uid, w); if (!ids.length) return 0;
  if (!Number.isFinite(w.chips)) throw new Error("錢包的籌碼不是數字");
  const before = w.chips + held(w); let sum = 0;
  for (const id of ids) { const n = num(w.auc.bids[id]); w.chips += n; sum += n; delete w.auc.bids[id]; }
  w.auc.hold = held(w);
  if (w.chips + held(w) !== before) throw new Error("退以前和以後的錢不一樣");
  return sum;
}

const AUC = "casinoAuction/main", BOOK = "casinoArtBook/main", profile = S => (box(S) && box(S.profiles) && box(S.profiles.challenge) ? S.profiles.challenge : null);
// 現在的樣子（只讀）：收掉以後會退給幾位、多少
async function look(db) {
  const [as, ws] = await Promise.all([db.doc(AUC).get(), db.collection("casinoWallets").get()]);
  if (as.exists && !parse(as)) throw new Error("拍賣文件讀不出來，什麼都沒做");
  const doc = parse(as) || { open: [] }, n = closeLots(doc, {}, null, 0), r = { lots: n.lots, odd: n.odd, sellers: 0, people: 0, chips: 0, bad: 0, total: 0 };
  r.sellers = touchedBy(parse(as) || {}).sellers.length;
  for (const d of ws.docs) {
    const w = parse(d); if (!box(w)) { r.bad++; continue; }
    r.total += (Number.isFinite(w.chips) ? w.chips : 0) + held(w);
    const sum = strayLocks(doc, d.id, w).reduce((s, id) => s + num(w.auc.bids[id]), 0); if (sum) { r.people++; r.chips += sum; }
  }
  return r;
}
async function auctionUnlock(db, FieldValue, write, log = console.log) {
  const n = v => v.toLocaleString("en-US"), say = r => `公開的場 ${r.lots} 場（其中 n~、r~ 開頭 ${r.odd} 場），館友拿出來拍的 ${r.sellers} 位；要退 ${r.people} 位、${n(r.chips)} 籌碼`;
  const a = await look(db); log((write ? "寫以前：" : "只看、沒有寫：") + say(a) + "。");
  if (a.bad) log(`讀不出來的錢包 ${a.bad} 個，沒有算進去。`);
  if (!write) return a;
  const put = (tx, ref, o, more) => tx.set(ref, Object.assign({ data: JSON.stringify(o), updatedAt: FieldValue.serverTimestamp() }, more));
  let gave = [], failed = 0; // gave：[誰, 退多少]
  // 一、收場：拍賣文件、名冊、領先的人的錢包、賣家的存檔同一個交易，不會收了場卻沒退錢
  const c = await db.runTransaction(async tx => {
    gave = []; // 交易重跑要重算
    const as = await tx.get(db.doc(AUC)), doc = parse(as); if (!doc) return null;
    const who = touchedBy(doc), bs = await tx.get(db.doc(BOOK)), book = parse(bs), W = [], S = {}, P = {};
    for (const u of who.people) W.push([u, await tx.get(db.doc(`casinoWallets/${u}`))]);
    for (const u of who.sellers) { const s = await tx.get(db.doc(`saves/${u}`)), o = parse(s); if (profile(o)) { S[u] = [s, o]; P[u] = profile(o); } }
    const out = closeLots(doc, P, book, Date.now()); if (!out.lots) return out;
    for (const [u, s] of W) { const w = parse(s); if (!box(w)) continue; const sum = giveBack(doc, u, w); if (sum) { gave.push([u, sum]); put(tx, s.ref, w); } }
    for (const u of new Set(out.freed)) put(tx, S[u][0].ref, S[u][1], { rev: num(S[u][0].data().rev) + 1 });
    if (out.book) put(tx, bs.ref, book);
    put(tx, as.ref, doc); return out;
  });
  if (c) log(`收掉 ${c.lots} 場、算流標，館友拿出來拍的 ${c.mine} 場，${c.freed.length} 幅畫解鎖。${c.freed.length < c.mine ? "有沒解鎖的：存檔讀不出來，或畫已經不在他那裡。" : ""}`);
  // 二、掃每一個錢包：拍賣文件對不上的都退。一個錢包一個交易，拍賣文件在交易裡重讀（有人同時在喊也不會退錯）
  for (const d of (await db.collection("casinoWallets").get()).docs) {
    if (!locksOf(parse(d)).length) continue;
    try {
      const sum = await db.runTransaction(async tx => { const [as, s] = await Promise.all([tx.get(db.doc(AUC)), tx.get(d.ref)]), w = parse(s); if (!box(w) || (as.exists && !parse(as))) return 0; const got = giveBack(parse(as) || {}, d.id, w); if (got) put(tx, d.ref, w); return got; });
      if (sum) gave.push([d.id, sum]);
    } catch (e) { failed++; }
  }
  const people = new Set(gave.map(x => x[0])).size, chips = gave.reduce((s, x) => s + x[1], 0);
  log(`退了 ${people} 位、${n(chips)} 籌碼。${failed ? `沒退成 ${failed} 個錢包，重跑一次。` : ""}`);
  const b = await look(db); log("寫完再看：" + say(b) + "。");
  log(`大家的籌碼加鎖著的：寫以前 ${n(a.total)}，寫完 ${n(b.total)}，差 ${n(b.total - a.total)}${b.total === a.total ? "" : "（跑的時候有人在玩就會不一樣；每個退錢的錢包都對過，退以前和以後一樣多）"}。`);
  if (b.lots) log("又有公開的場：新的程式還在跑，有人打開拍賣就會再開。馬上合併退版，部署好再跑一次。");
  if (failed || b.people) { log("還沒退乾淨：重跑一次。"); process.exitCode = 1; }
  return Object.assign(b, { gave: { people, chips, lots: c ? c.lots : 0, freed: c ? c.freed.length : 0 } });
}
module.exports = { mustClose, touchedBy, closeLots, strayLocks, giveBack, look, auctionUnlock };
