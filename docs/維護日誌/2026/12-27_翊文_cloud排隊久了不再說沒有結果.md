---
日期: 2026-12-27 18:51:16
作者: 翊文
AI: Claude Sonnet 5.6（Claude Code）
session: 程式設計1
類型: 修正
範圍: [tools/check/cloud_check.cjs, tools/release/gh_lib.cjs, test/tools/cloud_wait.test.cjs, test/run_all.cjs, tools/README.md]
PR: 無
版本: 2026.11.11-1
測試: npm run quick、cloud_wait／cloud_check／gh_wait 三支測試通過；用 see 看過例子那一次。沒有真的送一次排很久的檢查
狀態: 待合併
相關: []
---

## 為什麼要改

npm run cloud 在 GitHub 上排隊久了，會印「沒有拿到結果」。那次後來跑完，其實過了。總 session 排的工作。

## 改了什麼

- 排隊的時間不算進 120 分鐘的上限，另外排超過 6 小時才放棄。排隊時每 5 分鐘印「還在排隊」
- 排隊超過 10 分鐘不再取消重按（重按會排到最後面，跑完的那幾份也白跑）
- 剛跑完紀錄抓不到時多抓幾次
- 沒有結果時分開說：還沒跑完、被取消、跑完了但紀錄抓不下來。都印網址
- 新的 npm run cloud -- see 編號：接著看已經按下去的那一次，不重按
- 文件改了：tools/README.md、docs/未來更新.md

## 怎麼確認的

- 假的查狀態函式：排很久、跑超過上限、整次說在跑但沒有一份在跑、紀錄晚幾秒才有
- npm run cloud -- see 例子那次的編號，印得出合起來的結果

## 還沒做、要注意

- 例子那次當時到底是紀錄抓不到，還是別的原因，查不到了：GitHub 上只看得到它跑完是過的。兩邊（等的時間、抓紀錄）都補了
- 固定動作（wf、fb）排隊超過 10 分鐘重按的做法沒有改

## 給下一個人

- 坑寫在：沒有新的，原因：只改等結果的工具，做法寫在 tools/README.md
