// 補館藏名冊（決定 0229）：改版前買的畫沒有記名字，照館友存檔的 art.own 補進 casinoArtBook/main。
//   只加不改不刪：名冊已經有的不動，重跑沒事。拍賣紀錄有寫旅客名字、名冊還沒有經過的，記成那位旅客的；分不出來的不寫。
//   預設只看（印幾位、幾幅，不印名字和畫名：Actions 紀錄別人看得到）；write 是 true 才寫。
const path = require("path");
const box = v => !!v && typeof v === "object" && !Array.isArray(v);
const parse = s => { try { return JSON.parse(s.data().data); } catch (e) { return null; } };

// 純函式。owners：[{ uid, nick, own: { 畫 id: { d, paid } } }]；done：拍賣文件的收標紀錄；houseOwn：館方帳上每幅有幾份（house.art.own）。
// 回傳 { own 補幾筆館友, npc 補幾幅旅客, over 幾幅的人比帳上多, less 幾幅的人比帳上少, unsure 幾幅分不出誰買的, filled 補完了沒 }
//   over：整幅不記（分不出是誰的），而且不算補完，等人看過。less：帳上多的那幾份找不到人，清單照舊寫「館友」。unsure：不記。
//   filled：補完了沒。
function backfill(G, book, owners, done, houseOwn = {}) {
  const out = { own: 0, npc: 0, over: 0, less: 0, unsure: 0, filled: false }, by = {};
  for (const m of owners) for (const id of Object.keys(box(m.own) ? m.own : {})) (by[id] || (by[id] = [])).push({ m, x: box(m.own[id]) ? m.own[id] : {} });
  for (const id of new Set(Object.keys(by).concat(Object.keys(houseOwn).filter(k => houseOwn[k] > 0)))) {
    const w = box(book.works[id]) ? book.works[id] : {}, names = Object.keys(box(w.own) ? w.own : {}), add = (by[id] || []).filter(q => !names.includes(q.m.uid)), n = names.length + add.length, copies = houseOwn[id] || 0;
    if (n > copies) { out.over++; continue; }
    if (n < copies) out.less++;
    for (const { m, x } of add.sort((a, b) => String(a.x.d || "").localeCompare(String(b.x.d || "")))) { G.casArtBookAdd(book, id, { day: typeof x.d === "string" ? x.d : "", how: "buy", uid: m.uid, name: m.nick, amt: x.paid }); out.own++; }
  }
  for (const x of Array.isArray(done) ? done : []) {
    if (!x || x.price == null || typeof x.work !== "string" || x.who) continue; // who：改版後館友得標的
    const w = book.works[x.work];
    if (w && ((w.h || []).length || w.npcId || Object.keys(w.own || {}).length)) continue; // 名冊已經有經過
    if (by[x.work]) continue; // 有館友拿著（上面整幅沒記的）
    if (typeof x.buyer !== "string" || !x.buyer) { out.unsure++; continue; }
    G.casArtBookAdd(book, x.work, { day: "", how: "npc", name: x.buyer, npcId: "?", amt: x.price });
    out.npc++;
  }
  if (!out.over) book.filled = true;
  out.filled = !!book.filled;
  return out;
}

async function artBackfill(db, FieldValue, write) {
  const G = await import(require("url").pathToFileURL(path.join(__dirname, "..", "..", "shared", "casino", "art_book.js")).href);
  const owners = [];
  for (const ref of await db.collection("members").listDocuments()) { // 壹份壹份讀，存檔整批讀進來會超過記憶體
    const [m, s] = await Promise.all([ref.get(), db.doc(`saves/${ref.id}`).get()]);
    const S = s.exists ? parse(s) : null, own = S && S.profiles && S.profiles.challenge && S.profiles.challenge.art && S.profiles.challenge.art.own;
    if (box(own) && Object.keys(own).length) owners.push({ uid: ref.id, nick: m.exists ? m.data().nick : "", own });
  }
  const bookRef = db.doc("casinoArtBook/main");
  const r = await db.runTransaction(async tx => {
    const [bs, as, hs] = await Promise.all([tx.get(bookRef), tx.get(db.doc("casinoAuction/main")), tx.get(db.doc("casinoHouse/main"))]);
    const book = G.casArtBookFix(bs.exists ? parse(bs) : null), a = as.exists ? parse(as) : null;
    const h = hs.exists ? parse(hs) : null, was = !!book.filled;
    const out = backfill(G, book, owners, a && a.done, (h && h.art && h.art.own) || {});
    if (write) tx.set(bookRef, { data: JSON.stringify(book), updatedAt: FieldValue.serverTimestamp() });
    return Object.assign(out, { was });
  });
  console.log(`${write ? "寫好了" : "只看、沒有寫"}：${owners.length} 位館友有畫；名冊補 ${r.own} 筆館友、${r.npc} 幅旅客。`);
  console.log(`人比帳上的份數多，整幅沒記：${r.over} 幅；人比帳上的份數少，多的寫「館友」：${r.less} 幅；分不出誰買的，沒記：${r.unsure} 幅。`);
  console.log(r.filled ? (write || r.was ? "補完了。" : "寫了就補完了。") : "還不算補完：有對不上的，等人看過。");
}
module.exports = { backfill, artBackfill };
