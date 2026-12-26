# 模擬腳本

數值模擬都放這裡（11-20 架構整理，從 test/ 收進來）。比較久，不在 npm test 裡跑；改數值時自己跑，例如：

```
node test/sim/core/sim.cjs 1000        # 節奏
node test/sim/core/sim_san.cjs 1000    # 理智
node test/sim/cellar/sim_cellar.cjs 100  # 舊的房間（現在只有劇情的房間、試煉用同一套算法；新的地下看下面）
node test/sim/casino/sim_casino.cjs      # 賭場
```

12-05 起照系統分子資料夾（跟 shared/ 同名）：`core/`（節奏、理智、每日任務）、`stock/`（股票、外匯、跟單、套利）、`bank/`、`casino/`（賭場、莊家、GDP、藝術市場）、`cellar/`（地下收藏庫、打怪）、`world/`（已知世界、集團、政府帳）、`npc/`（NPC 在場、房間人數）。新模擬放進對的資料夾，名字不用數字結尾（舊的 lag_arb3 改成 lag_arb_seconds）。

新的地下（決定 0207）的模擬在 `tools/content/scene/`：`party_play.cjs`（幾個人一起下去）、`scene_bench.cjs`（改數字前後、帶道具和帽子差多少）、`scene_play.cjs`（一場的三種過法），說明在 `tools/README.md`。

每支開頭的註解寫了用法和參數。跑超過一分鐘的開頭要接排隊（`heavy.low(); heavy.waitTurn("模擬 名字")`，照 `casino/sim_gdp.cjs`），規矩看 [session分工](../../docs/操作/session分工.md)。模擬要用 `core/load.cjs` 載入（它設好伺服器祕密；直接用上一層的 `load_shared.cjs` 價和景氣不會動）。
