// 佩佩賽跑的規則和賠率（決定 0265，shared/casino/race.js、race_odds.js）：node test/casino/race.test.cjs（npm test 也會跑）
// 時間、條件、加油、丟東西、跑的結果（用另一種寫法重跑對得出來）、算的機率跟真的跑一致、沒有必賺的押法、限額、結算、跟立體跑道的時間軸對得上。
const assert = require("assert");
const { load } = require("../load_shared.cjs");
const G = load({ __realMoney: true }), C = G.NUM.casino.race, keep = JSON.stringify(C);
let pass = 0, fail = 0;
const tests = [];
const T = (name, fn) => tests.push([name, fn]);
const rich = { bankroll: 1e9 }, DAY = "2026-12-28", capOf = (lost = 0, h = rich) => G.casRaceCap(h, DAY, lost);
const lcg = seed => () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
const ri = (r, n) => Math.floor(r() * n);
// 隨便一場：長度、地板、狀態、加油、丟的東西（落點照規則抽）
function cond(r) {
  const c = G.casRaceCond(r), up = G.casRaceUp(Array.from({ length: ri(r, 5) }, () => ({ p: ri(r, 5), npc: r() < 0.5 })), r).up, things = [];
  for (let n = 0; n < 6; n++) { const uid = "u" + ri(r, 4), k = r() < 0.5 ? "pillow" : "banana", p = ri(r, 5); if (!G.casRaceThrowNo(things, uid, k, p, false)) things.push({ p, d: k === "pillow" ? 1 : -1, by: uid }); }
  return { ...c, up, things: G.casRacePlace(c.L, things, r) };
}
// 另一種寫法：踩到就從跑道上拿掉。給每一拍走幾格，回傳每一拍站在哪、名次要看的成績
function walk(c, beats) {
  const pos = [0, 1, 2, 3, 4].map(p => (c.up === p ? 1 : 0)), left = c.things.slice().sort((a, b) => a.at - b.at), fin = [null, null, null, null, null], rows = [];
  beats.forEach((row, b) => { for (let p = 0; p < 5; p++) { if (fin[p]) { assert.strictEqual(row[p], 0, "衝過線以後不再走"); continue; } const from = pos[p]; pos[p] += row[p]; for (const t of left.filter(x => x.p === p)) if (from < t.at && pos[p] >= t.at) { pos[p] += t.d; left.splice(left.indexOf(t), 1); } if (pos[p] >= c.L) fin[p] = { beat: b + 1, over: Math.min(5, pos[p] - c.L) }; } rows.push(pos.slice()); });
  return { rows, fin };
}

T("時間表：一場接一場、長短照賽道；號碼每天 × 1000 起算，跨日接得上", () => {
  const C = G.NUM.casino.race, day = 20814, from = day * 86400000;
  let at = G.casRaceAt(from), n = 0;
  assert.strictEqual(at.race, day * 1000); assert.strictEqual(at.start, from);
  while (at.start < from + 86400000) {
    const L = G.casRaceTrack(at.race).L, total = (at.sec.cheer + at.sec.bet + at.sec.run + at.sec.pay) * 1000;
    assert.strictEqual(at.sec.run, G.casRaceRunSec(L), "跑幾秒只看多長");
    const last = G.casRaceAt(at.start + total - 1), next = G.casRaceAt(at.start + total);
    assert.strictEqual(last.race, at.race); assert.strictEqual(last.step, "pay");
    assert.strictEqual(next.start, at.start + total); assert.strictEqual(next.step, "cheer"); assert.strictEqual(next.race, G.casRaceNext(at.race));
    at = next; n++;
  }
  assert.ok(n > 700 && n < 1000, "一天幾場 " + n); assert.strictEqual(at.race, (day + 1) * 1000);
  assert.ok(G.casRaceAt(Date.parse("2026-12-27")).race < Date.parse("2026-12-27") / 80000, "號碼比舊算法小，退版也不會停住");
});
T("賽道：種子和幾格只看場次號碼，跟抽輸贏的亂數無關", () => {
  const a = G.casRaceCond(lcg(1), 5000), b = G.casRaceCond(lcg(2), 5000);
  assert.strictEqual(a.track, b.track); assert.strictEqual(a.L, b.L); assert.strictEqual(a.ver, G.CAS_TRACK_VER);
  const seen = new Set(Array.from({ length: 2000 }, (_, i) => G.casRaceTrack(i).L));
  assert.strictEqual(Math.min(...seen), G.NUM.casino.race.Lmin); assert.strictEqual(Math.max(...seen), G.NUM.casino.race.Lmax);
});
T("最長的賽道、最慢的那幾隻，機率也沒有漏掉", () => {
  const P = G.casRaceProbs({ L: 105, cells: Array(105).fill("up"), wax: false, form: [2, 2, 2, 2, 2], up: null, things: [0, 1, 2, 3, 4].map(p => ({ p, at: 50, d: -1 })) });
  assert.ok(Math.abs(P.first.reduce((x, y) => x + y) - 1) < 1e-9 && Math.abs(P.two.reduce((x, y) => x + y) - 2) < 1e-9, JSON.stringify(P));
});
T("上坡、彎道追回幾格：跟逐拍重算的一樣", () => {
  const r = lcg(23);
  let said = 0;
  for (let k = 0; k < 200; k++) {
    const c = { ...G.casRaceCond(r), up: null, things: [] }, cells = G.casRaceCells(c), run = G.casRaceRunNew(c), pos = [0, 0, 0, 0, 0], gain = { up: [0, 0, 0, 0, 0], turn: [0, 0, 0, 0, 0] };
    while (!run.order) G.casRaceRunSeg(c, run, [], r);
    for (const row of run.beats) {
      const front = Math.max(...pos.map(x => Math.min(x, c.L))), before = pos.slice();
      row.forEach((s, p) => (pos[p] += s));
      const now = Math.max(...pos.map(x => Math.min(x, c.L)));
      before.forEach((x, p) => { const k2 = cells[x]; if (x < c.L && gain[k2]) gain[k2][p] += front - x - (now - Math.min(pos[p], c.L)); });
    }
    assert.deepStrictEqual(JSON.parse(JSON.stringify(run.gain)), gain);
    const b = G.casRaceBack(run);
    if (b) { said++; assert.strictEqual(b.n, gain[b.cell][b.p]); assert.ok(b.n >= 2); }
  }
  assert.ok(said > 100, "講得出來的場 " + said);
});
T("平常贏幾成的常數對得上；能力和機率的數字改了要把規則版本加一", () => {
  const sum = [0, 0, 0, 0, 0];
  for (let i = 0; i < 40; i++) G.casRaceProbs({ track: i + 1, ver: G.CAS_TRACK_VER, L: C.Lmin + Math.floor(G.mulberry32(i + 1)() * (C.Lmax - C.Lmin + 1)), wax: i % 2 === 0, form: [1, 1, 1, 1, 1], up: null, things: [] }).first.forEach((v, p) => (sum[p] += v / 40));
  sum.forEach((v, p) => assert.ok(Math.abs(v - C.see.usual[p]) < 0.002, "usual 要改成 " + sum.map(x => x.toFixed(4))));
  // 能力、K、base、秒數、長度改了：CAS_RACE_RULES 加一（沒結算的注才會退回，不會拿新算法抽舊注），這裡兩個一起改
  const model = JSON.stringify([C.pepe.map(a => [a.speed, a.stamina, a.dash, a.feet, a.climb, a.turn, a.style, a.mood || 1]), C.k, C.base, C.upBase, C.cheerPlus, C.stepSec, C.runBase, C.runPerCell, C.beatMs, C.segBeats, C.lockSec, C.Lmin, C.Lmax, C.itemMin, C.itemTail, C.gap, C.catchUp]);
  const hash = s => require("crypto").createHash("sha1").update(s).digest("hex").slice(0, 12);
  // 賽道怎麼做、機率怎麼算（公式）也鎖：固定幾條種子的格子和機率
  const made = [1, 2, 3, 4].map(seed => { const c = { track: seed, ver: G.CAS_TRACK_VER, L: C.Lmin + seed * 11, wax: seed % 2 === 0, form: [0, 1, 2, 1, 0], up: seed % 5, things: [{ p: 0, at: 20, d: 1 }, { p: 1, at: 30, d: -1 }] }; const P = G.casRaceProbs(c); return [G.casRaceCells(c).join(), P.first.concat(P.two).map(v => v.toFixed(6))]; });
  assert.deepStrictEqual([G.CAS_RACE_RULES, hash(model), hash(JSON.stringify(made))], [4, "0ca1125c55de", "0031521e94b4"]);
});
T("大約跑幾秒跟真的跑對得上（開閘到第三名衝線）", () => {
  const rnd = G.mulberry32(9), sec = C.beatMs / 1000;
  for (const L of [50, 75, 105]) {
    let sum = 0, n = 0;
    for (let i = 0; i < 40; i++) {
      const c = { track: i + 1, ver: G.CAS_TRACK_VER, L, wax: i % 2 === 0, form: [1, 1, 1, 1, 1], up: null, things: [] };
      for (let r = 0; r < 10; r++) {
        const run = G.casRaceRun(c, rnd), pos = [0, 0, 0, 0, 0];
        let b = 0;
        while (pos.filter(x => x >= L).length < 3) run.beats[b++].forEach((v, p) => (pos[p] += v));
        sum += b * sec; n++;
      }
    }
    assert.ok(Math.abs(sum / n - G.casRaceAboutSec(L)) < 1.5, L + " 格量到 " + (sum / n).toFixed(1) + " 秒，寫的是 " + G.casRaceAboutSec(L));
  }
});
T("追趕：比固定步調慢太多的那一拍比較容易走多格，領先的不減；算的跟真的跑是同一支", () => {
  const mean = C.base.reduce((a, b, k) => a + b * k, 0);
  assert.strictEqual(G.casRaceSlow(0, 1), false, "起跑沒有人落後");
  assert.strictEqual(G.casRaceSlow(Math.floor(9 * mean - C.catchUp.behind) - 1, 10), true);
  assert.strictEqual(G.casRaceSlow(Math.ceil(9 * mean - C.catchUp.behind) + 1, 10), false);
  const E = w => w.reduce((a, p, k) => a + p * k, 0);
  for (let i = 0; i < 5; i++) assert.ok(E(G.casRaceStepP(i, 30, 80, false, 1, "flat", true)) > E(G.casRaceStepP(i, 30, 80, false, 1)) + 0.3);
  // 跑很多次，第一名次數跟算的差不多（追趕要是只改了一邊，這裡會歪）
  const c = { track: 7, ver: G.CAS_TRACK_VER, L: 90, wax: false, form: [2, 0, 1, 1, 1], up: null, things: [] }, P = G.casRaceProbs(c).first, rnd = G.mulberry32(5), win = [0, 0, 0, 0, 0];
  for (let i = 0; i < 4000; i++) win[G.casRaceRun(c, rnd).order[0]] += 1 / 4000;
  win.forEach((v, p) => assert.ok(Math.abs(v - P[p]) < 0.025, p + " 跑出來 " + v.toFixed(3) + " 算的 " + P[p].toFixed(3)));
  // 跑到一半再算（改賠率用）：要從現在第幾拍接著算，不然追趕會算錯
  for (const seed of [11, 12, 13]) {
    const run = G.casRaceRunNew(c), r = G.mulberry32(seed);
    for (let k = 0; k < 4; k++) G.casRaceRunSeg(c, run, [], r);
    const at = G.casRaceProbsAt(c, run).first, got = [0, 0, 0, 0, 0];
    for (let n = 0; n < 4000; n++) { const x = JSON.parse(JSON.stringify(run)); while (!x.order) G.casRaceRunSeg(c, x, [], r); got[x.order[0]] += 1 / 4000; }
    got.forEach((v, p) => assert.ok(Math.abs(v - at[p]) < 0.025, seed + "/" + p + " 跑出來 " + v.toFixed(3) + " 算的 " + at[p].toFixed(3)));
  }
});
T("爬坡跑得比較慢：三十條賽道，五隻上坡每拍走的格數都比自己平路少至少 15%（決定 0282）", () => {
  const got = [0, 1, 2, 3, 4].map(() => ({ up: [0, 0], flat: [0, 0] })), rnd = G.mulberry32(31);
  for (let i = 0; i < 30; i++) {
    const c = { ...G.casRaceTrack(i + 900), form: [1, 1, 1, 1, 1], up: null, things: [] }, cells = G.casRaceCells(c);
    for (let k = 0; k < 8; k++) {
      const R = G.casRaceRun(c, rnd), pos = [0, 0, 0, 0, 0];
      R.beats.forEach(row => row.forEach((v, p) => { if (pos[p] >= c.L) return; const a = got[p][cells[pos[p]]]; if (a) { a[0] += v; a[1]++; } pos[p] += v; }));
    }
  }
  got.forEach((a, p) => { const up = a.up[0] / a.up[1], flat = a.flat[0] / a.flat[1]; assert.ok(up <= flat * 0.85, p + " 上坡 " + up.toFixed(2) + " 平路 " + flat.toFixed(2)); });
});
T("追趕的比較：上坡的格子多算一點，沒有上坡的賽道跟原來一樣", () => {
  const flat = G.casRaceEff([], 60); assert.strictEqual(flat[40], 40);
  const hill = G.casRaceEff(Array(60).fill("up"), 60); assert.ok(hill[10] > 13, "上坡 10 格要當成更多格平路 " + hill[10]);
});
T("最愛、最怕跟真賽道的勝率對得上；吃香最多兩隻、不標正在怕的", () => {
  const rows = [], wins = Array.from({ length: 200 }, (_, i) => { const c = { ...G.casRaceTrack(i + 500), form: [1, 1, 1, 1, 1] }; c.wax = i % 2 === 0; const cells = G.casRaceCells(c); rows.push(c); return { L: c.L, wax: +c.wax, turn: cells.filter(x => x === "turn").length / c.L, up: cells.filter(x => x === "up").length / c.L, flat: cells.filter(x => x === "flat").length / c.L, p: G.casRaceProbs(c).first }; });
  const mean = (list, p) => list.reduce((a, r) => a + r.p[p], 0) / list.length;
  const effect = (p, k) => { if (k === "wax" || k === "dry") return (mean(wins.filter(r => r.wax), p) - mean(wins.filter(r => !r.wax), p)) * (k === "wax" ? 1 : -1); const key = k === "short" || k === "long" ? "L" : k, s = wins.slice().sort((a, b) => a[key] - b[key]); return (mean(s.slice(-50), p) - mean(s.slice(0, 50), p)) * (k === "short" ? -1 : 1); };
  for (let p = 0; p < 5; p++) { const x = G.casRaceLikes(p); assert.ok(effect(p, x.love) >= 0.03, p + " 最愛 " + x.love + " " + effect(p, x.love)); assert.ok(effect(p, x.fear) <= -0.015, p + " 最怕 " + x.fear + " " + effect(p, x.fear)); const avg = mean(wins, p); assert.ok(avg > 0.15 && avg < 0.25, p + " 平均贏 " + avg); }
  for (const c of rows.slice(0, 80)) { const { fav: f, bad } = G.casRaceFit(c), tr = G.casRaceTraits(c); assert.ok(f.length <= 2 && bad.length <= 2 && !bad.some(p => f.includes(p))); for (const p of f) assert.ok(!tr.includes(G.casRaceLikes(p).fear)); for (const p of bad) assert.ok(!tr.includes(G.casRaceLikes(p).love)); }
});
T("加油：館友兩票、旅客一票；同票抽一隻；沒人加油就沒有", () => {
  const r = lcg(3);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(G.casRaceUp([{ p: 1 }, { p: 2, npc: true }], r))), { cheered: [0, 2, 1, 0, 0], up: 1, tie: false });
  const t = G.casRaceUp([{ p: 3 }, { p: 4, npc: true }, { p: 4, npc: true }], r); assert.ok(t.tie && (t.up === 3 || t.up === 4));
  assert.strictEqual(G.casRaceUp([], r).up, null);
});
T("丟東西：一人每樣一個、一條跑道每樣一個、旅客抱枕全部一個；落點在範圍裡、兩樣隔開", () => {
  const things = [{ p: 0, d: 1, by: "a" }];
  assert.ok(G.casRaceThrowNo(things, "a", "pillow", 1, false)); assert.ok(G.casRaceThrowNo(things, "b", "pillow", 0, false)); assert.strictEqual(G.casRaceThrowNo(things, "a", "banana", 0, false), null);
  assert.ok(G.casRaceThrowNo([{ p: 0, d: 1, by: "npc:x", npc: true }], "npc:y", "pillow", 1, true)); assert.ok(G.casRaceThrowNo([], "a", "shoe", 0)); assert.ok(G.casRaceThrowNo([], "a", "pillow", 5));
  const r = lcg(7);
  for (let k = 0; k < 500; k++) { const c = cond(r); for (const t of c.things) assert.ok(t.at >= C.itemMin && t.at <= c.L - C.itemTail, "落點 " + t.at + "／" + c.L); for (let p = 0; p < 5; p++) { const l = c.things.filter(t => t.p === p); if (l.length === 2) assert.ok(Math.abs(l[0].at - l[1].at) >= C.gap); } }
});
T("跑的結果：用另一種寫法重走一遍，名次、很近、一樣遠都對得上；一場最長也在結算步裡跑完", () => {
  const r = lcg(11);
  for (let k = 0; k < 600; k++) {
    const c = cond(r), R = G.casRaceRun(c, r), w = walk(c, R.beats), key = p => w.fin[p].beat * 6 - w.fin[p].over;
    assert.ok(w.fin.every(Boolean));
    for (let i = 1; i < 5; i++) assert.ok(key(R.order[i - 1]) <= key(R.order[i]), "名次不對");
    const [a, b] = R.order; assert.strictEqual(R.close, w.fin[a].beat === w.fin[b].beat); assert.strictEqual(R.tie, key(a) === key(b));
    assert.strictEqual(R.beatMs, C.beatMs);
    assert.ok(3000 + R.beatMs * R.beats.length < (G.casRaceRunSec(c.L) + C.stepSec.pay) * 1000, "跑太久 " + R.beats.length);
  }
});
T("算的機率跟真的跑出來一樣（五種場，各跑一萬二千次，差不到 2%）", () => {
  const r = lcg(23);
  for (let g = 0; g < 5; g++) {
    const c = cond(r), P = G.casRaceProbs(c), first = [0, 0, 0, 0, 0], two = [0, 0, 0, 0, 0], N = 12000;
    for (let n = 0; n < N; n++) { const o = G.casRaceRun(c, r).order; first[o[0]]++; two[o[0]]++; two[o[1]]++; }
    assert.ok(Math.abs(P.first.reduce((a, b) => a + b) - 1) < 1e-6); assert.ok(Math.abs(P.two.reduce((a, b) => a + b) - 2) < 1e-6);
    for (let p = 0; p < 5; p++) { assert.ok(Math.abs(first[p] / N - P.first[p]) < 0.02, `第一 ${p}：算 ${P.first[p]}、跑 ${first[p] / N}`); assert.ok(Math.abs(two[p] / N - P.two[p]) < 0.02, `前兩名 ${p}：算 ${P.two[p]}、跑 ${two[p] / N}`); }
  }
});
T("沒有必賺的押法：任何一場，機率 × 賠率 ≤ 1 − 優勢；賠率 1.1～20 倍，太低的不能押", () => {
  const r = lcg(31);
  for (let k = 0; k < 200; k++) {
    const c = cond(r), P = G.casRaceProbs(c), O = G.casRaceOdds(c);
    for (const kind of G.CAS_RACE_KINDS) for (let p = 0; p < 5; p++) { const m = O[kind][p]; assert.ok(m === 0 || (m >= C.low && m <= C.top)); assert.ok(P[kind][p] * m <= 1 - C.edge + 1e-9, `${kind} ${p}：${P[kind][p]} × ${m}`); }
  }
});
T("限額：一場館友合計、一個人、一個人最多押；每一種名次都守住；旅客不占館友的額度", () => {
  const r = lcg(41), cap = capOf();
  assert.deepStrictEqual(JSON.parse(JSON.stringify(cap)), { hall: C.hallWin, one: Math.floor(C.hallWin * C.share), maxBet: C.maxBet, closed: null, small: false });
  assert.ok(capOf(0, { bankroll: 3000000 }).hall <= 200000, "莊家少的時候跟著變小"); assert.strictEqual(capOf(0, { bankroll: -5 }).hall, 0);
  const spent = capOf(0, { bankroll: 3000000, pay: { day: DAY, n: 1e12 } }); assert.ok(spent.closed && spent.hall === 0, "今天的賠付額度用完就停收");
  for (let k = 0; k < 60; k++) {
    const c = cond(r), O = G.casRaceOdds(c), bets = [{ uid: "npc:v-jie", npc: true, k: "first", p: 0, amt: 30000, m: 20 }];
    for (let n = 0; n < 120; n++) {
      const uid = "u" + ri(r, 8), kind = G.CAS_RACE_KINDS[ri(r, 2)], p = ri(r, 5), m = O[kind][p]; if (!m) continue;
      const max = G.casRaceMax(bets, uid, kind, p, m, cap), amt = r() < 0.5 ? max : 100 + ri(r, 2000000);
      const x = G.casRaceBetNo(bets, uid, kind, p, amt, O, cap, 1e12);
      assert.strictEqual(x.ok, amt >= G.NUM.casino.minBet && amt <= max, `押 ${amt}、最多 ${max}：${x.reason || ""}`);
      if (x.ok) bets.push({ uid, k: kind, p, amt, m });
      if (amt === max) { const over = bets.concat({ uid, k: kind, p, amt: (x.ok ? 0 : amt) + Math.ceil(3 / (m - 1)) + 1, m }), mine = over.filter(b => b.uid === uid); assert.ok(mine.reduce((a, b) => a + b.amt, 0) > cap.maxBet || Math.max(...G.casRaceNet(mine)) > cap.one || Math.max(...G.casRaceNet(over.filter(b => !b.npc))) > cap.hall, "最多就是最多"); }
    }
    const human = bets.filter(b => !b.npc);
    assert.ok(Math.max(...G.casRaceNet(human)) <= cap.hall, "全館");
    for (const uid of new Set(human.map(b => b.uid))) { const mine = human.filter(b => b.uid === uid); assert.ok(Math.max(...G.casRaceNet(mine)) <= cap.one, "一個人"); assert.ok(mine.reduce((a, b) => a + b.amt, 0) <= cap.maxBet, "最多押"); }
  }
});
T("今天賠到 dayStop：改收小注（翊文選的）；stopped 拿掉就是停收", () => {
  const set = C.stopped; assert.strictEqual(set.one, 50000); assert.strictEqual(set.hall, 200000); C.stopped = null;
  const O = G.casRaceOdds(cond(lcg(1))), p = O.first.findIndex(m => m > 2);
  const off = capOf(C.dayStop); assert.ok(off.closed); assert.strictEqual(G.casRaceMax([], "a", "first", p, O.first[p], off), 0); assert.strictEqual(G.casRaceBetNo([], "a", "first", p, 100, O, off, 1e9).ok, false);
  C.stopped = { one: 50000, hall: 200000 };
  const small = capOf(C.dayStop); assert.strictEqual(small.closed, null); assert.strictEqual(small.small, true); assert.strictEqual(capOf(C.dayStop - 1).small, false); C.stopped = set; assert.strictEqual(small.one, 50000); assert.strictEqual(small.hall, 200000);
  assert.ok(G.casRaceMax([], "a", "first", p, O.first[p], small) * (O.first[p] - 1) <= 50000 + 1);
  assert.strictEqual(capOf(C.dayStop - 1).one, Math.floor(C.hallWin * C.share));
});
T("數字壞掉不收：莊家的錢、今天賠多少、籌碼不是數字", () => {
  const O = { first: [3, 3, 3, 3, 3], two: [2, 2, 2, 2, 2] };
  for (const bad of [undefined, NaN, null, "x", Infinity]) {
    for (const cap of [capOf(0, { bankroll: bad }), capOf(bad === undefined ? NaN : bad)]) {
      assert.ok(cap.closed && cap.hall === 0 && cap.maxBet === 0, "莊家或賠額壞掉：" + String(bad));
      assert.strictEqual(G.casRaceBetNo([], "a", "first", 0, 1000, O, cap, 1e9).ok, false);
    }
    if (bad !== Infinity) assert.strictEqual(G.casRaceBetNo([], "a", "first", 0, 1000, O, capOf(), bad).ok, false, "籌碼 " + String(bad));
  }
});
T("全館滿了：full 寫那一隻不能押", () => {
  const O = { first: [3, 3, 3, 3, 3], two: [2, 2, 2, 2, 2] }, cap = { hall: 1000, one: 1000, maxBet: 1e6, closed: null };
  const f = G.casRaceFull([{ uid: "a", k: "first", p: 0, amt: 500, m: 3 }], O, cap);
  assert.strictEqual(f.first[0], true); assert.strictEqual(f.first[1], false);
});
T("結算：中第一、中前兩名拿回押的乘賠率，沒中是 0", () => {
  const x = G.casRaceSettle([{ uid: "a", k: "first", p: 2, amt: 1000, m: 4.8 }, { uid: "a", k: "two", p: 0, amt: 500, m: 1.9 }, { uid: "b", k: "first", p: 0, amt: 100, m: 3 }], [2, 0, 1, 3, 4]);
  assert.deepStrictEqual(x.map(b => b.pay), [4800, 950, 0]);
});
T("立體跑道的時間軸（race_time.js）照規則跑出來的結果畫：衝線先後跟名次一樣、踩到的地方一樣", async () => {
  const W = await import("../../web/src/rooms/casino/race_time.js"), r = lcg(53);
  for (let k = 0; k < 200; k++) {
    const c = cond(r), R = G.casRaceRun(c, r), w = walk(c, R.beats), t = W.raceTime({ L: c.L, up: c.up, things: c.things, run: { start: 0, ...JSON.parse(JSON.stringify(R)) } });
    for (let i = 1; i < 5; i++) assert.ok(t.cross[R.order[i]] > t.cross[R.order[i - 1]], "名次不對");
    w.rows.forEach((row, b) => row.forEach((x, p) => { if (w.fin[p].beat > b + 2 && !R.beats[b + 1][p]) { const at = (b + 1) * t.B + 0.43; if (!t.hits.some(h => h.p === p && Math.abs(h.t - at) < 0.9)) assert.ok(Math.abs(t.x(p, at) - x) < 0.02, `第 ${b} 拍跑道 ${p}：畫在 ${t.x(p, at)}、規則在 ${x}`); } }));
  }
});

T("結算寫「你丟的有沒有踩到」（casRaceUsed）：跟另一種寫法走出來的一樣", () => {
  const r = lcg(61);
  for (let k = 0; k < 300; k++) {
    const c = cond(r), R = G.casRaceRun(c, r);
    for (let p = 0; p < 5; p++) {
      const lane = G.casRaceLane(c.things, p), used = G.casRaceUsed(R.beats, p, lane, c.up === p ? 1 : 0);
      let x = c.up === p ? 1 : 0; const left = lane.slice();
      for (const row of R.beats) { const from = x; x += row[p]; for (const t of left.slice()) if (from < t.at && x >= t.at) { x += t.d; left.splice(left.indexOf(t), 1); } }
      lane.forEach((t, i) => assert.strictEqual(!!((used >> i) & 1), !left.includes(t), `跑道 ${p} 第 ${i} 樣`));
    }
  }
});
(async () => {
  for (const [name, fn] of tests) { try { await fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 6).join("\n    ")); } finally { Object.assign(C, JSON.parse(keep)); } }
  console.log(fail ? `佩佩賽跑：${fail} 項沒過` : `佩佩賽跑：${pass} 項都過`); process.exit(fail ? 1 : 0);
})();
