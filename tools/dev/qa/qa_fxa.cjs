// QA：外資帳戶（決定 0177、docs/規劃/經濟/外資帳戶規劃.md）的搬家實測。先用現在的規則（開關關著）建「搬家前」的帳號，記基準，
//  打開開關讓每個錢包被碰一次，再照規劃第六節逐條驗。只連 127.0.0.1 的模擬器（要先 npm run local）。
//   npm run qa:fxa -- --set 7 seed                建舊帳號（美股現股、零碎股、限價買賣單、槓桿、帶單和跟單、欠錢的人、館方投資），接著記基準
//   npm run qa:fxa -- --set 7 book --save         重記基準（全館籌碼、股數、掛單、槓桿、美股匯率）
//   npm run qa:fxa -- --set 7 migrate             在這個行程裡打開 NUM.casino.fxa.on，把每位碰一次（模擬器的 Functions 照舊是關著的）
//   npm run qa:fxa -- --set 7 check               照基準逐條驗；還沒搬、缺欄位會直接說（沒過就 exit 1）
//   npm run qa:fxa -- --set 7 run                 seed → migrate → check 一次做完
//   --at "2026-12-07 23:00"                       seed 用的假時間（台北，要是美股開盤的時段）；不給就挑下一個平日 23:00
// 欄位名字是數值平衡 12-05 定案的；實作改了，只改下面的 FIELDS。基準存在系統暫存資料夾 pepe_qa_fxa_{set}.json。
const fs = require("fs"), os = require("os"), path = require("path"), { pathToFileURL } = require("url");

const ROOT = path.join(__dirname, "..", "..", "..");
const USERS = ["搬股", "搬帶", "搬跟", "搬欠"];
const FRAC = 10000; // 零碎股的單位（決定 0160）

// 搬家之後的欄位（數值平衡 12-05 定案）：旗標 w.fxa.mig ＝ 搬家那天；美股成本 w.stk.cost 改記美分（帶單、跟單帳戶照舊籌碼）；鎖住的外幣 w.fxa.hold（含美金付的美股掛單）、
//  鎖住的籌碼 w.fxa.holdTwd；美金美股槓桿 cur:"USD"、保證金美分；舊單沒有 cur、legacy:true、cv ＝ 搬家匯率、保證金籌碼；house.stk.px 的美股是美元兩位小數
const FIELDS = {
  fxa: w => w.fxa || null,
  done: w => !!(w.fxa && typeof w.fxa.mig === "string" && w.fxa.mig), // 搬過的旗標（日期字串）
  usCost: (s, id) => (s.stk && s.stk.cost ? s.stk.cost[id] : undefined), // 自己錢包：美金成本（美分）
  walletCur: (w, cur) => num(w.fxa && w.fxa.bal && w.fxa.bal[cur]), // 可用的外幣（最小單位）
  walletLocked: (w, cur) => num(w.fxa && w.fxa.hold && w.fxa.hold[cur]), // 鎖住的（排隊、換匯掛單、美金付的美股掛單）
  walletMargin: (w, cur) => (cur === "USD" ? ((w.lev && w.lev.pos) || []).filter(p => p.cur === "USD").reduce((a, p) => a + num(p.margin), 0) : 0), // 美金保證金
  led: (house, cur) => { const L = house.fxa && house.fxa.led && house.fxa.led[cur]; return L ? Object.values(L).reduce((a, v) => a + num(v), 0) : null; }, // 外幣帳：各來源加起來
};
const num = v => (Number.isFinite(+v) ? +v : 0);
const clone = o => JSON.parse(JSON.stringify(o));
const fmt = n => Number(n).toLocaleString("en-US");

// 一個錢包（或小錢包）裡跟美股有關的東西
function acct(s, usIds) {
  const stk = s.stk || {}, shares = {}, cost = {};
  for (const id of usIds) {
    const units = num(stk.own && stk.own[id]) * FRAC + num(stk.frac && stk.frac[id]);
    if (units > 0) { shares[id] = units; cost[id] = num(stk.cost && stk.cost[id]); }
  }
  const orders = (stk.orders || []).filter(o => usIds.includes(o.id)).map(o => ({ no: o.no, kind: o.kind, id: o.id, n: o.n, hold: num(o.hold) }));
  const lev = ((s.lev && s.lev.pos) || []).filter(p => usIds.includes(p.id)).map(p => ({ no: p.no, id: p.id, side: p.side, hold: !!p.hold, qty: p.qty, margin: p.margin, entry: p.entry, cur: p.cur || null, legacy: p.legacy === true, cv: p.cv || null, stop: p.stop || null, take: p.take || null }));
  return { chips: num(s.chips), shares, cost, orders, lev };
}
// 全部要比的東西。wallets：{ 暱稱: 錢包 }
function snapshot(G, wallets, house) {
  const usIds = G.US_IDS, H = house.stk || {}, out = { rate: num(H.fx) > 0 ? num(H.fx) : G.NUM.casino.stock.peg.us, px: {}, wallets: {}, inv: {} };
  for (const id of usIds) out.px[id] = num(H.px && H.px[id]);
  for (const [nick, w] of Object.entries(wallets)) {
    const subs = {};
    if (w.cp && w.cp.lead) subs["帶單帳戶"] = acct(w.cp.lead, usIds);
    for (const s of Object.values((w.cp && w.cp.f) || {})) subs["跟 " + s.nick] = acct(s, usIds);
    out.wallets[nick] = Object.assign(acct(w, usIds), { subs, raw: w });
  }
  for (const [k, P] of Object.entries((house.inv && house.inv.pool) || {})) {
    const own = {}, cost = {};
    for (const id of usIds) if (num(P.own && P.own[id]) > 0) { own[id] = P.own[id]; cost[id] = num(P.cost && P.cost[id]); }
    out.inv[k] = { own, cost };
  }
  return out;
}
// 缺什麼東西：搬家前要有的情境沒建出來，檢查就是空的
function coverage(base) {
  const all = Object.values(base.wallets), subs = all.flatMap(w => Object.entries(w.subs));
  const need = [
    ["美股現股", all.some(w => Object.keys(w.shares).length)], ["美股零碎股", all.some(w => Object.values(w.shares).some(u => u % FRAC))],
    ["美股限價買單（鎖籌碼）", all.some(w => w.orders.some(o => o.kind === "buy" && o.hold > 0))], ["美股限價賣單", all.some(w => w.orders.some(o => o.kind !== "buy"))],
    ["美股槓桿做多", all.some(w => w.lev.some(p => p.side === "long"))], ["美股槓桿放空", all.some(w => w.lev.some(p => p.side === "short"))], ["美股留倉", all.some(w => w.lev.some(p => p.hold))],
    ["帶單帳戶裡的美股", subs.some(([k, s]) => k === "帶單帳戶" && Object.keys(s.shares).length + s.lev.length)], ["跟單帳戶裡的美股", subs.some(([k, s]) => k.startsWith("跟 ") && Object.keys(s.shares).length + s.lev.length)],
    ["欠錢的人", all.some(w => w.chips < 0)], ["館方投資的美股", Object.values(base.inv).some(P => Object.keys(P.own).length)],
  ];
  return need.filter(x => !x[1]).map(x => x[0]);
}
// 照基準逐條驗。now：搬完的 snapshot；extra：{ gap casBookGap, house 莊家文件, blocked { 暱稱: bankHall.fxa.blocked }, again 再碰一次之後的 snapshot, gapBefore }
//  回 [{ ok, rule, who, msg }]
function checkMigration(base, now, extra) {
  const out = [], add = (ok, rule, who, msg) => out.push({ ok: !!ok, rule, who, msg });
  const near = (a, b, tol) => Math.abs(a - b) <= tol;
  const cents = v => v / base.rate * 100; // 籌碼 → 美分
  const nicks = Object.keys(base.wallets);
  const moved = nicks.filter(n => now.wallets[n] && FIELDS.done(now.wallets[n].raw));
  if (!moved.length) { add(false, "搬家", "全部", "還沒搬：沒有任何錢包有搬過的旗標（w.fxa.mig）。下面的規則都沒驗"); return out; }
  add(extra.gap === 0, "籌碼總帳", "全館", `casBookGap ＝ ${extra.gap}`);
  const one = (who, a, b, own) => {
    const refund = a.orders.reduce((s, o) => s + o.hold, 0);
    add(b.chips === a.chips + refund, "籌碼不動", who, `籌碼 ${fmt(a.chips)} → ${fmt(b.chips)}（掛單退 ${fmt(refund)}）`);
    add(!b.orders.length, "美股掛單全取消", who, b.orders.length ? `還掛著 ${b.orders.map(o => "#" + o.no).join("、")}` : `原本 ${a.orders.length} 張`);
    const ids = new Set(Object.keys(a.shares).concat(Object.keys(b.shares)));
    const diff = [...ids].filter(id => a.shares[id] !== b.shares[id]);
    add(!diff.length, "股數不變", who, diff.length ? diff.map(id => `${id} ${num(a.shares[id]) / FRAC} → ${num(b.shares[id]) / FRAC}`).join("、") : `${ids.size} 支`);
    for (const id of Object.keys(a.shares)) {
      const got = FIELDS.usCost(b.raw || {}, id) ?? b.cost[id];
      if (own) add(got != null && near(got, cents(a.cost[id]), 1), "成本換成美金", who, `${id} 籌碼成本 ${fmt(a.cost[id])} ÷ ${base.rate} → 應該約 ${Math.floor(cents(a.cost[id]))} 美分，實際 ${got == null ? "沒有" : got}`);
      else add(near(num(b.cost[id]), a.cost[id], 0), "帳戶成本留籌碼", who, `${id} ${fmt(a.cost[id])} → ${fmt(num(b.cost[id]))}`);
    }
    add(a.lev.length === b.lev.length, "舊槓桿還在", who, `${a.lev.length} → ${b.lev.length} 筆`);
    for (const p of a.lev) {
      const q = b.lev.find(x => x.no === p.no);
      if (!q) { add(false, "舊槓桿還在", who, `#${p.no} 不見了`); continue; }
      add(q.margin === p.margin && q.qty === p.qty, "舊槓桿保證金留籌碼", who, `#${p.no} 保證金 ${fmt(p.margin)} → ${fmt(q.margin)}、股數 ${p.qty} → ${q.qty}`);
      add(q.legacy && !q.cur && near(num(q.cv), base.rate, 1e-6), "舊槓桿標成舊單", who, `#${p.no} legacy ${q.legacy}、cur ${q.cur || "（沒有）"}、cv ${q.cv}（要 ${base.rate}）`);
      for (const k of ["entry", "stop", "take"]) {
        if (p[k] == null) continue;
        const want = p[k] / base.rate; // 價換成美金（元）或美分都收：看哪一個單位
        add(q[k] != null && near(q[k], want, 0.015), "舊槓桿價換成美金", who, `#${p.no} ${k} ${p[k]} → ${q[k]}（應該約 ${want.toFixed(2)} 美元）`);
      }
    }
  };
  for (const nick of nicks) {
    const a = base.wallets[nick], b = now.wallets[nick];
    if (!b) { add(false, "錢包還在", nick, "找不到錢包"); continue; }
    add(FIELDS.fxa(b.raw) && FIELDS.done(b.raw), "有 w.fxa 和搬過的旗標", nick, FIELDS.fxa(b.raw) ? (FIELDS.done(b.raw) ? "有" : "有 w.fxa、沒有 mig") : "沒有 w.fxa（還沒搬）");
    one(nick, a, b, true);
    for (const [k, s] of Object.entries(a.subs)) {
      if (!b.subs[k]) { add(false, "跟單／帶單帳戶還在", nick, k + " 不見了"); continue; }
      one(`${nick}的${k}`, s, b.subs[k], false);
    }
    if (a.chips < 0) add(typeof (extra.blocked || {})[nick] === "string", "欠錢不能換外幣", nick, `bankHall.fxa.blocked ＝ ${JSON.stringify((extra.blocked || {})[nick])}`);
  }
  for (const [id, px] of Object.entries(base.px)) {
    if (!px) continue;
    if (!near(now.px[id], px / base.rate, 0.015)) add(false, "美股價換成美金", "莊家", `${id} ${px} → ${now.px[id]}（應該約 ${(px / base.rate).toFixed(2)} 美元）`);
  }
  if (!out.some(r => r.rule === "美股價換成美金")) add(true, "美股價換成美金", "莊家", `${Object.keys(base.px).length} 支`);
  for (const [k, P] of Object.entries(base.inv)) {
    const Q = now.inv[k] || { own: {}, cost: {} };
    const same = Object.keys(P.own).every(id => Q.own[id] === P.own[id] && Q.cost[id] === P.cost[id]);
    add(same, "館方投資照舊籌碼記", "莊家 " + k, `股數、成本${same ? "沒動" : "變了：" + JSON.stringify(Q)}`);
  }
  for (const cur of ["USD", "JPY", "EUR"]) {
    const led = FIELDS.led(extra.house, cur), sum = nicks.reduce((s, n) => { const w = now.wallets[n] && now.wallets[n].raw; return w ? s + FIELDS.walletCur(w, cur) + FIELDS.walletLocked(w, cur) + FIELDS.walletMargin(w, cur) : s; }, 0);
    if (led == null) add(sum === 0, "外幣帳對得上", cur, `沒有 house.fxa.led.${cur}；錢包合計 ${fmt(sum)}`);
    else add(led === sum, "外幣帳對得上", cur, `帳本 ${fmt(led)}、錢包合計 ${fmt(sum)}（最小單位）`);
  }
  if (extra.again) {
    const pick = s => JSON.stringify(Object.entries(s.wallets).map(([n, w]) => [n, w.chips, w.shares, w.cost, w.lev, w.raw.fxa && w.raw.fxa.bal, Object.values(w.subs).map(x => [x.chips, x.shares, x.cost, x.lev])]));
    const same = pick(now) === pick(extra.again) && JSON.stringify(now.px) === JSON.stringify(extra.again.px);
    add(same, "不會搬第二次", "全部", same ? "再碰一次沒有變" : "再碰一次之後數字變了");
  }
  return out;
}
// 下一個平日 23:00（台北）：美股盤中。假日不管（模擬器的行情是假的）
function nextUsTime(now) {
  for (let k = 0; k < 8; k++) {
    const d = new Date(now + 8 * 3600000 + k * 86400000).toISOString().slice(0, 10), t = Date.parse(d + "T23:00:00+08:00"), wd = new Date(d + "T00:00:00Z").getUTCDay();
    if (t > now && wd >= 1 && wd <= 5) return `${d} 23:00`;
  }
  throw new Error("找不到平日");
}

// ---------- 跟模擬器講話 ----------
const bookFile = set => path.join(os.tmpdir(), `pepe_qa_fxa_${set}.json`);
const load_ = f => { if (!fs.existsSync(f)) throw new Error("還沒有基準：先 seed 或 book --save"); return JSON.parse(fs.readFileSync(f, "utf8")); };
async function read(q) {
  const house = JSON.parse((await q.db.doc("casinoHouse/main").get()).data().data), wallets = {};
  for (const nick of USERS) wallets[nick] = await q.wallet(nick);
  return { house, wallets };
}
async function gapNow(q, house) {
  const all = (await q.db.collection("casinoWallets").get()).docs.map(d => JSON.parse(d.data().data));
  return q.G.casBookGap(q.G.casBookSnap(all, house, 0, q.G.taipeiDay(Date.now())), 0);
}
async function book(q, set, at) {
  const { house, wallets } = await read(q), base = snapshot(q.G, wallets, house);
  Object.assign(base, { at, total: await gapNow(q, house) });
  fs.writeFileSync(bookFile(set), JSON.stringify(base));
  const miss = coverage(base);
  console.log(`基準記好了：全館籌碼 ${fmt(base.total)}、美股匯率 ${base.rate}、${Object.keys(base.wallets).length} 位。${miss.length ? "沒建到的情境：" + miss.join("、") : "要驗的情境都建到了"}`);
  for (const [nick, w] of Object.entries(base.wallets)) console.log(`  ${nick} 籌碼 ${fmt(w.chips)}・美股 ${Object.entries(w.shares).map(([id, u]) => `${id} ${u / FRAC}`).join("、") || "—"}・掛單 ${w.orders.length}・槓桿 ${w.lev.length}${Object.entries(w.subs).map(([k, s]) => `・${k}（${Object.keys(s.shares).length} 支、槓桿 ${s.lev.length}）`).join("")}`);
  return { base, miss };
}
async function seed(q, set, at) {
  await q.users(USERS.join(","), { chips: 200000000 });
  for (const n of USERS) await q.patch(n, { "lev.cr.pts": 50 });
  q.clock(at);
  const us = async rels => { await q.market(rels); await q.db.doc("stocksUs/latest").update({ fx: 32.6 }); }; // 今天的匯率（搬家要用它）
  const step = min => { q.clock(min); };
  const ok = (r, what) => { if (!r || r.ok === false || r.error) throw new Error(`建不出來（${what}）：${r && (r.reason || (r.error && r.error.message))}`); return r; };
  await us({});
  for (const n of USERS) await q.casino(n, { act: "bankHall" });
  const stock = (who, d) => q.casino(who, Object.assign({ act: "stock" }, d));
  // 現股：整股兩支、照金額買（零碎股）一支
  ok(await stock("搬股", { op: "buy", id: "greeneye", n: 120 }), "現股");
  ok(await stock("搬股", { op: "buy", id: "redclaw", n: 40 }), "現股");
  ok(await stock("搬股", { op: "buyAmt", id: "silverapple", amt: 255555 }), "零碎股");
  ok(await stock("搬欠", { op: "buy", id: "greeneye", n: 10 }), "欠錢的人的現股");
  step(2); await us({ greeneye: 1.06, redclaw: 0.93 }); await q.casino("搬股", { act: "bankHall" }); // 一支賺、一支賠
  // 限價買單（鎖籌碼）、限價賣單（鎖股數）
  ok(await stock("搬股", { op: "order", kind: "buy", id: "flashcar", n: 30, px: 9000 }), "限價買單");
  ok(await stock("搬股", { op: "order", kind: "sell", id: "greeneye", n: 20, px: 20000 }), "限價賣單");
  // 槓桿：當沖做多、放空、留倉（帶停損停利）
  ok(await stock("搬股", { op: "open", id: "squarewin", side: "long", lev: 3, qty: 60, stopPct: 5, takePct: 8 }), "槓桿做多");
  ok(await stock("搬股", { op: "open", id: "redclaw", side: "short", lev: 2, qty: 30 }), "放空");
  ok(await stock("搬股", { op: "open", id: "nightindex", side: "long", lev: 2, qty: 50, hold: true, stopPct: 10 }), "留倉");
  // 帶單、跟單
  ok(await q.copy("搬帶", { op: "leadPut", amt: 20000000 }), "撥進帶單帳戶");
  ok(await q.copy("搬帶", { op: "leadSet", on: true }), "打開帶單");
  ok(await q.copy("搬跟", { op: "follow", uid: await q.uid("搬帶"), amt: 5000000, stop: 0 }), "跟單");
  ok(await q.copy("搬帶", { op: "trade", act2: "buy", id: "greeneye", n: 300 }), "帶單帳戶買美股");
  ok(await q.copy("搬帶", { op: "trade", act2: "open", id: "silverapple", side: "long", lev: 2, margin: 2000000, hold: true }), "帶單帳戶開美股槓桿");
  step(1); await us({ greeneye: 1.06, redclaw: 0.93 }); await q.copyRun(true); step(1); await q.copyRun(true);
  // 欠錢的人
  await q.patch("搬欠", { chips: -50000 });
  // 館方投資兩個池子放美股
  const ref = q.db.doc("casinoHouse/main"), house = JSON.parse((await ref.get()).data().data);
  q.G.casInvestFix(house);
  for (const k of ["house", "budget"]) { house.inv.pool[k].own.greeneye = 100; house.inv.pool[k].cost.greeneye = 1000000; }
  house.inv.day = q.G.taipeiDay(Date.now()); // 今天已經跑過投資：碰錢包不會再買賣
  await ref.update({ data: JSON.stringify(house) });
}
// 打開開關（只在這個行程）把每位碰一次
async function touch(q) {
  const cfg = await import(pathToFileURL(path.join(ROOT, "functions", "shared", "core", "config.js")).href);
  if (!cfg.NUM.casino.fxa) throw new Error("functions/shared 裡沒有 NUM.casino.fxa：重開模擬器（npm run local -- --set N --restart）");
  cfg.NUM.casino.fxa.on = true;
  const blocked = {};
  for (const n of USERS) { const r = await q.casino(n, { act: "bankHall" }), h = r && (r.bankHall || r); blocked[n] = h && h.fxa ? h.fxa.blocked : undefined; }
  return blocked;
}
async function migrate(q, set) {
  const base = load_(bookFile(set));
  q.clock(base.at); q.clock(5);
  base.blocked = await touch(q);
  fs.writeFileSync(bookFile(set), JSON.stringify(base));
}
async function check(q, set) {
  const base = load_(bookFile(set));
  q.clock(base.at); q.clock(6);
  const a = await read(q), now = snapshot(q.G, a.wallets, a.house);
  const extra = { house: a.house, blocked: base.blocked, gap: await gapNow(q, a.house) - base.total };
  if (USERS.some(n => FIELDS.done(a.wallets[n]))) { q.clock(1); await touch(q); const b = await read(q); extra.again = snapshot(q.G, b.wallets, b.house); }
  console.log(`跟基準比 casBookGap ＝ ${extra.gap}`);
  const rows = checkMigration(base, now, extra), bad = rows.filter(r => !r.ok);
  for (const r of rows) console.log(`${r.ok ? "✓" : "✗"} ${r.rule}｜${r.who}｜${r.msg}`);
  const miss = coverage(base);
  if (miss.length) console.log("沒建到、等於沒驗的情境：" + miss.join("、"));
  console.log(bad.length || miss.length ? `沒過：${bad.length} 條不對、${miss.length} 種情境沒建到` : `全部過了（${rows.length} 條）`);
  return !bad.length && !miss.length;
}
async function main() {
  const argv = process.argv.slice(2), take = (k, hasValue) => { const i = argv.indexOf(`--${k}`); if (i < 0) return null; const v = argv.splice(i, hasValue ? 2 : 1); return hasValue ? v[1] : true; };
  const set = Number(take("set", true) || 6), save = !!take("save"), at = take("at", true) || nextUsTime(Date.now());
  const [cmd] = argv;
  if (!["seed", "book", "migrate", "check", "run"].includes(cmd)) throw new Error("用法看檔案開頭：seed、book --save、migrate、check、run");
  const { makeQa } = require("./qa_run.cjs"), q = await makeQa(set);
  let pass = true;
  if (cmd === "seed" || cmd === "run") { await seed(q, set, at); const r = await book(q, set, new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 16).split("T").join(" ")); pass = !r.miss.length; }
  if (cmd === "book") { if (!save) throw new Error("book 要加 --save（比對用 check）"); const old = load_(bookFile(set)); q.clock(old.at); await book(q, set, old.at); }
  if (cmd === "migrate" || cmd === "run") await migrate(q, set);
  if (cmd === "check" || cmd === "run") pass = await check(q, set);
  process.exit(pass ? 0 : 1);
}
if (require.main === module) main().catch(e => { console.error("✗", e.stack || e.message); process.exit(1); });
module.exports = { acct, snapshot, coverage, checkMigration, nextUsTime, FIELDS, USERS };
