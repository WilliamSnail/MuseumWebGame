// 機關房量法：剛起步、中期兩種隊伍，每種過法各試走幾場，看過關率、回合、書架被推幾次。
//   node tools/content/scene/scene_gauge.cjs 場景.json... [--runs 40] [--stage early,mid] [--json]
// 只給方向和強度；好不好玩要人審。跟 scene.cjs 的 judge 一樣的地方：常設場景（r- 開頭）分 10 天的擺法試。
const fs = require("fs"), path = require("path");
const { load } = require("../../../test/load_shared.cjs");
const P = require("./scene_play.cjs");

// 一場：壓到牠幾次（書架倒下去真的打到）、其中連著倒兩座以上的那幾下
function one(G, sc, kind, stage, i) {
  let hits = 0, chain = 0;
  const W = Object.assign({}, G, { bdAct: (s, ...a) => {
    const r = G.bdAct(s, ...a);
    const tip = r.ok && (r.ev || []).find(e => e.t === "machine" && e.k === "tip");
    if (tip) { const n = r.ev.filter(e => e.t === "hurt" && e.why === "machine" && (G.bdGet(s, e.id) || {}).side === "foe").length; hits += n; if (tip.list.length > 1) chain += n; }
    return r;
  } });
  const s = P.play(W, sc, kind, stage, i, 24, []), win = s.over === "win";
  return { win: +win, rounds: s.round, san: s.players[0].san0 - s.players[0].san, down: G.bdUs(s).filter(u => u.down).length, machine: (s.used || {}).machine || 0, hits, chain,
    r1: +(win && s.round <= 1), r2: +(win && s.round <= 2) };
}
function gauge(G, sc, stage, runs) {
  const kinds = [...new Set((sc.ways || []).map(w => w.kind))];
  const days = /^r-/.test(sc.id || "") ? Array.from({ length: 10 }, (_, i) => G.scDaily(sc, G.addDays("2027-01-04", i))) : [sc];
  const each = Math.ceil(runs / days.length);
  return kinds.map(kind => {
    const l = days.flatMap(x => Array.from({ length: each }, (_, i) => one(G, x, kind, stage, i))), avg = f => l.reduce((a, t) => a + t[f], 0) / l.length;
    return { kind, win: avg("win"), rounds: avg("rounds"), san: avg("san"), down: avg("down"), machine: avg("machine"), hits: avg("hits"), chain: avg("chain"), r1: avg("r1"), r2: avg("r2") };
  });
}

// 第 2 回合（含）以內就贏（數值平衡的量法，照抄他的 quick）：打到第 2 回合就停
function quick(G, sc, kind, stage, n, noise) {
  const c = P.crewOf(G, stage, n), s = G.scOpen(sc, { players: [{ id: "me", name: "你", san: 50, skills: c.skills, bag: [] }], crew: c.crew, seed: 77 + n * 131 }), rnd = G.mulberry32(n * 17 + 3);
  for (let g = 0; g < 400 && !s.over && s.round <= 2; g++) {
    if (s.settled || (!G.bdFoes(s).length && s.goalAt)) { const t = G.bdThing(s, s.goalAt), u = s.units[0]; const p = G.bdReach(s, u).concat([u]).find(q => Math.abs(q.x - t.x) + Math.abs(q.y - t.y) <= 1); if (p && p !== u) G.bdAct(s, "me", u.id, { k: "walk", x: p.x, y: p.y }); G.bdAct(s, "me", u.id, { k: "take", to: s.goalAt }); if (!s.over) G.bdEnd(s, "me"); continue; }
    let k = 0; while (k++ < 14 && !s.over && !s.settled) { const seq = G.aiStep(s, { who: "me", plan: kind, noise, rnd }); if (!seq) break; for (const [id, a] of seq) G.bdAct(s, "me", id, a); }
    if (s.over || s.settled) continue;
    if (s.mode === "walk") { const ev = []; G.bdAlarm(s, ev); continue; } G.bdEnd(s, "me");
  }
  return s.over === "win" && s.round <= 2;
}
// 剛起步、中期 × 很會算（亂數 0）、普通（24）× 每種過法
function early2(G, sc, runs) {
  const kinds = [...new Set((sc.ways || []).map(w => w.kind))], out = [];
  for (const stage of ["early", "mid"]) for (const noise of [0, 24]) for (const kind of kinds) {
    let w = 0; for (let i = 0; i < runs; i++) w += quick(G, sc, kind, stage, i, noise);
    out.push({ kind, stage, noise, rate: w / runs });
  }
  return out;
}

const machineOf = (G, sc) => { const m = sc.machine || (G.scBase(sc) || {}).machine; return m ? m.kind || true : null; };
module.exports = { gauge, early2, machineOf };

if (require.main === module) {
  const a = process.argv.slice(2), val = (k, d) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : d; };
  const files = a.filter((x, i) => !x.startsWith("--") && !["--runs", "--stage"].includes(a[i - 1]));
  if (!files.length) { console.error("要給場景檔：node tools/content/scene/scene_gauge.cjs 場景.json..."); process.exit(1); }
  const G = load(), runs = +val("--runs", 40), stages = val("--stage", "early,mid").split(","), NAMES = { push: "硬推", find: "找牠缺的", talk: "說話" }, STAGE = { early: "剛起步", mid: "中期", late: "後期" };
  const pct = v => Math.round(v * 100) + "%", out = [];
  for (const f of files) {
    const j = JSON.parse(fs.readFileSync(path.resolve(f), "utf8")), sc = j.cellarScene || j, bad = G.scCheck(sc);
    if (bad.length) { console.log(`${f}：格式不過（${bad[0]}）`); process.exitCode = 1; continue; }
    for (const stage of stages) {
      const t0 = Date.now(), rows = gauge(G, sc, stage, runs);
      out.push({ file: path.basename(f), stage, runs, machine: machineOf(G, sc), rows });
      if (!a.includes("--json")) console.log(`${path.basename(f)}　${STAGE[stage] || stage}${machineOf(G, sc) ? "" : "（這張沒有機關）"}　` + rows.map(r => `${NAMES[r.kind] || r.kind} 過${pct(r.win)} ${r.rounds.toFixed(1)}回 推機關${r.machine.toFixed(2)}次 壓到牠${r.hits.toFixed(2)}（連倒${r.chain.toFixed(2)}） 1回內贏${pct(r.r1)} 2回內贏${pct(r.r2)} 倒${r.down.toFixed(2)}`).join("｜") + `　（${((Date.now() - t0) / 1000).toFixed(0)} 秒）`);
    }
  }
  if (a.includes("--json")) console.log(JSON.stringify(out));
}
