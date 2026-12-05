---
日期: 2026-12-05 13:23:53
作者: Claude
AI: Claude Opus 5.5（Claude Code）
類型: 文件
範圍: [tools/check/repo_rules.cjs, test/tools/code_rules.test.cjs, AGENTS.md, docs/規則/README.md, docs/操作/README.md, docs/規則/目標結構.md, docs/未來更新.md, test/web/fx_node_check.cjs, test/web/lobby.test.cjs]
PR: 無
版本: 2026.11.11-1
測試: npm test 全過、npm run build 成功
狀態: 待合併
相關: [docs/規則/目標結構.md, docs/決定/0175-資料夾結構以目標結構文件為準.md]
---

## 為什麼要改

> 「資料夾整理 I 包（最後一包）。翊文 12-05：「好好修好整合好，讓之後也能照著好讀的結構繼續做」；主 session 轉述：新規則寫成檢查，讓之後新增的東西自動照結構走，AGENTS.md 第 4 節同步改短」

## 改了什麼

- repo_rules 加四條檢查（配測試）：資料夾名、css、測試檔不用數字結尾（週、日期、備用週序號除外）；docs 第二層只准規劃、規則、操作、素材、決定、維護日誌；有 README.md 的資料夾不另開「索引.md」；test/ 和 test/sim/ 的子資料夾名要對得上 shared/ 的系統名（test/ 另外可以有 tools、web、sim、content）。content 第一層只放 README.md
- 要有 README 的資料夾加 docs/規則、docs/操作、docs/素材、test/sim；docs/規則、docs/操作 補一份短的 README
- 檢查抓到的兩個舊檔順手改：test/fx/node-check.cjs → test/web/fx_node_check.cjs（測的是 web/src/fx）、test/web/lobby2.test.cjs → test/web/lobby.test.cjs
- AGENTS.md 第 4 節「命名和放哪」改成指到 docs/規則/目標結構.md，只留重點；AGENTS.md 從約 1.2 萬字元縮到 9,684（規定一萬以內）
- 目標結構.md 改成「現行的結構」；未來更新留一行：ui_core、fx_sound 還在大檔白名單

## 怎麼確認的

- repo_rules 對現在的 repo 全過；新檢查的測試各放了該擋和不該擋的例子
- code_rules、doc_paths、doc_fresh、index_cover 都過

## 還沒做、要注意

- 無。

## 給下一個人

- 新資料夾、新測試資料夾名要對得上 shared 的系統名；真的要開新類別，改 repo_rules 的 TEST_EXTRA 或 DOCS_DIRS 並在 PR 說明為什麼
