// QA：把一整串模擬器實測步驟寫成一個情境檔，在同一個行程裡跑（12-04：每步開一次 npm 要 1.2 秒，同一個行程裡 0.1 秒；登入只做一次）。
//   npm run qa:run -- --set 6 .claude/scratch/情境.cjs
// 情境檔：module.exports = async q => { await q.users("甲,乙", { chips: 50000000 }); await q.seed(); await q.book(true);
//   await q.casino("甲", { act: "fx", op: "open", id: "fx_usdtwd", side: "long", lev: 20, margin: 100000 });
//   await q.tick({ USDTWD: 32.6 }); await q.casino("甲", { act: "bankHall" }); await q.show("甲"); await q.book(); };
// q 有的東西看下面 makeQa。每次動作印一行摘要；要完整回應用回傳值。只連 127.0.0.1 的模擬器（要先 npm run local）。
const path = require("path"), { pathToFileURL } = require("url");
const { spawnSync } = require("../child.cjs");
const { load } = require("../../../test/load_shared.cjs");
const { asUser } = require("../emu/emu_lib.cjs");
const { adminDb, usDoc, parseRels, fullTime, bookNow } = require("./qa_copy.cjs");
const { seedDoc, tickDoc, showFx } = require("./qa_fx.cjs");
const { setPath } = require("../emu/emu_doc.cjs");
const { fakeClock } = require("./qa_clock.cjs");
const ROOT = path.join(__dirname, "..", "..", "..");

// 一個伺服器回應壓成一行：成不成、理由、說了什麼、提示、籌碼
function brief(r) {
  if (!r) return "（沒有回應）";
  if (r.error) return "✗ " + (r.error.message || JSON.stringify(r.error));
  const bits = [r.ok === false ? "✗ " + (r.reason || "") : "✓"];
  if (r.lines && r.lines.length) bits.push(r.lines.join("／"));
  if (r.bankNotes && r.bankNotes.length) bits.push("提示：" + r.bankNotes.join("｜"));
  const chips = r.wallet && r.wallet.chips != null ? r.wallet.chips : r.chips;
  if (typeof chips === "number") bits.push("籌碼 " + chips.toLocaleString("en-US"));
  return bits.join(" ");
}

// 假行情文件：今天整天填同一個倍數（usDoc），之前的日子收在 days（最多 8 天）
function mktDoc(old, day, ids, len, rels, closed) {
  const doc = usDoc(old, day, ids, len, rels, closed), days = Object.assign({}, (old && old.days) || {});
  if (old && old.day && old.day !== day) days[old.day] = { openIdx: old.openIdx, closed: old.closed, ser: old.ser };
  delete days[day];
  for (const k of Object.keys(days).sort().slice(0, -8)) delete days[k];
  return Object.assign(doc, { days });
}

async function makeQa(set, log = console.log) {
  const G = load(), db = await adminDb(set), who = new Map();
  const user = async nick => { if (!who.has(nick)) who.set(nick, await asUser(set, nick)); return who.get(nick); };
  const day = () => G.taipeiDay(Date.now());
  const walletRef = async nick => db.doc(`casinoWallets/${(await user(nick)).uid}`);
  const clock = fakeClock();
  const fnMod = n => import(pathToFileURL(path.join(ROOT, "functions", ...n.split("/"))).href);
  const q = {
    G, db, user,
    // 假時鐘（台北時間 "2026-12-07 10:00"，或往後幾分鐘）。挪了之後 q.casino 在這個行程裡直接叫賭場函式（模擬器的 Functions 還是真的時間）
    clock(s) { const t = typeof s === "number" ? clock.advance(s) : clock.set(s); log(`── 時間 ${new Date(t + 8 * 3600000).toISOString().slice(0, 16).split("T").join(" ")}（台北）`); return t; },
    uid: async nick => (await user(nick)).uid,
    // 叫一個 Function（用這個人的身分）。回傳 result
    async call(nick, fn, data) {
      let x;
      if (clock.on) {
        const file = { casino: "casino/core.js", casinoCopy: "casino/copy.js" }[fn];
        if (!file) throw new Error("假時鐘只接了 casino、casinoCopy：" + fn);
        const uid = (await user(nick)).uid, m = await fnMod(file);
        try { x = await m[fn].run({ data, auth: { uid, token: {} } }); } catch (e) { x = { error: { message: e.message } }; }
      } else x = await (await user(nick)).call(fn, data);
      const r = x && x.result !== undefined ? x.result : x;
      log(`${nick} ${fn} ${data && data.act || data && data.op || ""} → ${brief(r)}`);
      return r;
    },
    casino: (nick, data) => q.call(nick, "casino", data),
    copy: (nick, data) => q.call(nick, "casinoCopy", data),
    // 備帳號（跟 qa:user 一樣）："甲,乙"，opt：{ chips, born }；born 預設 2026-01-01
    users(nicks, opt = {}) {
      const a = [path.join(__dirname, "qa_user.cjs"), "--set", String(set), "--nick", nicks, "--no-save", "--born", opt.born || "2026-01-01"];
      if (opt.chips != null) a.push("--chips", String(opt.chips));
      const r = spawnSync(process.execPath, a, { encoding: "utf8" });
      if (r.status) throw new Error(r.stdout + r.stderr);
      log(`帳號好了：${nicks}`);
    },
    // 錢包：讀整份；改欄位 { "bond.born": "2026-01-01", "lev.pos.0.day": "…" }
    async wallet(nick) { return JSON.parse((await (await walletRef(nick)).get()).data().data); },
    async patch(nick, fields) {
      const ref = await walletRef(nick), w = JSON.parse((await ref.get()).data().data);
      for (const [k, v] of Object.entries(fields)) setPath(w, k, v);
      await ref.update({ data: JSON.stringify(w) });
    },
    // 外匯：造歷史、推下一分鐘（{ n, gap }）
    async seed() { await db.doc("stocksFx/latest").set(seedDoc(G, Date.now())); log("假匯率歷史寫好了"); },
    async tick(quotes = {}, opt = {}) {
      const ref = db.doc("stocksFx/latest");
      let doc = (await ref.get()).data() || seedDoc(G, Date.now());
      for (let i = 0; i < (opt.n || 1); i++) doc = tickDoc(G, doc, quotes, i ? 0 : Date.now(), !!opt.gap);
      await ref.set(doc);
      log(`匯率第 ${doc.idx} 分鐘${opt.gap ? "（抓不到）" : ""}：${G.FX_IDS.map(id => `${id.slice(3)} ${doc.px[id]}`).join("、")}`);
      return doc;
    },
    // 台股、美股假行情：q.market({ greeneye: 1.05 })、q.market({ handbrain: 0.5 }, { mk: "tw" })；{ closed: true } 休市。換了遊戲日，舊的那天留在 days
    async market(rels = {}, opt = {}) {
      const mk = opt.mk === "tw" ? "tw" : "us", ids = mk === "tw" ? G.TW_IDS : G.US_IDS, list = Object.entries(rels).map(([k, v]) => `${k}=${v}`), ref = db.doc(mk === "tw" ? "stocksTw/latest" : "stocksUs/latest");
      const gameDay = day(), doc = mktDoc((await ref.get()).data() || null, gameDay, ids, G.mkLen(mk, gameDay), parseRels(list, ids), !!opt.closed);
      await ref.set(Object.assign(doc, { updatedAt: Date.now() }));
      log(`${mk === "tw" ? "台股" : "美股"} ${gameDay} ${opt.closed ? "休市" : "有行情"} ${list.join(" ")}`);
    },
    // 留倉掃描（copyTick 裡的那段，玩家不上線時幫他結算）
    async holdRun() { const m = await fnMod("casino/copy.js"), n = G.NUM.casino.copy.syncMin, r = await m.holdRun(fullTime(Date.now(), n)); log(`holdRun → ${r || "沒有"}`); return r; },
    // 跟單的每分鐘排程；full ＝ 當作整 10 分鐘那次
    async copyRun(full) {
      const m = await import(pathToFileURL(path.join(ROOT, "functions", "casino", "copy.js")).href), t = Date.now(), n = G.NUM.casino.copy.syncMin;
      const r = await m.copyRun(full ? fullTime(t, n) : t + (Math.floor(t / 60000) % n === 0 ? 60000 : 0));
      log(`copyRun${full ? "（整點）" : ""} → ${r}`);
      return r;
    },
    async book(save) { const r = await bookNow(G, set, db, day(), save); log(r); return r; },
    async show(...nicks) { const r = await showFx(db, nicks); log(r); return r; },
  };
  return q;
}

async function main() {
  const argv = process.argv.slice(2), at = argv.indexOf("--set");
  const set = at >= 0 ? Number(argv.splice(at, 2)[1]) : 6, file = argv[0];
  if (!file) throw new Error("用法：npm run qa:run -- --set 6 情境檔.cjs（寫法看 tools/dev/qa/qa_run.cjs 開頭）");
  const scenario = require(path.resolve(file));
  if (typeof scenario !== "function") throw new Error("情境檔要 module.exports = async q => { … }");
  const t0 = performance.now(); // 不用 Date.now()：情境裡可能挪了假時鐘
  await scenario(await makeQa(set));
  console.log(`跑完，${((performance.now() - t0) / 1000).toFixed(1)} 秒`);
  process.exit(0);
}
if (require.main === module) main().catch(e => { console.error("✗", e.stack || e.message); process.exit(1); });
module.exports = { makeQa, brief, mktDoc };
