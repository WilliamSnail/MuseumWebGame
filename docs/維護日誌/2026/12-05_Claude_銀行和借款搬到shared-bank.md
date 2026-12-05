---
日期: 2026-12-05 11:54:13
作者: Claude
AI: Claude Opus 5.5（Claude Code）
類型: 文件
範圍: [shared/bank, shared/casino/wallet.js, shared/casino/core.js, test/bank, test/load_shared.cjs, functions/casino/casino.js, functions/discord/discord_play.js, shared/discord/play.js, web/src/rooms/casino/ui_casino.js]
PR: 無
版本: 2026.11.11-1
測試: npm test 全過、npm run build 成功
狀態: 待合併
相關: []
---

## 為什麼要改

> 「資料夾整理 A2（docs/規則/目標結構.md）。翊文 12-05：「另開 shared/bank/」——銀行、借款、館債搬 shared/bank/」

## 改了什麼

- shared/casino/ 的 bank、bond、invest、debt、advisor 搬到 shared/bank/（bank.js 改名 core.js），只搬位置
- 借款（跟 Yuga 借錢、分期、欠款去地下工作，加上原本寫在同一段的文化部資助）從 casino/wallet.js 拆成 shared/bank/loan.js；wallet.js 從 1,104 行變 756 行
- 「借」casBorrow 和 casRelief 留在 wallet：它們會發成就（casAchCheck），搬走會讓 loan.js 跟 wallet.js 互相 import
- wallet 和 loan 都要用的四個小工具（casIsObj、casNz、casAddDays、casDaysBetween）搬到 casino/core.js 並 export
- 從 wallet.js import 借款函式的地方（functions 的 casino、discord_play，shared 的 discord/play、advisor、debt，畫面 ui_casino）改從 bank/loan.js 拿；load_shared 的 ORDER 加 bank/loan.js（在 wallet 前面）
- 測試搬到 test/bank/，去掉 casino_ 前綴
- shared/README、目標結構、改名對照跟著改；重產檔案表

## 怎麼確認的

- check_imports（228 個模組，沒有繞圈、沒有漏 import）、repo_rules、doc_paths、esm_smoke 都過
- test/bank、test/casino、test/stock、test/discord 全部單跑都過

## 還沒做、要注意

- 沒在模擬器實際借錢、還錢（函式內容沒改，只換檔案）

## 給下一個人

- 拆檔用的一次性腳本沒進 repo（只用一次）；做法是：先列出區段和其他部分互相用到的名字，有互相用的就把那幾個留在原檔或往下層搬，避免繞圈
