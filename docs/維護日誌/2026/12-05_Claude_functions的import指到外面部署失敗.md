---
日期: 2026-12-05 12:13:37
作者: Claude
AI: Claude Opus 5.5（Claude Code）
類型: 修正
範圍: [functions/casino/casino.js, functions/discord/discord_play.js, tools/check/repo_rules.cjs, test/tools/code_rules.test.cjs]
PR: 無
版本: 2026.11.11-1
測試: npm test 全過、npm run build 成功、把 functions/ 單獨複製出來（像部署的容器）載得起 index.js
狀態: 待合併
相關: []
---

## 為什麼要改

> 「PR 1202（銀行搬到 shared/bank/）合併後部署失敗：所有 Functions 的新版本容器起不來（Container Healthcheck failed），正式站還在跑舊版本」

## 改了什麼

- 原因：A2 改 import 的腳本把 functions/casino/casino.js、functions/discord/discord_play.js 寫成 "../../shared/bank/loan.js"（repo 的 shared/），部署只上傳 functions/，要用 "../shared/bank/loan.js"（functions/shared/ 的那份）。本機 repo 裡兩份都在，所以測試都過
- 改回 ../shared/
- 新檢查（repo_rules）：functions/ 的 import 不准指到 functions/ 外面（配測試）

## 怎麼確認的

- 把 functions/ 單獨複製到暫存資料夾：修之前 import index.js 會 ERR_MODULE_NOT_FOUND，修之後載得起來

## 還沒做、要注意

- 無。

## 給下一個人

- shared 的檔案搬家以後，functions 裡的 import 一定是 ../shared/…；這次的檢查會擋
