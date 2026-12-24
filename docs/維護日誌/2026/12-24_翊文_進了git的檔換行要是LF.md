---
日期: 2026-12-24 21:42:40
作者: 翊文
AI: Claude Sonnet 5.6（Claude Code）
session: 測試
類型: 文件
範圍: [tools/check/code_rules.cjs, test/bank/house_fund.test.cjs]
PR: 無
版本: 2026.11.11-1
測試: code_rules 和它的測試都過
狀態: 待合併
相關: []
---

## 為什麼要改

有一支檔整份變成 CRLF，改幾行看起來像整支重寫，別人併的時候整片衝突

## 改了什麼

- code_rules 第 24 條：git ls-files --eol 看到 crlf 或 mixed 就擋，訊息寫怎麼改
- test/bank/house_fund.test.cjs 轉成 LF

## 怎麼確認的

- 整份 repo 跑一次只有這一支，轉掉後 0 條

## 還沒做、要注意

- 路線圖不用寫：總 session 派的小事，當場做完

## 給下一個人

- 無。
