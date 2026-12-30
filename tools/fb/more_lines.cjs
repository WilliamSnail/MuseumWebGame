// ================================================================
//  只讀動作多印的幾樣（12-24）：每一行怎麼寫都在這裡，純函式，不連 Firebase（測試 test/tools/fb_task.test.cjs）。
//  只印數字、代號、人數：不印名字、uid，也不印是哪一幅畫（repo 公開，Actions 的紀錄別人看得到）。
//
//  chunk(v, n)        很長的 { 代號: 數字 } 印成好幾行，每行 n 個，後面的才不會被截掉（stock-status：每一支美股）
//  quietLines(h)      house-ledger：外匯沒有新報價、照最後匯率成交了多少（莊家 act.fxaQuiet、fxaQuietN，shared/stock/fxa.js）
//  auctionLines(d, h) house-ledger：畫廊拍賣現在開幾場、最近收過幾場、有沒有人喊過（d ＝ casinoAuction/main，shared/casino/auction.js）
//  artDayLines(b, a)  house-ledger：最近 7 天畫的買賣幾幅（b ＝ 館藏名冊 casinoArtBook/main，a ＝ casinoAuction/main）。只印幅數和合計金額
//  econCardLines(h)   econ-status：拚經濟今天每張卡（ecd）、推世界市場多少（ecp）、今天的政策（pol）、這週（ecw）（shared/casino/econ_card.js）
// ================================================================
const box = v => (v && typeof v === "object" && !Array.isArray(v) ? v : {}), arr = v => (Array.isArray(v) ? v : []);
const nz = v => (Number.isFinite(+v) ? Math.floor(+v) : 0), fmt = n => nz(n).toLocaleString("en-US");

function chunk(v, n = 8) {
  const val = x => (x && typeof x === "object" ? JSON.stringify(x) : String(x)), list = Array.isArray(v) ? v.map(val) : Object.entries(box(v)).map(([k, x]) => k + " " + val(x));
  if (!list.length) return ["    （沒有）"];
  const out = []; for (let i = 0; i < list.length; i += n) out.push("    " + list.slice(i, i + n).join("　"));
  return out;
}

const quietLines = h => { const a = box(box(h).act); return [`外匯沒有新報價、照最後匯率成交的（累計）：${fmt(a.fxaQuietN)} 筆，共 ${fmt(a.fxaQuiet)} 籌碼（fxaQuiet）`]; };

// 館友的畫每場壹行：稀有度、收的日期、結果；開著的多印底價是上架時現價的幾成、旅客和館友各喊幾口。不印畫名、畫的編號、誰
const AUC_TIER = ["尋常", "少見", "珍藏", "孤品"]; // 跟 NUM.art.tiers 同順序
const twDay = ms => new Date(ms + 8 * 3600000).toISOString().slice(0, 10);
function playerLotLines(open, done) {
  const tier = a => AUC_TIER[nz(a.tier)] || "?", out = [];
  for (const a of done.filter(x => x.kind === "player")) out.push(`    收過：${twDay(nz(a.closedAt))}　${tier(a)}　${a.price == null ? "沒賣掉" : a.buyer ? "旅客買走" : "館友買走"}`);
  for (const a of open.filter(x => x.kind === "player")) {
    const cry = arr(a.hist).map(box), npc = cry.filter(x => x.npc).length, pct = nz(a.ref) ? Math.round(nz(a.reserve) / nz(a.ref) * 100) + "%" : "不知道";
    out.push(`    開著：${a.opens || "?"} 開、${twDay(nz(a.base || a.closeAt))} 收　${tier(a)}　${a.pub === true ? "公開" : "封閉"}　底價是上架時現價的 ${pct}　旅客喊 ${npc} 口、館友喊 ${cry.length - npc} 口`);
  }
  return out.length ? ["  館友的畫逐場（收過的沒有記底價和喊過幾口；上架不到 12-24 的是舊的封閉場）：", ...out] : [];
}
// 有名字的旅客（kind 是 visitor）每位壹行：名字｜存款｜寬裕程度，多到少；補過存款的接著寫累計補了多少／名單上該補多少。
// 翊文 12-25：旅客的數字可以印。只印旅客；館友的錢包不印。遊戲畫面照舊只給詞（決定 0096）
function topupLines(h, npcs, band, bal) {
  const top = box(box(box(h).npcw).top), list = arr(npcs).filter(n => n && n.kind === "visitor").map(n => ({ n, money: band(n.id) ? nz(bal(n.id)) : null }));
  if (!list.length) return ["旅客的存款：名單上沒有旅客"];
  list.sort((x, y) => (y.money ?? -1) - (x.money ?? -1));
  return ["旅客的存款（名字｜存款｜寬裕程度｜累計補／名單上該補）：", ...list.map(({ n, money }) => {
    const got = nz(top[n.id]), want = nz(n.budget && n.budget.topup);
    return `  ${n.name}｜${money == null ? "還沒有錢包" : `${fmt(money)}｜${band(n.id)}`}${got || want ? `｜補 ${fmt(got)}／${fmt(want)}` : ""}`;
  })];
}
function auctionLines(d, h, now = Date.now()) {
  const open = arr(box(d).open).map(box), done = arr(box(d).done).map(box), pub = open.filter(a => a.pub === true), KIND = { house: "館方", npc: "旅客", player: "館友" };
  const by = l => Object.entries(KIND).map(([k, t]) => [t, l.filter(a => a.kind === k).length]).filter(x => x[1]).map(([t, n]) => `${t} ${n}`).join("、");
  const top = a => box(a.top), cry = pub.flatMap(a => arr(a.hist).map(box)), who = new Set(cry.filter(x => x.u).map(x => x.u)).size;
  const out = [`畫廊拍賣：開著 ${open.length} 場（公開喊價 ${pub.length} 場${pub.length ? "：" + by(pub) : ""}）`];
  if (pub.length) out.push(`  開著的公開場：有人喊過 ${pub.filter(a => arr(a.hist).length || a.top).length} 場；現在最高是館友 ${pub.filter(a => top(a).u).length} 場、旅客 ${pub.filter(a => top(a).npc).length} 場；館友喊了 ${cry.filter(x => x.u).length} 口（${who} 位）、旅客 ${cry.filter(x => x.npc).length} 口`);
  if (done.length) {
    const sold = done.filter(x => x.price != null), npc = sold.filter(x => x.buyer), at = done.map(x => nz(x.closedAt)).filter(x => x > 0), old = at.length ? Math.floor((now - Math.min(...at)) / 86400000) : 0;
    out.push(`  收過的（只留最近 ${done.length} 場，最舊的是 ${old} 天前；${by(done)}）：館友買到 ${sold.length - npc.length} 場、旅客買到 ${npc.length} 場、沒有人喊 ${done.length - sold.length} 場`);
    out.push("  看不出來的：收過的場有沒有館友喊過、後來輸給旅客；館方的畫那場是公開喊價還是以前的封閉場");
  } else out.push("  收過的：還沒有");
  out.push(...playerLotLines(open, done));
  out.push(`  拍出去的累計：${fmt(box(box(h).act).artAuction)} 幅（含以前的封閉場）`);
  return out;
}

// 畫的買賣分日（館藏名冊每幅的經過 h：{ d, how, amt }，shared/casino/art_book.js）。
//   架上和拍賣名冊分不出來，看拍賣文件收過的場（只留最近 keep 場）：那一天的場都還在，架上＝旅客合計－拍賣；不在了就只寫合計，不猜。
//   旅客賣出也看拍賣文件（旅客的畫那一場有成交）。日子照早上五點換日
const gameDay = ms => new Date(ms + 3 * 3600000).toISOString().slice(0, 10);
const ART_KEEP = 12; // 名冊每幅留幾筆（art_book.js 的 ABK_KEEP）
function artDayLines(book, auc, keep, now = Date.now(), days = 7) {
  const hs = Object.values(box(box(book).works)).flatMap(w => arr(box(w).h).map(box)), done = arr(box(auc).done).map(box);
  const at = done.map(x => nz(x.closedAt)).filter(x => x > 0), oldest = at.length ? gameDay(Math.min(...at)) : null;
  const zero = () => ({ n: 0, amt: 0 }), add = (t, amt) => { t.n++; t.amt += nz(amt); }, money = t => `${t.n} 幅（${fmt(t.amt)}）`;
  const row = (day, total) => {
    const hit = d => (total ? total.includes(d) : d === day), s = { npc: zero(), ret: zero(), buy: zero(), sell: zero(), won: zero(), lot: zero(), out: zero() };
    for (const e of hs) if (hit(e.d)) { const k = { npc: "npc", return: "ret", buy: "buy", sell: "sell", auction: "won" }[e.how]; if (k) add(s[k], e.amt); }
    for (const x of done) if (x.price != null && hit(gameDay(nz(x.closedAt)))) { if (x.buyer) add(s.lot, x.price); if (x.kind === "npc") add(s.out, x.price); }
    const all = done.length < keep || (oldest !== null && oldest < (total ? total[total.length - 1] : day)); // 那幾天收過的場都還在
    const split = all && s.lot.n <= s.npc.n ? `架上 ${money({ n: s.npc.n - s.lot.n, amt: Math.max(0, s.npc.amt - s.lot.amt) })}、拍賣 ${money(s.lot)}` : "架上和拍賣分不出來";
    return `旅客買到 ${money(s.npc)}：${split}｜旅客賣出 ${all ? money(s.out) : "看不出來"}｜捐回 ${s.ret.n} 幅｜館友跟館方買 ${money(s.buy)}、賣回 ${money(s.sell)}、拍賣得標 ${money(s.won)}`;
  };
  const list = Array.from({ length: days }, (_, i) => gameDay(now - i * 86400000));
  return [`畫的買賣（館藏名冊，最近 ${days} 天；早上五點換日；每幅只留最後 ${ART_KEEP} 筆經過，更早的數不到）`,
    ...list.map((d, i) => `  ${d.slice(5)}${i ? "" : "（今天）"}　${row(d)}`), `  ${days} 天合計　${row(null, list)}`];
}

function econCardLines(h) {
  h = box(h); const d = box(h.ecd), p = box(h.ecp), q = box(h.pol), w = box(h.ecw), out = [`拚經濟（莊家記的日子 ${h.day || "-"}）`];
  if (!d.day) out.push("  ecd：還沒有紀錄");
  else {
    out.push(`  ecd ${d.day}：追加 ${nz(d.more)} 次、爆掉 ${nz(d.bust)} 次、收手最高第 ${nz(d.top)} 關`);
    arr(d.c).map(box).forEach((c, i) => out.push(`    第 ${i + 1} 張「${arr(d.t)[i] || "-"}」（效果 ${arr(d.fx)[i] || "沒有"}，市場 ${arr(d.m)[i] || "-"}）：${Object.keys(box(c.p)).length} 人、拚完 ${nz(c.n)} 次、追加成功 ${nz(c.ok)} 次、爆掉 ${nz(c.bust)} 次、撥款 ${fmt(c.paid)}`));
  }
  out.push(p.day ? `  ecp ${p.day}：${Object.entries(box(p.v)).map(([k, v]) => `${k} ${v}`).join("、") || "沒有推哪個市場"}${p.c != null ? `；共同因子 ${p.c}` : ""}` : "  ecp：現在沒有要推的（換日時寫、推完就清掉，平常都是空的；有沒有推過看下面的累積）");
  const e = Object.entries(box(box(h.mk).e)).filter(([, v]) => +v); out.push(`  拚經濟推市場的累積（mk.e，每天退一點）：${e.map(([k, v]) => `${k} ${v}`).join("、") || "都是 0"}`);
  out.push(q.fx || q.name ? `  政策（照 ${q.day || "-"} 的成績）：「${q.name || "-"}」，效果 ${q.fx || "沒有"}` : "  政策：沒有");
  if (w.wk) out.push(`  這週（${w.wk} 起）：拚完 ${nz(w.n)} 次、撥款 ${fmt(w.paid)}、${Object.keys(box(w.p)).length} 人；前幾週 ${Object.entries(box(w.res)).map(([k, v]) => `${k} ${v}`).join("、") || "還沒有"}`);
  return out;
}
// 每天對帳用：莊家文件（casinoHouse/main）多大了。上限 1 MiB，滿了賭場、銀行都存不進去（決定 0251）。只印大小
// 對帳的時間不是最大的時候（今天的每分鐘價才放了一小段），所以另外估一個高峰：台股、美股今天的 ser 和前幾天的 past 都當成一整天。
// 通報：現在超過八成，或估計高峰超過門檻。打包存的（serZ、pastZ）也讀得懂：分鐘數照逗號數，大小照打包後的算。
// 高峰門檻：莊家裡已經打包（有 serZ）是八成；還沒打包的估計高峰本來就常超過八成，照舊 95%
const HOUSE_LIMIT = 1048576, HOUSE_WARN = 0.8, HOUSE_PEAK_FAT = 0.95;
// full：一整天幾分鐘 { tw, us }
function housePeakBytes(raw, full) {
  const B = o => Buffer.byteLength(JSON.stringify(o), "utf8"), stk = box(box(JSON.parse(raw || "{}")).stk);
  const unz = z => (typeof z === "string" ? box(JSON.parse(z).v) : {}); // 打包的那壹格：{ d, v }
  const count = x => (typeof x === "string" ? (x ? x.split(",").length : 0) : arr(x).length);
  const mins = d => Math.max(0, ...Object.values(d).map(count));
  let est = Buffer.byteLength(raw || "", "utf8");
  for (const mk of ["tw", "us"]) {
    const T = box(stk[mk]), past = Object.values(Object.keys(box(T.past)).length ? box(T.past) : unz(T.pastZ));
    const today = Object.keys(box(T.ser)).length ? box(T.ser) : unz(T.serZ), days = [today, ...past.map(box)];
    const long = days.reduce((a, d) => (mins(d) > mins(a) ? d : a), {});
    if (!mins(long)) continue;
    const day = B(long) / mins(long) * full[mk]; // 一整天大概多大：最長那一天的每分鐘平均 × 整天分鐘數
    const stored = ["ser", "past", "serZ", "pastZ"].reduce((a, k) => a + (T[k] === undefined ? 0 : B(T[k])), 0);
    est += day * (1 + Math.max(1, past.length)) - stored;
  }
  return Math.round(est);
}
function houseSizeCheck(raw, full) {
  const now = Buffer.byteLength(raw || "", "utf8"), peak = housePeakBytes(raw, full), pct = n => (n / HOUSE_LIMIT * 100).toFixed(1) + "%", kb = n => (n / 1024).toFixed(1) + " KB";
  const lines = [`莊家文件 ${kb(now)}（上限的 ${pct(now)}）`, `估計高峰 ${kb(peak)}（上限的 ${pct(peak)}）`];
  const stk = box(box(JSON.parse(raw || "{}")).stk), packed = ["tw", "us"].some(mk => typeof box(stk[mk]).serZ === "string");
  const top = packed ? HOUSE_WARN : HOUSE_PEAK_FAT;
  const bad = now / HOUSE_LIMIT > HOUSE_WARN ? `${lines[0]}，超過八成` : peak / HOUSE_LIMIT > top ? `${lines[1]}，超過${packed ? "八成" : " 95%"}` : null;
  return { lines, bad };
}
// 旅客買基金（決定 0250）：今天的單、排著的、手上拿的。只有旅客；館友開的基金不印是誰的，照順序叫「館友基金 1、2…」
function fundLines(G, h) {
  const s = h.npcFund, n = v => (Number.isFinite(+v) ? Math.floor(+v) : 0), fmt = v => n(v).toLocaleString("en-US");
  if (!s) return ["旅客買基金（決定 0250）：還沒有紀錄"];
  const did = Object.values(s.did || {}).flat(), c = (side, mine) => did.filter(x => x[1] === side && !x[0] === mine).length;
  const q = Object.values(s.q || {}).flat(), subs = q.filter(o => o.k === "sub"), due = s.due || [];
  const sum = l => l.reduce((a, v) => a + n(v), 0);
  const out = [
    `旅客買基金（決定 0250，紀錄停在 ${s.day || "-"}）：`,
    `  今天成交：館方基金 買 ${c(1, false)} 筆、賣 ${c(-1, false)} 筆；館友開的 買 ${c(1, true)} 筆、賣 ${c(-1, true)} 筆。今天申購（含排著的）${Object.keys(s.spent || {}).length} 位、共 ${fmt(sum(Object.values(s.spent || {})))}`,
    `  還在排隊：申購 ${subs.length} 筆、共 ${fmt(sum(subs.map(o => o.amt)))}；贖回 ${q.length - subs.length} 筆。贖回了等入帳 ${due.length} 筆、共 ${fmt(sum(due.map(x => x.amt)))}`,
  ];
  const mf = {}, cp = {};
  for (const r of Object.values(s.p || {})) {
    for (const [f, x] of Object.entries(r.mf || {})) { const a = mf[f] || (mf[f] = [0, 0, 0]); a[0] += +x[0] || 0; a[1] += n(x[1]); a[2]++; }
    for (const [u, x] of Object.entries(r.cp || {})) { const a = cp[u] || (cp[u] = [0, 0, 0]); a[0] += n(x[0]); a[1] += n(x[1]); a[2]++; }
  }
  for (const [f, [units, put, who]] of Object.entries(mf)) { const nav = G.casMfNav(h, f); out.push(`  ${f}：${who} 位、${units.toFixed(2)} 份、市值 ${fmt(units * nav)}（投入 ${fmt(put)}）`); }
  Object.values(cp).forEach(([value, put, who], i) => out.push(`  館友基金 ${i + 1}：${who} 位、市值 ${fmt(value)}（投入 ${fmt(put)}；份數記在經理人那邊）`));
  if (!Object.keys(mf).length && !Object.keys(cp).length) out.push("  手上：沒有人持有");
  return out;
}

module.exports = { houseSizeCheck, chunk, quietLines, auctionLines, artDayLines, econCardLines, topupLines, fundLines };
