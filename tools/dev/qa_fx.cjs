// QA：外匯（決定 0171）的模擬器實測。模擬器不跑每分鐘的抓價排程，這支用假匯率推進「下一分鐘」，順便看錢包裡的外匯單。
//   npm run qa:fx -- --set 6 seed                              造假的匯率歷史（這週開盤日到現在這分鐘），走勢圖、日 K 才有東西
//   npm run qa:fx -- --set 6 tick USDTWD=32.6                  下一分鐘的新價（沒寫的匯率照舊）；--n 3 連推 3 分鐘；--gap 這分鐘抓不到
//   npm run qa:fx -- --set 6 real                              真的叫一次 fxRun（去 CNBC 抓），看抓不抓得到
//   npm run qa:fx -- --set 6 show 甲 乙                        這幾位的籌碼、排隊的單、掛單、外匯部位（含帶單、跟單帳戶）、提示
//   帳：npm run qa:copy -- --set 6 book --save／book；跟單排程：npm run qa:copy -- --set 6 run
// tick 之後等 9 秒（伺服器讀匯率有 8 秒快取）。只連 127.0.0.1 的模擬器。改過 shared/ 要先跑 tools/release/copy_shared.cjs。
const path = require("path"), { pathToFileURL } = require("url");
const { load } = require("../../test/load_shared.cjs");
const { adminDb } = require("./qa_copy.cjs");
const { fromFs } = require("./emu_doc.cjs");
const { ports } = require("./emu_lib.cjs");

const ROOT = path.join(__dirname, "..", "..");
const BASE = { USDTWD: 32.5, USDJPY: 155, EURUSD: 1.08 };
function parseQuotes(list) {
  const out = {};
  for (const p of list) { const [k, v] = p.split("="), n = Number(v); if (!(k in BASE) || !(n > 0)) throw new Error(`看不懂 ${p}（要寫 USDTWD=32.6、USDJPY=155、EURUSD=1.08）`); out[k] = n; }
  return out;
}
// 假的歷史：到 now 這分鐘為止、這週的開盤日，每分鐘照固定的波形小幅擺動（不用亂數，每次一樣），最後一個價剛好是 BASE
function seedDoc(G, now) {
  const today = G.fxGameDay(now), nowIdx = G.fxIdx(now), days = [];
  for (let k = 6; k >= 0; k--) { const d = new Date(Date.parse(today + "T00:00:00Z") - k * 86400000).toISOString().slice(0, 10); if (G.fxOpenDay(d)) days.push(d); }
  const doc = { days: {}, px: {}, cv: {}, real: {}, qt: {}, src: {}, stale: {}, t: now, day: today, idx: nowIdx, q: Object.assign({}, BASE) };
  const last = G.fxFromQuotes(BASE);
  days.forEach((d, i) => {
    const len = d === today ? nowIdx + 1 : 1440, ser = {};
    for (const id of G.FX_IDS) {
      const end = last.px[id];
      ser[id] = Array.from({ length: len }, (_, m) => { const left = (days.length - 1 - i) * 1440 + (len - 1 - m); return Math.round(end * (1 + 0.004 * Math.sin(left / 190) + 0.0015 * Math.sin(left / 23))); });
    }
    doc.days[d] = { ser, gap: Object.fromEntries(G.FX_IDS.map(id => [id, []])) };
  });
  for (const id of G.FX_IDS) { doc.px[id] = last.px[id]; doc.cv[id] = last.cv[id]; doc.real[id] = last.real[id]; doc.qt[id] = now; }
  return doc;
}
// 接下一分鐘。時間用「文件的下一分鐘」和「現在」比較晚的那個（連推幾分鐘不用真的等）
function tickDoc(G, doc, quotes, now, gap) {
  const t = Math.max(now, Math.floor((doc.t || 0) / 60000) * 60000 + 60000), q = Object.assign({}, BASE, doc.q || {}, quotes);
  const got = gap ? null : G.fxFromQuotes(q, { t: Object.fromEntries(Object.keys(q).map(k => [k, t])) });
  return Object.assign(G.fxDocTick(doc, got, t), { q });
}

async function main() {
  const argv = process.argv.slice(2), take = (k, hasValue) => { const i = argv.indexOf(`--${k}`); if (i < 0) return null; const v = argv.splice(i, hasValue ? 2 : 1); return hasValue ? v[1] : true; };
  const set = Number(take("set", true) || 6), n = Number(take("n", true) || 1), gap = !!take("gap");
  const [cmd, ...rest] = argv;
  const G = load(), db = await adminDb(set), ref = db.doc("stocksFx/latest"), wait = () => new Promise(r => setTimeout(r, 9000));
  if (cmd === "seed") { await ref.set(seedDoc(G, Date.now())); await wait(); console.log("假匯率歷史寫好了"); process.exit(0); }
  if (cmd === "tick") {
    const quotes = parseQuotes(rest);
    let doc = (await ref.get()).data() || seedDoc(G, Date.now());
    for (let i = 0; i < n; i++) doc = tickDoc(G, doc, quotes, i ? 0 : Date.now(), gap);
    await ref.set(doc); await wait();
    console.log(`第 ${doc.idx} 分鐘（${doc.day}）${gap ? "抓不到" : ""}：${G.FX_IDS.map(id => `${id.slice(3)} ${doc.px[id]}`).join("、")}`);
    process.exit(0);
  }
  if (cmd === "real") {
    const m = await import(pathToFileURL(path.join(ROOT, "functions", "stock", "stock_fx.js")).href);
    console.log("fxRun →", await m.fxRun(Date.now()));
    const d = (await ref.get()).data(); console.log(JSON.stringify({ day: d.day, idx: d.idx, real: d.real, src: d.src, age: Object.fromEntries(Object.entries(d.qt || {}).map(([k, v]) => [k, Math.round((Date.now() - v) / 1000) + " 秒前"])) }));
    process.exit(0);
  }
  if (cmd === "show") {
    const P = ports(set), base = `http://127.0.0.1:${P.fs}/v1/projects/demo-pepe4/databases/(default)/documents`;
    const list = async c => ((await (await fetch(`${base}/${c}?pageSize=300`, { headers: { Authorization: "Bearer owner" } })).json()).documents || []).map(d => ({ id: d.name.split("/").pop(), data: Object.fromEntries(Object.entries(d.fields || {}).map(([k, v]) => [k, fromFs(v)])) }));
    const members = await list("members"), f = x => Math.round(x).toLocaleString("en-US");
    const fxLines = (w, pad) => [
      ...((w.lev && w.lev.pos) || []).filter(p => p.mk === "fx").map(p => `${pad}部位 #${p.no} ${p.id.slice(3)} ${p.side} ${p.lev}× 保證金 ${f(p.margin)} 進場 ${p.entry} 停損 ${p.stop || "—"} 停利 ${p.take || "—"} 日 ${p.day} chk ${p.chk}`),
      ...((w.fx && w.fx.q) || []).map(q => `${pad}排隊 #${q.no} ${q.k} ${q.id.slice(3)} idx ${q.idx} 日 ${q.day}${q.margin ? ` 保證金 ${f(q.margin)}` : ""}`),
      ...((w.fx && w.fx.o) || []).map(o => `${pad}掛單 #${o.no} ${o.id.slice(3)} ${o.side} ${o.lev}× @${o.px} 到期 ${o.exp}${o.cx != null ? ` 取消中(${o.cx})` : ""}`),
    ];
    for (const nick of rest) {
      const m = members.find(x => x.data.nick === nick);
      if (!m) { console.log(`沒有「${nick}」`); continue; }
      const snap = await db.doc(`casinoWallets/${m.id}`).get(), w = JSON.parse(snap.data().data);
      console.log(`■ ${nick} 籌碼 ${f(w.chips)}・銀行活存 ${f((w.bank && w.bank.save) || 0)}`);
      fxLines(w, "  ").forEach(x => console.log(x));
      const C = w.cp || {};
      if (C.lead) { console.log(`  帶單帳戶 ${C.lead.on ? "開" : "關"} 現金 ${f(C.lead.chips)}`); fxLines(C.lead, "    ").forEach(x => console.log(x)); }
      for (const a of Object.values(C.f || {})) { console.log(`  跟 ${a.nick}${a.end ? "（結束中）" : ""} 現金 ${f(a.chips)} 對照 ${JSON.stringify(a.map || {})}`); fxLines(a, "    ").forEach(x => console.log(x)); }
      const notes = [].concat((w.lev && w.lev.notes) || [], (w.fx && w.fx.notes) || [], (w.stk && w.stk.notes) || []);
      if (notes.length) console.log("  提示：" + notes.slice(-6).join("｜"));
    }
    process.exit(0);
  }
  throw new Error("用法看檔案開頭：seed、tick、real、show");
}
if (require.main === module) main().catch(e => { console.error("✗", e.stack || e.message); process.exit(1); });
module.exports = { parseQuotes, seedDoc, tickDoc, BASE };
