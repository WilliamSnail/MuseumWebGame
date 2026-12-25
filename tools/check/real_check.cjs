// 用真資料跑伺服器（翊文 12-21：「測試改用真資料」）。
// 真資料只在 GitHub 的機器上用，不下載到本機、不進 repo：
//   1. firebase-task.yml 的 real-check 用金鑰「只讀」把正式站幾個集合抓進暫存檔（pull）。
//   2. 刪掉金鑰，在同壹台機器開模擬器，把暫存檔放進去，用伺服器真正的程式（functions/casino/core.js 的 playCore＋shape，跟按銀行廳壹樣）
//      替每個錢包跑壹次：現在壹輪、隔天 05:10 壹輪（換日：利息、到期、強平、換價都在這時候跑）（run）。
//   3. 看三件事：有沒有丟錯、回答裡有沒有 NaN／Infinity、全館的錢跑前跑後對不對得上（casBookGap）。
//   4. 同壹份資料跑兩次：莊家照原樣存（胖的）、每分鐘價打包存（決定 0251），逐個錢包比籌碼、部位、掛單。時鐘停住、亂數固定，兩次才能比。
// 紀錄只印數字和哪裡壞：錢包用 #1、#2（照籌碼排），不印名字、uid、email、錢包內容；伺服器自己印的字先收起來、遮過才印前幾行。
//   node tools/check/real_check.cjs exec <檔>   開模擬器（firebase emulators:exec，不帶金鑰）再跑 run；工作流程和本機都用這個
//   node tools/check/real_check.cjs pull <檔>   讀（正式站，或 FIRESTORE_EMULATOR_HOST 指的模擬器）寫成檔。只有 get，不寫
//   node tools/check/real_check.cjs run <檔>    只准連 127.0.0.1 的模擬器：放進去、跑、印結果；有壞的結束碼 1
//   node tools/check/real_check.cjs fake <檔>   做壹份假的快照（本機試這支程式用）
const fs = require("fs"), os = require("os"), path = require("path"), { pathToFileURL } = require("url");

const ROOT = path.join(__dirname, "..", "..");
const PROJECT = "demo-pepe4";
const PORTS = { fs: 8580, rtdb: 9500 }; // 跟 npm run emulators 的幾套都錯開
// 抓哪些：銀行廳那條路會讀到的（functions/casino/core.js 的 playCore）。最近幾份的只抓最新的幾份
const WHOLE = ["casinoHouse", "casinoWallets", "casinoRounds", "casinoTables", "copyLeads", "copyLinks", "levHolds", "stocksTw", "stocksUs", "stocksFx", "stocksDiv", "stocksTwSecret", "world"];
const LATEST = { casinoReport: 3, worldDays: 5 };
const MEMBER_KEEP = ["nick", "joinedAt"]; // members 只留這兩個欄位（email 不抓）

// ---------- 文件內容 ↔ JSON（Timestamp 記成 { __ts: [秒, 奈秒] }）----------
function enc(v) {
  if (v && typeof v === "object") {
    if (typeof v.toMillis === "function" && "seconds" in v && "nanoseconds" in v) return { __ts: [v.seconds, v.nanoseconds] };
    if (Array.isArray(v)) return v.map(enc);
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)]));
  }
  return v;
}
function dec(v, Timestamp) {
  if (v && typeof v === "object") {
    if (Array.isArray(v)) return v.map(x => dec(x, Timestamp));
    if (Array.isArray(v.__ts) && Object.keys(v).length === 1) return new Timestamp(v.__ts[0], v.__ts[1]);
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, dec(x, Timestamp)]));
  }
  return v;
}

// ---------- 回答裡不該有的數字：NaN、Infinity。路徑裡的陣列位置寫成 []（同壹種錯只報壹次）----------
function badNumbers(v, at = "", out = new Set()) {
  if (typeof v === "number") { if (!Number.isFinite(v)) out.add(at || "(整個)"); }
  else if (Array.isArray(v)) v.forEach(x => badNumbers(x, at + "[]", out));
  else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) badNumbers(x, at ? at + "." + k : k, out);
  return out;
}
// 錯誤訊息遮掉引號裡的字（JSON.parse 的錯會帶資料片段）、email、uid 樣子的字、館友暱稱（暱稱照長到短換，免得短的先換掉長的壹部分）
function mask(s, nicks = []) {
  let t = String(s == null ? "" : s).replace(/"[^"]*"|'[^']*'|`[^`]*`/g, "「…」").replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "某信箱").replace(/\b[A-Za-z0-9]{20,}\b/g, "某id");
  for (const n of nicks.filter(x => x && x.length >= 2).sort((a, b) => b.length - a.length)) t = t.split(n).join("某館友");
  return t;
}
// 下壹個台灣時間 05:10（遊戲的「隔天」剛換日的時候）
function nextMorning(t) {
  const tw = 8 * 3600000, d = new Date(t + tw);
  let m = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 5, 10) - tw;
  if (m <= t) m += 86400000;
  return m;
}

// ---------- pull：只讀 ----------
async function adminFirestore() {
  const req = require("module").createRequire(path.join(ROOT, "functions", "package.json"));
  const app = await import(pathToFileURL(req.resolve("firebase-admin/app")).href), store = await import(pathToFileURL(req.resolve("firebase-admin/firestore")).href);
  if (!app.getApps().length) app.initializeApp(process.env.FIRESTORE_EMULATOR_HOST ? { projectId: process.env.GCLOUD_PROJECT || PROJECT } : undefined);
  return { db: store.getFirestore(), Timestamp: store.Timestamp };
}
async function pull(file) { await pullFrom((await adminFirestore()).db, file); }
async function pullFrom(db, file) { // tools/fb/fb_task.cjs 的 real-check 也叫這個（用它自己開好的正式站連線）
  const out = {}, counts = [];
  const take = (name, docs) => { out[name] = Object.fromEntries(docs.map(d => [d.id, enc(d.data())])); counts.push(`${name} ${docs.length}`); };
  for (const name of WHOLE) take(name, (await db.collection(name).get()).docs);
  for (const [name, n] of Object.entries(LATEST)) { // 文件 id 是日期：照 id 取最新幾份（worldDays 沒有 day 欄位，12-21 用 orderBy("day") 抓到 0 份）
    const refs = (await db.collection(name).listDocuments()).sort((a, b) => (a.id < b.id ? 1 : -1)).slice(0, n);
    take(name, refs.length ? (await db.getAll(...refs)).filter(d => d.exists) : []);
  }
  const ms = (await db.collection("members").get()).docs;
  out.members = Object.fromEntries(ms.map(d => [d.id, enc(Object.fromEntries(MEMBER_KEEP.filter(k => d.data()[k] != null).map(k => [k, d.data()[k]])))]));
  counts.push(`members ${ms.length}（只留暱稱、加入時間）`);
  fs.writeFileSync(file, JSON.stringify(out));
  console.log(`讀好了：${counts.join("、")}`);
}

// ---------- fake：本機試用的假快照 ----------
async function fake(file) {
  const W = await import(pathToFileURL(path.join(ROOT, "shared", "casino", "wallet.js")).href);
  const B = await import(pathToFileURL(path.join(ROOT, "shared", "core", "logic_base.js")).href);
  const day = B.todayStr(), house = W.casHouseFix(null, day).house, wallets = {}, members = {};
  [5000, 120000, -3000, 0].forEach((chips, i) => { const w = W.casWalletFix(null, day); w.chips = chips; wallets["u" + i] = { data: JSON.stringify(w) }; members["u" + i] = { nick: "假館友" + i }; });
  fs.writeFileSync(file, JSON.stringify({ casinoHouse: { main: { data: JSON.stringify(house) } }, casinoWallets: wallets, members }));
  console.log(`假快照：${Object.keys(wallets).length} 個錢包 → ${file}`);
}

// ---------- run：只准連模擬器 ----------
function emuOnly() {
  const host = String(process.env.FIRESTORE_EMULATOR_HOST || "");
  const local = h => /^(127\.0\.0\.1|localhost):\d+$/.test(String(h || ""));
  if (!local(host) || !local(process.env.FIREBASE_DATABASE_EMULATOR_HOST)) throw new Error("run 只准連本機的模擬器（FIRESTORE_EMULATOR_HOST、FIREBASE_DATABASE_EMULATOR_HOST 都要是 127.0.0.1:埠）");
  delete process.env.GOOGLE_APPLICATION_CREDENTIALS;
  Object.assign(process.env, { GCLOUD_PROJECT: PROJECT, FUNCTIONS_EMULATOR: "true", FIREBASE_CONFIG: JSON.stringify({ projectId: PROJECT, databaseURL: `https://${PROJECT}.firebaseio.com` }) });
}
// 時鐘：讓伺服器以為現在是 at（Date.now、new Date() 都跟著走）
const RealDate = Date;
let clockAt = 0;
class ShiftDate extends RealDate {
  constructor(...a) { if (a.length) super(...a); else super(clockAt); }
  static now() { return clockAt; }
}
function setClock(at) { clockAt = at; global.Date = ShiftDate; } // 停住：兩次跑要看到同壹刻
// 亂數固定：伺服器的 cryptoRng 走 node:crypto 的 randomInt，要在載入 core.js 以前換掉
let seed = 1;
function fixRandom() {
  const c = require("crypto"), next = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
  c.randomInt = (a, b) => (b === undefined ? Math.floor(next() * a) : a + Math.floor(next() * (b - a)));
  Math.random = next;
  require("module").syncBuiltinESMExports();
}
// 要比的：籌碼、槓桿部位、持股、掛單（部位的流水號不比）
function money(w) {
  const lev = (w.lev && w.lev.pos) || [], stk = w.stk || {};
  return { chips: w.chips, pos: lev.map(({ pid, ...p }) => p), own: stk.own || {}, orders: stk.orders || [] };
}
// 哪幾欄不一樣（只回欄名，不回值：值是錢包內容）
function changed(a, b, at = "", out = new Set()) {
  if (a && b && typeof a === "object" && typeof b === "object") for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) changed(a[k], b[k], at ? at + "." + k.replace(/^\d+$/, "[]") : k, out);
  else if (a !== b) out.add(at || "(整個)");
  return out;
}
// 伺服器自己印的字先收起來（可能有暱稱），最後遮過才印前幾行
function quiet() {
  const kept = [], orig = {};
  for (const k of ["log", "info", "warn", "error"]) { orig[k] = console[k]; console[k] = (...a) => kept.push(k + " " + a.map(x => (x instanceof Error ? x.message : typeof x === "string" ? x : typeof x === "object" && x ? "{物件}" : String(x))).join(" ")); }
  return { kept, restore: () => Object.assign(console, orig) };
}

async function run(file) {
  emuOnly();
  fixRandom();
  await import(pathToFileURL(path.join(ROOT, "functions", "options.js")).href); // 伺服器的 initializeApp（壹定要最先，跟正式環境壹樣）
  const snap = JSON.parse(fs.readFileSync(file, "utf8"));
  const { db, Timestamp } = await adminFirestore();
  const nicks = Object.values(snap.members || {}).map(m => String(m.nick || ""));
  // 放進模擬器（每跑壹次先清空，再放同壹份）
  let n = 0;
  const load = async () => {
    const res = await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: "DELETE" });
    if (!res.ok) throw new Error("模擬器清不掉：" + res.status);
    const bw = db.bulkWriter();
    n = 0;
    for (const [col, docs] of Object.entries(snap)) for (const [id, data] of Object.entries(docs)) { bw.set(db.doc(`${col}/${id}`), dec(data, Timestamp)); n++; }
    await bw.close();
  };
  await load();
  const parse = s => { try { return JSON.parse(s.data || "{}"); } catch (e) { return {}; } };
  const order = Object.entries(snap.casinoWallets || {}).map(([uid, d]) => ({ uid, chips: Number(parse(d).chips) || 0 })).sort((a, b) => b.chips - a.chips).map((x, i) => Object.assign(x, { no: i + 1 }));
  console.log(`放進模擬器：${n} 份文件，錢包 ${order.length} 個`);

  const core = await import(pathToFileURL(path.join(ROOT, "functions", "casino", "core.js")).href);
  const book = await import(pathToFileURL(path.join(ROOT, "functions", "shared", "casino", "book.js")).href);
  const bookNow = async () => {
    const h = parse((await db.doc("casinoHouse/main").get()).data() || {}), ws = (await db.collection("casinoWallets").get()).docs.map(d => parse(d.data()));
    return book.casBookSnap(ws, h, 0, null);
  };
  const { NUM } = await import(pathToFileURL(path.join(ROOT, "functions", "shared", "core", "config.js")).href);
  const t0 = RealDate.now(), rounds = [{ name: "現在", at: t0 }, { name: "隔天 05:10（換日）", at: nextMorning(t0) }];
  let bad = 0;
  // 跑壹次：回每個錢包跑完兩輪後的籌碼、部位、掛單
  const pass = async (packed, label) => {
    NUM.casino.stock.packHouse = packed; seed = 1;
    await load();
    console.log(`\n—— ${label} ——`);
    try { for (const r of rounds) {
    setClock(r.at);
    const before = await bookNow(), fails = [], q = quiet();
    try { for (const w of order) {
      const me = { uid: w.uid, nick: String((snap.members && snap.members[w.uid] && snap.members[w.uid].nick) || "") };
      try {
        const res = await core.playCore(me, null, {}, ctx => core.shape(ctx));
        if (!res || res.ok === false) fails.push(`#${w.no} 回答失敗：${mask(res && res.reason, nicks).slice(0, 120)}`);
        else { const b = [...badNumbers(res)]; if (b.length) fails.push(`#${w.no} 回答有 NaN／Infinity：${b.slice(0, 6).join("、")}${b.length > 6 ? ` 等 ${b.length} 處` : ""}`); }
      } catch (e) {
        const at = String(e && e.stack || "").split("\n").find(l => /functions[\\/]/.test(l)) || "";
        fails.push(`#${w.no} 丟出錯誤：${mask(e && e.message, nicks).slice(0, 160)}${at ? "（" + at.trim().replace(/^at /, "").replace(/.*?(functions[\\/])/, "$1").slice(0, 100) + "）" : ""}`);
      }
    } } finally { q.restore(); }
    const after = await bookNow(), gap = book.casBookGap(after, book.casBookOpening(before));
    const day = new RealDate(r.at + 8 * 3600000).toISOString().slice(0, 16).split("T").join(" ");
    console.log(`\n${r.name}（台灣 ${day}）：通過 ${order.length - fails.length}、沒過 ${fails.length}；全館的錢跑前跑後差 ${gap.toLocaleString("en-US")}${gap ? "（應該是 0）" : ""}`);
    fails.forEach(f => console.log("  " + f));
    const loud = q.kept.filter(l => /^(warn|error)/.test(l));
    if (loud.length) { console.log(`  伺服器印了 ${loud.length} 行警告或錯誤（遮過，前 5 行的開頭）：`); loud.slice(0, 5).forEach(l => console.log("    " + mask(l, nicks).slice(0, 80))); }
    bad += fails.length + (gap ? 1 : 0);
    } } finally { global.Date = RealDate; }
    const ws = await db.collection("casinoWallets").get();
    return Object.fromEntries(ws.docs.map(d => [d.id, money(parse(d.data()))]));
  };
  const fat = await pass(false, "莊家照原樣存"), packed = await pass(true, "每分鐘價打包存");
  const inZip = /"serZ"|"pastZ"|\\"serZ|\\"pastZ/.test(((await db.doc("casinoHouse/main").get()).data() || {}).data || "");
  console.log(`打包那次，莊家裡${inZip ? "有" : "沒有"}打包的每分鐘價${inZip ? "" : "（資料裡沒有行情就沒得打包，這次的比對不算數）"}`);
  const differ = x => order.map(w => ({ w, keys: [...changed(fat[w.uid], x[w.uid])] })).filter(d => d.keys.length);
  let diffs = differ(packed);
  if (diffs.length) { // 先確認不是兩次跑本來就會不壹樣：原樣再跑壹次，扣掉它也不壹樣的欄
    const again = differ(await pass(false, "原樣再跑壹次（對照）"));
    const noise = new Map(again.map(d => [d.w.uid, new Set(d.keys)]));
    if (again.length) console.log(`對照：原樣跑兩次就有 ${again.length} 個錢包不壹樣`);
    diffs = diffs.map(d => ({ w: d.w, keys: d.keys.filter(k => !(noise.get(d.w.uid) || new Set()).has(k)) })).filter(d => d.keys.length);
  }
  console.log(`\n打包跟原樣逐個錢包比籌碼、部位、掛單：${diffs.length ? `${diffs.length} 個不壹樣` : "全部壹樣"}`);
  diffs.slice(0, 20).forEach(d => console.log(`  #${d.w.no}：${d.keys.slice(0, 6).join("、")}`));
  bad += diffs.length;
  NUM.casino.stock.packHouse = true; // 莊家大小看打包後的
  const big = Buffer.byteLength((await db.doc("casinoHouse/main").get()).data()?.data || "");
  console.log(`\n莊家文件跑完後 ${(big / 1024).toFixed(1)} KB（上限 1024 KB）`);
  console.log(bad ? `\n✗ 有 ${bad} 個問題` : "\n✓ 真資料跑過，沒有問題");
  return bad ? 1 : 0;
}

// ---------- exec：開模擬器、跑 run（不帶金鑰）----------
function exec(file) {
  const { spawnSync } = require("../dev/child.cjs");
  const { javaEnv } = require("../dev/emu/emu_lib.cjs");
  const env = javaEnv();
  delete env.GOOGLE_APPLICATION_CREDENTIALS;
  env.NODE_OPTIONS = [env.NODE_OPTIONS, "--no-experimental-require-module"].filter(Boolean).join(" ");
  require("../release/copy_shared.cjs");
  const cfg = path.join(os.tmpdir(), `pepe_real_check_${process.pid}.json`);
  fs.writeFileSync(cfg, JSON.stringify({ emulators: { firestore: { port: PORTS.fs, websocketPort: PORTS.fs + 1 }, database: { port: PORTS.rtdb }, ui: { enabled: false } } }));
  const bin = path.join(ROOT, "node_modules", "firebase-tools", "lib", "bin", "firebase.js");
  const inner = `"${process.execPath}" "${__filename}" run "${path.resolve(file)}"`;
  const r = spawnSync(process.execPath, [bin, "--config", cfg, "emulators:exec", "--only", "firestore,database", "--project", PROJECT, inner], { cwd: ROOT, env, stdio: "inherit" });
  fs.rmSync(cfg, { force: true });
  return r.status == null ? 1 : r.status;
}

module.exports = { pullFrom, enc, dec, badNumbers, mask, nextMorning, WHOLE, LATEST, MEMBER_KEEP };
if (require.main === module) {
  const [cmd, file] = process.argv.slice(2);
  const go = { pull, fake, run, exec: async f => exec(f) }[cmd];
  if (!go || !file) { console.error("用法：node tools/check/real_check.cjs exec|pull|run|fake <檔>"); process.exit(2); }
  Promise.resolve(go(file)).then(code => process.exit(typeof code === "number" ? code : 0), e => { console.error("✗ " + mask(e && e.message)); process.exit(1); });
}
