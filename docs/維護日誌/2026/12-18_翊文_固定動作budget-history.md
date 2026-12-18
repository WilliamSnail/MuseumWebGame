---
日期: 2026-12-18 15:46:23
作者: 翊文
AI: Claude Opus 5.5（Claude Code）
類型: 伺服器
範圍: [tools/fb/fb_task.cjs, tools/fb/fb_run.cjs, .github/workflows/firebase-task.yml, test/tools/fb_task.test.cjs, docs/操作/伺服器除錯.md, docs/決定/0158-只讀的固定動作AI自己跑.md]
PR: 無
版本: 2026.11.11-1
測試: npm test 全過；budget-history 用假日報測過（壞的日報、平均、來源合計）；正式站要合併後才按得到
狀態: 待合併
相關: [docs/決定/0158-只讀的固定動作AI自己跑.md, docs/操作/伺服器除錯.md]
---

## 為什麼要改

> 「查清楚再調（12-18，翊文問拚經濟多久把博物館資金用完）」

## 改了什麼

- 新的只讀固定動作 budget-history：最近 N 天（1～60，預設 30）的日報，每天博物館資金剩多少、那天進出、每個來源；最後印平均每天和每個來源合計。決定 0158 的只讀清單加上它。

## 怎麼確認的

- test/tools/fb_task.test.cjs 加兩條：天數的檢查、假日報的輸出。
- 好不好玩：不適用：只加查正式站的工具

## 還沒做、要注意

- 無。

## 給下一個人

- 每個來源的意思看 shared/casino/report.js 的 casBooksView 和 CAS_BOOK_POOL；econWin 是拚經濟撥款。
