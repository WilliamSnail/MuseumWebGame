// 佩佩賽跑的隨機賽道（shared/casino/race_track.js，決定 0270）。跑法：node test/casino/race_track.test.cjs
const assert = require("assert");
const { load } = require("../load_shared.cjs");
const G = load();
let fails = 0, n = 0;
const T = (name, fn) => { n++; try { fn(); } catch (e) { fails++; console.log("FAIL", name, "\n   ", e.message); } };
const key = t => t.cells.map(c => c[0]).join(""); // flat／turn／up／down 各取第一個字

// 鎖住第 1 版：改尺寸或算法會讓同一個種子變成另一條，正在跑的那場會對不起來。要改就加版本，不要改這裡
const LOCK = {
  1: {
    1: "ffffffffffffuuuuuuuuuffttfffffttddddffttfffffuuuuuuuufffftffttftfffffffffffttfffffffddddttffffffffffff",
    2: "fffffttfffttfttfffffftuuuuuuuuuuufddddttdffttffffffff",
    3: "ffffffffftfuuuuuuuuuuuuffffffffttfffffffffffffttddffttffffffff",
    4: "fffffffffffffttffffuuuuuuuuuuutfffffffffftfttfffdddttfffttuuuuuuuufffff",
    5: "ffffffffffffttddddfffttfffffuuuuuuuutffffttttffffttftffffuuuuuuuuffffffttdttttfffffffffffffttfffffffff",
    6: "ffffuuuuuuuuuuuufffffffttftdttfffttfttfffttftfffffffff",
    7: "fffffttffffffffttffffftfffuuuuuuuuffffttfttfffffttfffffffttddttttfffffffffffffffttddddffuuuuuuuuuuuffffff",
    8: "fffffttdtddddttfuuuuuuuuttffffffffffftfuuuuuuuuffffttffffffttffffttffffttdtffffttttffffttffffffff",
    9: "fffffffffffffffttttfffffffffffuuuuuuuuuufftfffffffttfttfttdtdfttfffffffffff",
    10: "fffffffftfttftuuuuuuuuffttfffttdttddfftffffffffffffftfffffffttfffffffffff",
    11: "fffffffttffffffuuuuuuuuuuuutfttttfttffttddddffffttffffffff",
    12: "fffuuuuuuuufttffffffffffttffffffttffftffffttfffffttdttttffffffftuuuuuuuuufffffttfttddddfffffff",
  },
};

T("同一個種子兩次一樣；每一版種子 1～12 的 L 和 cells 鎖住", () => {
  for (const [ver, seeds] of Object.entries(LOCK)) {
    assert.strictEqual(Object.keys(seeds).length, 12, "版本 " + ver);
    for (const [seed, want] of Object.entries(seeds)) {
      const t = G.casTrackMake(+seed, { ver: +ver });
      assert.strictEqual(key(t), want, `版本 ${ver} 種子 ${seed} 變了：要改賽道就加一版，不要改舊的`);
      assert.strictEqual(t.L, want.length);
    }
  }
  assert.ok(LOCK[G.CAS_TRACK_VER], "新版本也要鎖幾條");
  assert.strictEqual(key(G.casTrackMake(5)), key(G.casTrackMake(5, { ver: G.CAS_TRACK_VER })));
  assert.throws(() => G.casTrackMake(1, { ver: 999 }), /沒有這一版/);
});
T("2,000 條都做得出來：L 在範圍裡、cells 長度＝L、頭尾沒有坡", () => {
  const o = G.CAS_TRACK_OPTS[G.CAS_TRACK_VER];
  let fallback = 0;
  for (let seed = 0; seed < 2000; seed++) {
    const t = G.casTrackMake(seed);
    assert.ok(t.L >= o.Lmin && t.L <= o.Lmax && t.cells.length === t.L, "seed " + seed);
    assert.ok(t.cells.every(c => c === "flat" || c === "turn" || c === "up" || c === "down"), "seed " + seed);
    assert.ok(![...t.cells.slice(0, 3), ...t.cells.slice(-5)].some(c => c === "up" || c === "down"), "起跑和衝線前不能有坡 " + seed);
    fallback += t.fallback;
  }
  assert.ok(fallback < 20, "用保底形狀的太多 " + fallback);
});
T("不撞：交叉以外的兩段走廊不重疊；交叉上下差一個橋高；頭 5 格、最後 8 格是直的", () => {
  const o = G.CAS_TRACK_OPTS[G.CAS_TRACK_VER];
  let crossed = 0;
  for (let seed = 0; seed < 300; seed++) {
    const t = G.casTrackMake(seed), g = t.geom, u = t.cellLen, step = 0.3, m = Math.floor(t.length / step), near = Math.PI * g.R + (g.S - 2 * g.R) + 0.1, P = [];
    for (let k = 0; k <= m; k++) P.push(t.at(k * step / u));
    for (let a = 0; a <= m; a++) for (let b = a + 1; b <= m; b++) {
      const A = P[a], B = P[b], dx = A.x - B.x, dy = A.y - B.y;
      if (dx * dx + dy * dy >= g.width * g.width - 1e-6) continue;
      let d = (b - a) * step; if (t.closed) d = Math.min(d, t.length - d);
      if (d <= near) continue;
      assert.ok(t.crossings.some(c => Math.hypot(A.x - c.x, A.y - c.y) < g.S && Math.hypot(B.x - c.x, B.y - c.y) < g.S), "seed " + seed + " 走廊撞在一起");
    }
    for (const c of t.crossings) {
      let lo = Infinity, hi = -Infinity;
      for (let k = -20; k <= 20; k++) { const half = g.width / 2 / u * k / 20; lo = Math.min(lo, t.at(c.over + half).h); hi = Math.max(hi, t.at(c.under + half).h); }
      assert.ok(lo - hi >= o.bridge - 1e-6, "seed " + seed + " 橋不夠高 " + (lo - hi)); crossed++;
    }
    for (const [from, to] of [[0, 5], [t.L - 8, t.L - 0.001]]) for (let d = from; d <= to; d += 0.5) assert.ok(Math.abs(t.at(d).方向角 - t.at(from).方向角) < 1e-9, "seed " + seed + " 第 " + d + " 格不直");
  }
  assert.ok(crossed > 100, "交叉太少，橋沒有測到 " + crossed);
});
T("坡要感覺得到：上坡一段至少 8 格、每條至少一段、80 格以上至少兩段", () => {
  const o = G.CAS_TRACK_OPTS[G.CAS_TRACK_VER];
  for (let seed = 0; seed < 600; seed++) {
    const t = G.casTrackMake(seed), ups = t.slopes.filter(s => s.dir > 0);
    assert.ok(ups.length >= (t.L >= o.two ? 2 : 1), "seed " + seed + " 上坡 " + ups.length);
    for (const s of ups) assert.ok(s.cells >= o.climb[0] && s.cells <= o.climb[1], "seed " + seed + " 一段 " + s.cells);
    assert.strictEqual(t.cells.filter(c => c === "up").length, ups.reduce((a, s) => a + s.cells, 0), "seed " + seed);
  }
});

console.log(fails ? `隨機賽道：${fails} 項沒過` : `隨機賽道：${n} 項都過`);
process.exit(fails ? 1 : 0);
