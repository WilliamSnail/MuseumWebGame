// 機關房量法：剛起步、中期兩種隊伍，每種過法各試走幾場，看過關率、回合、書架被推幾次。
//   node tools/content/scene/scene_gauge.cjs 場景.json... [--runs 40] [--stage early,mid] [--json]
// 只給方向和強度；好不好玩要人審。跟 scene.cjs 的 judge 一樣的地方：常設場景（r- 開頭）分 10 天的擺法試。
const fs = require("fs"), path = require("path");
const { load } = require("../../../test/load_shared.cjs");
const P = require("./scene_play.cjs");

function gauge(G, sc, stage, runs) {
  const kinds = [...new Set((sc.ways || []).map(w => w.kind))];
  const days = /^r-/.test(sc.id || "") ? Array.from({ length: 10 }, (_, i) => G.scDaily(sc, G.addDays("2027-01-04", i))) : [sc];
  const each = Math.ceil(runs / days.length);
  return kinds.map(kind => {
    const l = days.map(x => P.trial(G, x, kind, stage, each, 1)), avg = f => l.reduce((a, t) => a + f(t), 0) / l.length;
    return { kind, win: avg(t => t.win), rounds: avg(t => t.rounds), san: avg(t => t.san), down: avg(t => t.down), machine: avg(t => (t.acts.machine || 0) / each) };
  });
}

const machineOf = (G, sc) => { const m = sc.machine || (G.scBase(sc) || {}).machine; return m ? m.kind || true : null; };
module.exports = { gauge, machineOf };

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
      if (!a.includes("--json")) console.log(`${path.basename(f)}　${STAGE[stage] || stage}${machineOf(G, sc) ? "" : "（這張沒有機關）"}　` + rows.map(r => `${NAMES[r.kind] || r.kind} 過${pct(r.win)} ${r.rounds.toFixed(1)}回 推機關${r.machine.toFixed(2)}次 倒${r.down.toFixed(2)}`).join("｜") + `　（${((Date.now() - t0) / 1000).toFixed(0)} 秒）`);
    }
  }
  if (a.includes("--json")) console.log(JSON.stringify(out));
}
