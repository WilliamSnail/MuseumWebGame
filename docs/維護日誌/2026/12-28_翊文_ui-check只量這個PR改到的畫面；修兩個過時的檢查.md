---
日期: 2026-12-28 17:39:55
作者: 翊文
AI: Claude Sonnet 5.6（Claude Code）
session: 程式設計2
類型: 修正
範圍: [tools/check/changed_screens.cjs, .github/workflows/ui-check-label.yml, tools/check/ui_states.cjs]
PR: 無
版本: 2026.11.11-1
測試: changed_screens.test.cjs、cloud_check.test.cjs、send.test.cjs
狀態: 待合併
相關: []
---

## 為什麼要改

量全部畫面跟別的檢查搶位子時，跑了將近一小時還沒完。

點擊檢查裡「買完東西回賭場」那種一直沒過：分頁改名叫精品部、刷卡還沒演完時按分頁不算。是檢查舊了，遊戲沒壞。

## 改了什麼

- 只改到某一間房的檔就只量那間；認不出來的量全部；沒改到畫面直接留言。留言寫量了哪些。
- 「有沒有動到畫面」跟 send 共用。
- 文件改了：改了 docs/操作/一起開發.md、tools/README.md

## 怎麼確認的

- 桌機：買完回賭場那種重跑兩個大小都過。
- 大標誌、同桌那兩種桌機會過，GitHub 上那次沒過的原因還沒查清楚。
- 找過工具：tools/dev/send.cjs 只判斷有沒有動到畫面，沒有「改到哪些畫面」的算法；tools/check/redraw_cost.cjs、tools/release/deploy_gate.cjs 做的是別的事
- 好不好玩：不適用：只是開發工具

## 還沒做、要注意

- 合併前在 GitHub 上貼標籤實跑一次看時間和留言。

## 給下一個人

- 坑寫在：沒有新的，原因：改的是檢查，寫在檢查的註解裡
