---
日期: 2026-12-05 11:57:53
作者: Claude
AI: Claude Opus 5.5（Claude Code）
類型: 文件
範圍: [test/sim, tools/dev/move_paths.cjs, tools/check/repo_rules.cjs, test/tools/doc_paths.test.cjs, test/tools/code_rules.test.cjs, AGENTS.md]
PR: 無
版本: 2026.11.11-1
測試: npm test 全過、npm run build 成功
狀態: 待合併
相關: []
---

## 為什麼要改

> 「資料夾整理 F 包第一部分（docs/規則/目標結構.md）：test/sim 平放 55 支，照系統分」

## 改了什麼

- test/sim/ 的 54 支模擬照系統分到 core、stock、bank、casino、cellar、coop、world、npc（跟 shared/ 同名）；lag_arb2、lag_arb3 改名 lag_arb_no_cooldown_sim、lag_arb_seconds_sim
- tools/dev/move_paths.cjs 再加一件：path.join(__dirname, "..", …) 後面寫死的字串照搬家前後的位置重算（搬到更深一層、兄弟檔搬走都會改）。配測試
- repo_rules：test/sim 第一層只放 README.md，新模擬要放子資料夾（配測試）
- AGENTS.md、test/sim/README.md 寫上新的分法

## 怎麼確認的

- 抽 9 支（各資料夾一支）跑短的參數都能跑；sim_fx 要先 --fetch 抓資料，跟搬之前一樣
- repo_rules、doc_paths、code_rules、index_cover 都過

## 還沒做、要注意

- 無。

## 給下一個人

- tools/dev、tools/content 分子資料夾是 F 包的下兩個 PR，會用到這次加的 __dirname 重算
