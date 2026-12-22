// 地下重造：很多場一起試走（多核心），比較改數字前後、帶道具和帽子差多少
//   node tools/content/scene/scene_bench.cjs 設定.json [每格幾場，預設 60]
// 設定是陣列，一組一個物件，每組印一張表：
//   name 組名；jobs [[怪物, hard, 收藏階段 early|mid|late, 過法 push|find|talk|mix, 真人幾個, 旅客幾位]]
//     後兩格有寫就是一起下去（party_play.cjs）；怪物寫 demo 是跑示範場景
//   num 蓋掉 NUM.cellarBoard 的值；foes 蓋掉 BD_FOES 的值；bag 帶的道具，例 ["cocoa","bucket"]
//   mod 指定三隻隊員的帽子、姿勢（沒指定的拿掉，才比得出差別）：{ hat: "巫師帽", at: 0 }、{ pose: "thumb", at: [1, 2] }、{ at: -1 } 全部不戴
// 場景用 skeleton() 排在 B1 三間常設房上。程式玩的、不是真人：只拿來比較
const fs = require("fs"), { Worker, isMainThread, parentPort } = require("worker_threads");
const MAPS = ["b1-shelf", "b1-aisle", "b1-pipes"], KEYS = ["win", "rounds", "san", "down", "items", "away"];

function worker() {
  const { load } = require("../../../test/load_shared.cjs"), P = require("./scene_play.cjs"), S = require("./scene.cjs"), G = load();
  const N0 = JSON.stringify(G.NUM.cellarBoard), F0 = JSON.stringify(G.BD_FOES);
  // 直接改 crewOf 存起來的那一份，play() 拿到的就是改過的
  const dress = (stage, i, mod) => {
    const c = P.crewOf(G, stage, i);
    c.crew.forEach((u, k) => { u.hat = {}; u.pose = null; u.left = { cap: 0, rally: 0, tentacle: 0, reroll: 0, squat: 0 }; if (mod.hat && k === mod.at) { u.hat = G.crewHat(mod.hat); for (const x of ["cap", "rally", "tentacle", "reroll"]) u.left[x] = u.hat[x] || 0; } if (mod.pose && [].concat(mod.at).includes(k)) u.pose = mod.pose; });
  };
  parentPort.on("message", j => {
    Object.assign(G.NUM.cellarBoard, JSON.parse(N0), j.num || {});
    const F = JSON.parse(F0); for (const k in G.BD_FOES) Object.assign(G.BD_FOES[k], F[k], (j.foes || {})[k] || {});
    P.clearCrew(); if (j.mod) dress(j.stage, j.i, j.mod);
    const demo = j.foe === "demo", sc = demo ? P.DEMO : S.skeleton(G, { floor: 1, foe: j.foe, hard: j.hard, base: MAPS[j.i % MAPS.length] }); if (!demo) sc.floor = +j.foe[1];
    if (j.humans) { const r = require("./party_play.cjs").play(G, sc, j.humans, j.npcs || 0, { stage: j.stage, plan: j.plan, noise: 24 }, j.i); parentPort.postMessage({ id: j.id, win: r.win ? 1 : 0, rounds: r.rounds, san: r.san, down: r.down, items: 0, away: r.how === "away" ? 1 : 0 }); return; }
    const s = P.play(G, sc, j.plan, j.stage, j.i, 24, j.bag || []);
    parentPort.postMessage({ id: j.id, win: s.over === "win" ? 1 : 0, rounds: s.round, san: s.players[0].san0 - s.players[0].san, down: G.bdUs(s).filter(u => u.down).length, items: s.players[0].used.length, away: s.over === "away" ? 1 : 0 });
  });
}
function main() {
  // 低優先、留幾個核心：同一台電腦上還有別的服務要跑（12-22 長時間試走把整台吃滿，別人的通話變慢）
  const os = require("os"); os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL);
  const [file, per] = process.argv.slice(2); if (!file) { console.error("用法：node tools/content/scene/scene_bench.cjs 設定.json [每格幾場]"); process.exit(1); }
  const cfg = JSON.parse(fs.readFileSync(file, "utf8")), runs = +per || 60, jobs = [];
  cfg.forEach((c, ci) => c.jobs.forEach(([foe, hard, stage, plan, humans, npcs], ji) => { for (let i = 0; i < runs; i++) jobs.push({ id: jobs.length, key: ci + "|" + ji, num: c.num, foes: c.foes, mod: c.mod, bag: c.bag, foe, hard, stage, plan, humans, npcs, i }); }));
  const n = Math.max(1, Math.min(4, os.cpus().length - 4, jobs.length)), acc = {}, t0 = Date.now(); let next = 0, done = 0;
  const report = () => {
    cfg.forEach((c, ci) => {
      console.log("== " + c.name); const rows = {};
      c.jobs.forEach(([foe, hard, stage, plan, humans, npcs], ji) => { const a = acc[ci + "|" + ji], k = `${foe}h${hard} ${stage}`; (rows[k] || (rows[k] = [])).push(`${humans ? `${humans}+${npcs || 0}` : plan} ${Math.round(100 * a.win / a.n)}% ${(a.rounds / a.n).toFixed(1)}回 理智-${(a.san / a.n).toFixed(0)} 倒${(a.down / a.n).toFixed(1)}` + (c.bag ? ` 道具${(a.items / a.n).toFixed(1)}` : "") + (humans ? ` 拖太久${Math.round(100 * a.away / a.n)}` : "")); });
      for (const k in rows) console.log(k.padEnd(11), rows[k].join(" | "));
    });
    console.log(`（${jobs.length} 場 ${((Date.now() - t0) / 1000).toFixed(0)} 秒）`);
  };
  for (let w = 0; w < n; w++) {
    const wk = new Worker(__filename), feed = () => { if (next < jobs.length) wk.postMessage(jobs[next++]); else wk.terminate(); };
    wk.on("message", m => { const key = jobs[m.id].key, a = acc[key] || (acc[key] = { n: 0, win: 0, rounds: 0, san: 0, down: 0, items: 0, away: 0 }); a.n++; KEYS.forEach(k => { a[k] += m[k]; }); if (++done === jobs.length) report(); feed(); });
    feed();
  }
}
if (isMainThread) main(); else worker();
