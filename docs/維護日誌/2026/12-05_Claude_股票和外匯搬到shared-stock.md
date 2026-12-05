---
日期: 2026-12-05 11:34:42
作者: Claude
AI: Claude Opus 5.5（Claude Code）
類型: 文件
範圍: [shared/stock, shared/casino, test/stock, test/load_shared.cjs, functions/casino, functions/stock, web/src/rooms/bank, tools/dev/move_paths.cjs, docs/規則/目標結構.md]
PR: 無
版本: 2026.11.11-1
測試: npm test 全過、npm run build 成功
狀態: 待合併
相關: []
---

## 為什麼要改

> 「翊文 12-05：「好好修好整合好，讓之後也能照著好讀的結構繼續做」；股票、槓桿、外匯的規則以前散在 shared/casino/，shared/stock/ 只有算術和字。決定：「另開 shared/bank/」，股票、槓桿、外匯搬 shared/stock/」

## 改了什麼

- shared/casino/ 的 stock、stock_in、stock_grp、stock_lev、stock_lev_text、fx、fx_text、credit、trade_log 搬進 shared/stock/，改名 out、in、grp、lev、lev_text、fx_trade、fx_text、credit、trade_log（fx.js 已經是外匯算術，所以買賣那支叫 fx_trade）。只搬位置、改 import，函式名字和行為都沒動
- test/stock/casino_stock*.test.cjs 去掉 casino_ 前綴；test/casino/fx.test.cjs 搬到 test/stock/fx_trade.test.cjs
- test/load_shared.cjs 的 ORDER 換新路徑，順序不變；fb_task 的固定動作也換
- tools/dev/move_paths.cjs 加兩件：程式的相對 import 照搬家前後的位置重算；搬完自動在 docs/規則/改名對照.md 加幾行。配測試
- 新文件 docs/規則/目標結構.md：九包的計畫和進度表，翊文看過、★ 的都決定了；未來更新加一行
- 重產 docs/規則/檔案表.md

## 怎麼確認的

- check_imports、repo_rules、doc_paths 都過；test/stock 全部、casino_bank、copy 單跑都過
- grep 過沒有剩下指到舊路徑的 casino/stock*.js、casino/fx*.js

## 還沒做、要注意

- 無。

## 給下一個人

- shared 裡面 casino/ 和 stock/ 兩個資料夾會互相 import（wallet 用 stock/in、stock/out 用 casino/core）。這是資料夾層級，檔案之間沒有繞圈，check_imports 不擋
- 日誌內文的舊路徑由 move_paths 一起換了；查舊名看 docs/規則/改名對照.md
