// 機關房庫存（決定 0248）：排圖 → 套字 → 試走刷掉 → 存進 content/cellar/stock/。
//   npm run scene -- stock [--want 7] [--seed 1] [--kind shelf] [--shape stair] [--dry] [--print]
//   --print：每做好一張多印一行「FILE 代號 base64」。送到 Homelab-testbed 排的時候檔案留在那台，靠這行拿回來：node tools/content/scene/stock_take.cjs 紀錄檔
// 字組在 content/cellar/stock_words.json（一組一個 words 代號）；一張一組字，已經有庫存的字組不再用。
// 過不過的門檻：scene.cjs 的 judge（中期）、剛起步也至少兩種過法過得了、書架真的有人推、回合數不太短不太長、不跟庫存裡的太像。
// 存出來還不能上：要人審（stock_lib 的 unread）。
const fs = require("fs"), path = require("path"), { pathToFileURL } = require("url");
const { load } = require("../../../test/load_shared.cjs");
const S = require("./stock_lib.cjs");
const { judge } = require("./scene.cjs");
const { gauge, early2 } = require("./scene_gauge.cjs");
const ROOT = path.join(__dirname, "..", "..", "..");
const RUNS = 30, USE = 0.3, ROUNDS = [3, 9], EARLY = 0.75, APART = 9, PER_WORDS = 14;
const R2_RUNS = 200, R2_MAX = 0.3; // 第 2 回合就贏的：任何一組超過就不收

// 一組字套成一場場景（位置由 dress 換掉，這裡的 at 只是佔位）
function sceneOf(w, id) {
  const put = [
    { id: "boss", foe: w.foe, hard: 3, at: [0, 0], name: w.boss, hot: true },
    { id: "side", foe: w.foe, hard: 1, at: [0, 0], name: w.side, extra: true },
    { id: "real", look: w.real.look, text: w.real.text, at: [0, 0], art: w.real.art },
    { id: "seen", look: w.seen.look, text: w.seen.text, at: [0, 0], art: w.seen.art },
  ];
  const ways = [
    { kind: "push", to: "boss", do: w.push.do, ok: w.push.ok, no: w.push.no, then: "stairs" },
    { kind: "find", need: "real", to: "boss", do: w.find.do, ok: w.find.ok },
    { kind: "talk", to: "boss", skill: "說服", do: w.talk.do, ok: w.talk.ok, no: w.talk.no, then: "san 0/1D3" },
  ];
  return { id, floor: w.floor, title: w.title, rounds: 9, open: w.open, end: w.end, put, ways, reward: { insp: 2 } };
}
// 這一張過不過；不過回原因，過了回量到的數字
function test(G, sc) {
  const bad = G.scCheck(sc); if (bad.length) return { why: "格式：" + bad[0] };
  const j = judge(G, sc, RUNS); if (j.bad.length) return { why: j.bad[0].split("。")[0] };
  const mid = gauge(G, sc, "mid", RUNS);
  if (!mid.some(r => r.machine >= USE)) return { why: "書架沒什麼人推" };
  const rounds = mid.reduce((a, r) => a + r.rounds, 0) / mid.length;
  if (rounds < ROUNDS[0] || rounds > ROUNDS[1]) return { why: `回合數 ${rounds.toFixed(1)}` };
  const early = gauge(G, sc, "early", RUNS);
  if (early.filter(r => r.win >= EARLY).length < 2) return { why: "剛起步過不了" };
  const fast = early2(G, sc, R2_RUNS).filter(r => r.rate > R2_MAX).sort((a, b) => b.rate - a.rate)[0];
  if (fast) return { why: `第 2 回合就贏太多：${fast.kind} ${fast.stage}${fast.noise ? "" : "（很會算）"} ${Math.round(fast.rate * 100)}%` };
  const short = l => l.map(r => ({ kind: r.kind, win: +r.win.toFixed(2), rounds: +r.rounds.toFixed(1), machine: +r.machine.toFixed(2) }));
  return { nums: { mid: short(mid), early: short(early) } };
}
async function main(argv) {
  require("../../dev/heavy.cjs").waitTurn("模擬");
  const val = (k, d) => { const i = argv.indexOf("--" + k); return i >= 0 ? argv[i + 1] : d; };
  const want = +val("want", 7), kind = val("kind", "shelf"), dry = argv.includes("--dry");
  if (!S.KINDS.includes(kind)) throw new Error(`機關「${kind}」還沒上線（${S.KINDS.join("、")}）`);
  const G = load(), M = await import(pathToFileURL(path.join(__dirname, "map_make.mjs")).href);
  const words = JSON.parse(fs.readFileSync(path.join(ROOT, "content", "cellar", "stock_words.json"), "utf8"));
  const dir = path.join(ROOT, "content", "cellar", "stock"), stock = S.loadStock(ROOT), used = new Set(stock.map(x => x.words));
  let seed = +val("seed", 1), no = stock.reduce((n, x) => Math.max(n, +x.id.slice(3) || 0), 0), made = 0;
  const shapes = Object.keys(M.SHAPES).filter(s => s !== "rect" && (!val("shape") || s === val("shape"))), // 機關房不用長方形（翊文 12-26：特別地圖要有不同造型）
     all = stock.slice();
  for (const [i, w] of words.filter(x => !used.has(x.id)).entries()) {
    if (made >= want) break;
    const id = "st-" + String(no + 1).padStart(4, "0"), why = {};
    let found = null;
    for (let k = 0; k < PER_WORDS && !found; k++) {
      const shape = shapes[(i + k) % shapes.length];
      const { out } = M.makeMaps({ floor: w.floor, machine: kind, shape, seed: seed++, pick: 2, tries: 20 });
      for (const x of out) {
        if (all.some(y => y.scene.map.length === x.m.map.length && diff(y.scene.map, x.m.map) < APART)) { why["地圖跟庫存太像"] = (why["地圖跟庫存太像"] || 0) + 1; continue; }
        const sc = M.dress(sceneOf(w, id), x), t = test(G, sc);
        if (t.why) { why[t.why] = (why[t.why] || 0) + 1; continue; }
        found = { id, kind, shape, words: w.id, scene: sc, tried: S.stamp(sc), nums: t.nums }; break;
      }
    }
    if (!found) { console.log(`✗ ${w.id} ${w.title}：試了 ${PER_WORDS} 種排法都沒過　${JSON.stringify(why)}`); continue; }
    if (!dry) { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, id + ".json"), JSON.stringify(found, null, 1) + "\n"); }
    if (argv.includes("--print")) console.log(`FILE ${id} ${Buffer.from(JSON.stringify(found, null, 1) + "\n").toString("base64")}`);
    all.push(found); no++; made++;
    console.log(`✓ ${id}　${w.title}　B${w.floor}　外形 ${found.shape}　中期 ${found.nums.mid.map(r => `${r.kind} ${Math.round(r.win * 100)}%/${r.rounds}回/推${r.machine}`).join("、")}`);
  }
  console.log(`做好 ${made} 張（要 ${want} 張）。還沒審過，day:new 不會拿。`);
  if (made < want) process.exitCode = 1;
}
const diff = (a, b) => { const f = (p, q) => p.reduce((n, l, y) => n + [...l].filter((c, x) => c !== q[y][x]).length, 0); return Math.min(f(a, b), f(a, b.map(l => [...l].reverse().join("")))); };
module.exports = { main, sceneOf, test };
