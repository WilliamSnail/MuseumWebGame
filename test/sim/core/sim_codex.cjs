// 圖鑑收得多慢（12-24 數值平衡，圖鑑室重新規劃用）：node test/sim/core/sim_codex.cjs [次數]
// 心情、顏色、帽子、姿勢玩家自己選（320 種），稀有度擲骰。假設玩家每次都挑「還缺的稀有度加起來最容易擲到」的那一種（最有效率的收法，真的玩家只會更慢）。
// 兩種骰子：不花心情；花心情往下壓（比例取自 sim.cjs）。沒算送人、融合換來的。
const { load } = require("../../load_shared.cjs");
const G = load();
const RUNS = +process.argv[2] || 20;
const DIST = { 不花心情: [0.02, 0.10, 0.28, 0.57], 花心情壓低: [0.089, 0.028, 0.25, 0.60] }; // 傳說、超稀有、稀有、普通；剩下是失敗作
const COMBOS = G.CORE_CATS.filter(c => c !== G.ROLLED).reduce((n, c) => n * G.baseOpts(c).length, 1);
function run(dist, perDay, seed) {
  const rng = G.mulberry32(seed), has = Array.from({ length: COMBOS }, () => 0); // 每一種做過哪幾個稀有度（位元）
  const weight = m => dist.reduce((s, p, i) => s + (m & (1 << i) ? 0 : p), 0);
  const n = [0, 0, 0, 0], mark = {};
  let cells = 0, day = 0, makes = 0;
  while (cells < COMBOS * 4 && day < 20000) {
    day++;
    for (let k = 0; k < perDay; k++) {
      let best = 0, bw = -1;
      for (let c = 0; c < COMBOS; c++) { const w = weight(has[c]); if (w > bw) { bw = w; best = c; } }
      let x = rng(), r = -1;
      for (let i = 0; i < 4; i++) { if (x < dist[i]) { r = i; break; } x -= dist[i]; }
      makes++;
      if (r >= 0 && !(has[best] & (1 << r))) { has[best] |= 1 << r; cells++; n[r]++; }
    }
    for (const [k, ok] of [["一半", cells >= 640], ["九成", cells >= 1152], ["傳說級全收", n[0] >= COMBOS], ["全收", cells >= 1280]]) if (ok && !mark[k]) mark[k] = day;
    for (const d of [30, 90, 180]) if (day === d) mark["第 " + d + " 天幾格"] = cells;
  }
  return mark;
}
console.log(`牆上 ${G.CORE_TOTAL} 格（${COMBOS} 種 × 4 個稀有度），${RUNS} 次平均`);
for (const [name, dist] of Object.entries(DIST)) for (const perDay of [3, 8, 20]) {
  const rs = Array.from({ length: RUNS }, (_, i) => run(dist, perDay, 100 + i));
  const avg = k => (rs.every(r => r[k]) ? Math.round(rs.reduce((s, r) => s + r[k], 0) / RUNS) : "—");
  console.log(`${name}、一天 ${perDay} 隻：${["第 30 天幾格", "第 90 天幾格", "第 180 天幾格"].map(k => k + " " + avg(k)).join("，")}｜收滿一半 ${avg("一半")} 天、九成 ${avg("九成")} 天、傳說級 320 格 ${avg("傳說級全收")} 天、全部 ${avg("全收")} 天`);
}

// ---------- 甲（翊文 12-24 選的）：320 種長相。巫師帽、皇冠那一半要帽子，一頂做兩隻要 1 塊帽布修 ----------
// 打開那天巫師帽、皇冠各送 1 頂＝先有 4 隻不花帽布。帽布不夠的那天先做不用帽布的長相。沒算地下磨掉的、融合、失敗作。
{
  const make = G.NUM.hats.make / 100, mend = G.NUM.hats.mend, per = make * mend, free = (100 / G.NUM.hats.make) * 2;
  const HAT = COMBOS / 2; // 4 頂裡有 2 頂要帽布
  console.log(`\n甲：${COMBOS} 種長相全亮要幾天（帽布：簽到 ${G.NUM.hats.give.sign}、每日任務 ${G.NUM.hats.give.task}、地下走贏 ${G.NUM.hats.give.win}，一天）`);
  for (const perDay of [3, 8, 20]) for (const cloth of [1, 2, 3]) {
    let hat = 0, other = 0, bank = 0, spare = free, day = 0;
    while (hat + other < COMBOS && day < 2000) {
      day++; bank += cloth;
      for (let k = 0; k < perDay && hat + other < COMBOS; k++) {
        if (hat < HAT && (spare >= 1 || bank >= per)) { if (spare >= 1) spare--; else bank -= per; hat++; }
        else if (other < COMBOS - HAT) other++;
      }
    }
    console.log(`  一天做 ${perDay} 隻、帽布 ${cloth} 塊：${day} 天（不看帽布是 ${Math.ceil(COMBOS / perDay)} 天）`);
  }
  // 舊玩家上線那天補發：手上有 k 格（1,280 裡隨便收的），大概幾個小頁已經滿
  console.log("\n上線那天已經滿的小頁（格子是隨便收的；照頁收的人會多一點，最多 16）");
  for (const k of [150, 300, 500, 700, 900]) { const f = 1 - Math.pow(1 - k / G.CORE_TOTAL, 4); console.log(`  收藏 ${k}：亮 ${Math.round(f * COMBOS)} 種長相，滿的小頁約 ${(16 * Math.pow(f, 20)).toFixed(1)}`); }
}
