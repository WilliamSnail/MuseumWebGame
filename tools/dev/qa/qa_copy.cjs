// QA：跟單（決定 0169）的模擬器實測。模擬器沒有行情、也不跑排程，這支補這兩件事，順便看帳。
//   npm run qa:copy -- --set 6 market                              美股開盤中（今天），每支都是今天的開盤價
//   npm run qa:copy -- --set 6 market greeneye=1.05 redclaw=0.7    改這幾支現在的價（開盤價的幾倍）；沒寫的照舊
//   npm run qa:copy -- --set 6 market --closed                     美股改成休市
//   npm run qa:copy -- --set 6 run [--full]                        跑壹次每分鐘的跟單排程 copyRun（--full：當作整 10 分鐘那次，全部掃壹遍）
//   npm run qa:copy -- --set 6 show 甲 乙                          這幾位的錢包、帶單帳戶、跟單帳戶（占比、槓桿、最高水位、欠的抽成）
//   npm run qa:copy -- --set 6 book --save                         記下現在的全館總和當基準
//   npm run qa:copy -- --set 6 book                                跟基準比（casBookGap，0 ＝ 帳對得上）
// 部分贖回的整串情境（不用手動叫上面那些）：npm run qa:run -- --set 6 tools/dev/qa/qa_copy_redeem.cjs
// 只連 127.0.0.1 的模擬器，碰不到正式的 Firebase。改過 shared/ 要先重開模擬器（或跑 tools/release/copy_shared.cjs）。
const fs = require("fs"), os = require("os"), path = require("path"), { pathToFileURL } = require("url");
const { load } = require("../../../test/load_shared.cjs");
const { fromFs } = require("../emu/emu_doc.cjs");
const { ports } = require("../emu/emu_lib.cjs");

const ROOT = path.join(__dirname, "..", "..", "..");
const PROJECT = "demo-pepe4";
// "greeneye=1.05" → { greeneye: 1.05 }；不認得的代號、不是正數都擋
function parseRels(list, ids) {
  const out = {};
  for (const p of list) {
    const [id, v] = p.split("="), n = Number(v);
    if (!ids.includes(id) || !(n > 0)) throw new Error(`看不懂 ${p}（要寫 代號=倍數；美股代號：${ids.join("、")}）`);
    out[id] = n;
  }
  return out;
}
// 假的美股盤中文件（shared/stock/tw.js 的格式）：沒有 prevReal，所以價 ＝ 今天開盤價 × ser。整天填同壹個倍數
function usDoc(old, day, ids, len, rels, closed) {
  const same = old && old.day === day, ser = {};
  for (const id of ids) { const r = rels[id] != null ? rels[id] : same && old.ser && old.ser[id] ? old.ser[id][0] : 1; ser[id] = Array(len + 1).fill(r); }
  return { day, openIdx: closed ? null : 0, closed: !!closed, ser };
}
// 把 copyRun 要排的時間往下取到整 syncMin 分鐘（那次會全部掃壹遍）
const fullTime = (ms, syncMin) => Math.floor(ms / (syncMin * 60000)) * syncMin * 60000;

async function main() {
  const argv = process.argv.slice(2), take = (k, hasValue) => { const i = argv.indexOf(`--${k}`); if (i < 0) return null; const v = argv.splice(i, hasValue ? 2 : 1); return hasValue ? v[1] : true; };
  const set = Number(take("set", true) || 6), closed = !!take("closed"), full = !!take("full"), save = !!take("save");
  const [cmd, ...rest] = argv;
  const G = load(), P = ports(set), day = G.taipeiDay(Date.now());
  const base = `http://127.0.0.1:${P.fs}/v1/projects/${PROJECT}/databases/(default)/documents`, H = { Authorization: "Bearer owner", "Content-Type": "application/json" };
  const plain = d => Object.fromEntries(Object.entries(d.fields || {}).map(([k, v]) => [k, fromFs(v)]));
  const getDoc = async p => { const r = await fetch(`${base}/${p}`, { headers: H }); if (r.status === 404) return null; const j = await r.json(); if (!r.ok) throw new Error(JSON.stringify(j).slice(0, 200)); return plain(j); };
  const getData = async p => { const d = await getDoc(p); return d && d.data ? JSON.parse(d.data) : null; };
  const list = async c => { const r = await fetch(`${base}/${c}?pageSize=300`, { headers: H }); const j = await r.json(); return (j.documents || []).map(d => ({ id: d.name.split("/").pop(), data: plain(d) })); };

  if (cmd === "market") {
    const ids = G.US_IDS, rels = parseRels(rest, ids);
    const db = await adminDb(set); // 巢狀的 map 用 REST 寫很麻煩：交給 firebase-admin（跟 run 用同壹套）
    const prev = (await db.doc("stocksUs/latest").get()).data() || null;
    const doc = usDoc(prev, day, ids, G.mkLen("us", day), rels, closed);
    await db.doc("stocksUs/latest").set(Object.assign(doc, { updatedAt: Date.now() }));
    console.log(`美股 ${day} ${closed ? "休市" : "開盤中"}；改的：${rest.join(" ") || "（沒有）"}。`);
    return;
  }
  if (cmd === "run") {
    await adminDb(set);
    const m = await import(pathToFileURL(path.join(ROOT, "functions", "casino", "copy.js")).href);
    const t = Date.now();
    console.log("copyRun →", await m.copyRun(full ? fullTime(t, G.NUM.casino.copy.syncMin) : t + (Math.floor(t / 60000) % G.NUM.casino.copy.syncMin === 0 ? 60000 : 0)));
    process.exit(0);
  }
  if (cmd === "book") { console.log(await bookNow(G, set, await adminDb(set), day, save)); process.exit(0); }
  if (cmd === "show") {
    const house = await getData("casinoHouse/main"), members = await list("members");
    for (const nick of rest) {
      const m = members.find(x => x.data.nick === nick);
      if (!m) { console.log(`沒有「${nick}」`); continue; }
      const w = G.casWalletFix(await getData(`casinoWallets/${m.id}`), day), v = G.casCopyView(w, house);
      const f = n => Math.round(n).toLocaleString("en-US"), pc = (x, eq) => `${eq > 0 ? (x / eq * 100).toFixed(2) : 0}%`;
      const acct = (a, eq) => [a.hold.map(h => `    ${h.id} ${h.n} 股 值 ${f(h.value)}（${pc(h.value, eq)}）`), a.lev.map(p => `    槓桿 #${p.no} ${p.id} ${p.side} ${p.lev}× 保證金 ${f(p.margin)}（${pc(p.margin, eq)}）現值 ${f(p.eq)}`)].flat().join("\n");
      console.log(`■ ${nick}（${m.id.slice(0, 8)}）錢包籌碼 ${f(w.chips)}・收到抽成 ${f(v.earn)}`);
      if (v.lead) console.log(`  帶單帳戶 ${v.lead.on ? "開" : "關"}：現金 ${f(v.lead.chips)}・值 ${f(v.lead.eq)}・撥進 ${f(v.lead.put)}・全部 ${(v.lead.retAll * 100).toFixed(2)}%\n${acct(v.lead, v.lead.eq)}`);
      for (const a of v.follows) console.log(`  跟 ${a.nick}${a.end ? "（結束中）" : ""}：現金 ${f(a.chips)}・值 ${f(a.eq)}・撥進 ${f(a.put)}・水位 ${f(a.hwm)}・停損 ${a.stop}%・欠 ${f(a.owe)}・付過 ${f(a.paid)}・週 ${w.cp.f[a.uid].wk}\n${acct(a, a.eq)}`);
      const link = await getDoc(`copyLinks/${m.id}`);
      if (link) console.log(`  copyLinks：${Object.entries((link.leads && link.leads.mapValue && link.leads.mapValue.fields) || {}).map(([k, v]) => `${k.slice(0, 8)}=${v.stringValue || "（等排程）"}`).join("、")}`);
    }
    return;
  }
  throw new Error("用法看檔案開頭：market、run、show、book");
}
// 全館查帳：save ＝ 記下現在當基準；不然回「casBookGap ＝ n」那一行（0 ＝ 對）。qa_run.cjs 也用這個
async function bookNow(G, set, db, day, save) {
  const house = JSON.parse((await db.doc("casinoHouse/main").get()).data().data), wallets = (await db.collection("casinoWallets").get()).docs.map(d => JSON.parse(d.data().data));
  const snap = G.casBookSnap(wallets, house, 0, day), file = path.join(os.tmpdir(), `pepe_qa_copy_book_${set}.json`);
  if (save) { const opening = G.casBookGap(snap, 0); fs.writeFileSync(file, JSON.stringify({ opening })); return `基準記好了：${opening.toLocaleString("en-US")}（${wallets.length} 個錢包）`; }
  if (!fs.existsSync(file)) throw new Error("還沒有基準：先 book --save");
  const { opening } = JSON.parse(fs.readFileSync(file, "utf8"));
  return `casBookGap ＝ ${G.casBookGap(snap, opening)}（錢包 ${wallets.length} 個，籌碼 ${snap.chips.toLocaleString("en-US")}、小錢包等 ${snap.bank.toLocaleString("en-US")}、莊家 ${snap.house.bankroll.toLocaleString("en-US")}）`;
}
// firebase-admin 指到模擬器（用 functions/ 自己裝的那份，跟 copy.js 是同壹個實例）
async function adminDb(set) {
  const P = ports(set);
  Object.assign(process.env, { FUNCTIONS_EMULATOR: "true" /* 行情不快取 */, GCLOUD_PROJECT: PROJECT, FIRESTORE_EMULATOR_HOST: `127.0.0.1:${P.fs}`, FIREBASE_DATABASE_EMULATOR_HOST: `127.0.0.1:${P.rtdb}`, FIREBASE_CONFIG: JSON.stringify({ projectId: PROJECT, databaseURL: `https://${PROJECT}.firebaseio.com` }) });
  const dir = path.join(ROOT, "functions");
  const req = require("module").createRequire(path.join(dir, "package.json"));
  const url = n => pathToFileURL(req.resolve(n)).href;
  const app = await import(url("firebase-admin/app")), store = await import(url("firebase-admin/firestore"));
  await import(pathToFileURL(path.join(dir, "options.js")).href); // initializeApp（只做壹次）
  if (!app.getApps().length) app.initializeApp();
  return store.getFirestore();
}
if (require.main === module) main().catch(e => { console.error("✗", e.stack || e.message); process.exit(1); });
module.exports = { parseRels, usDoc, fullTime, adminDb, bookNow };
