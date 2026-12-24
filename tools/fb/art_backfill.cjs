// 補館藏名冊（決定 0229）：改版前買的畫沒有記名字，照館友存檔的 art.own 補進 casinoArtBook/main。
//   只加不改不刪：名冊已經有的不動，重跑沒事。拍賣有成交價、卻沒有館友拿著的，記成「館外收藏家」（舊的沒留旅客名字）。
//   預設只看（印幾位、幾幅，不印名字和畫名：Actions 紀錄別人看得到）；write 是 true 才寫。
const path = require("path");
const box = v => !!v && typeof v === "object" && !Array.isArray(v);
const parse = s => { try { return JSON.parse(s.data().data); } catch (e) { return null; } };

// 只照館方帳上的份數補（house.art.own），多出來的不記。補完設 filled：賣回、掛拍從此核對名冊。
// 純函式。owners：[{ uid, nick, own: { 畫 id: { d, paid } } }]；done：拍賣文件的收標紀錄。回傳 { own 補幾筆, npc 補幾幅 }
function backfill(G, book, owners, done, houseOwn = {}) {
  let own = 0, npc = 0, over = 0;
  const all = [];
  for (const m of owners) for (const id of Object.keys(box(m.own) ? m.own : {})) all.push({ m, id, x: m.own[id] || {} });
  all.sort((a, b) => String(a.x.d || "").localeCompare(String(b.x.d || "")));
  for (const { m, id, x } of all) {
    const w = book.works[id], names = w && w.own ? Object.keys(w.own) : [];
    if (names.includes(m.uid)) continue;
    if (names.length >= (houseOwn[id] || 0)) { over++; continue; }
    G.casArtBookAdd(book, id, { day: typeof x.d === "string" ? x.d : "", how: "buy", uid: m.uid, name: m.nick, amt: x.paid });
    own++;
  }
  for (const x of Array.isArray(done) ? done : []) {
    if (!x || x.price == null || typeof x.work !== "string") continue;
    const w = book.works[x.work];
    if (w && (w.npcId || Object.keys(w.own || {}).length)) continue;
    G.casArtBookAdd(book, x.work, { day: "", how: "npc", name: "館外收藏家", npcId: "?", amt: x.price });
    npc++;
  }
  book.filled = true;
  return { own, npc, over };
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
    const h = hs.exists ? parse(hs) : null;
    const out = backfill(G, book, owners, a && a.done, (h && h.art && h.art.own) || {});
    if (write) tx.set(bookRef, { data: JSON.stringify(book), updatedAt: FieldValue.serverTimestamp() });
    return out;
  });
  console.log(`${write ? "寫好了" : "只看、沒有寫"}：${owners.length} 位館友有畫；名冊補 ${r.own} 筆館友、${r.npc} 幅館外收藏家；帳上份數對不上沒補的 ${r.over} 筆。`);
}
module.exports = { backfill, artBackfill };
