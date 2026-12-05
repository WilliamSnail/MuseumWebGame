---
日期: 2026-12-05 12:45:10
作者: Claude
AI: Claude Opus 5.5（Claude Code）
類型: 文件
範圍: [web/src/rooms/bank/ui_bank.js, web/src/rooms/bank/bank_demo.js, web/src/core/ui_core.js, web/src/core/ui_strip.js, web/src/core/boot.js, web/src/rooms/ui_rooms_collect.js, web/src/rooms/ui_rooms_play.js, tools/check/repo_rules.cjs]
PR: 無
版本: 2026.11.11-1
測試: npm test 全過、npm run build 成功、開發版 #bank、#fusion2 看過（手機寬度）
狀態: 待合併
相關: []
---

## 為什麼要改

> 「資料夾整理 H 包（docs/規則/目標結構.md）：翊文要確認三支超過 1,200 行的檔是不是允許的舊大檔，不是就拆。三支都在 repo_rules 的 BIG 白名單（11-20 以前就超過，只准變小）」

## 改了什麼

- ui_bank.js：示範資料 fakeBankHall（128 行）搬到 rooms/bank/bank_demo.js，1,300 → 1,172 行，從 BIG 白名單拿掉
- ui_core.js：「收藏列的數值和篩選」（collectionStrip 和它的小工具）和「視線」（trackGaze）兩段搬到 core/ui_strip.js，1,349 → 1,248 行。ui_core 自己不用這兩段，新檔 import ui_core、ui_core 不 import 它，不繞圈；用到的三支（boot、ui_rooms_collect、ui_rooms_play）改從 ui_strip 拿
- BIG 白名單：ui_core 上限改成 1,248；ui_bank 拿掉；fx_sound 不動
- 函式內容都沒改

## 怎麼確認的

- check_imports、repo_rules 過；npm run build 成功
- 開發版 #bank：示範資料照常畫出財報頁；#fusion2：收藏列 54 個元素、篩選都在、console 沒有錯誤

## 還沒做、要注意

- ui_core 剩下的段落彼此都有用到（狀態列、怪癖、存檔…），再拆要先重構，這次沒做
- fx_sound.js 是一整個聲音的閉包（sound = (() => { … })()），拆開要改閉包裡共用的變數；聲音 AI 聽不到，沒驗證不敢動

## 給下一個人

- 要再拆 ui_core：先用「區段和其他部分互相用到哪些名字」的分析（這次的拆檔腳本做法），只搬沒人反過來用的段落
