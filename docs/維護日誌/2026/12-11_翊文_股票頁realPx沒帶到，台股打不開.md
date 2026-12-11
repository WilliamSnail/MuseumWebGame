---
日期: 2026-12-11 17:04:26
作者: 翊文
AI: Claude Opus 5.5（Claude Code）
類型: 修正
範圍: [web/src/rooms/bank/bank_stockview.js, web/src/rooms/bank/ui_bank.js, tools/check/check_imports.cjs]
PR: 無
版本: 2026.11.11-1
測試: check_imports 改好後先在沒修的程式上跑，抓到 bank_stockview.js:12 的 realPx；修好後 0 個問題。dev server 裡用台股資料（2330 台積電、market tw）直接呼叫 realBit，畫得出「真實 2330 台積電 1,085.5 元 ▲ 1.2%」，不再丟錯。假伺服器的股票 real 都是 null，整頁畫面重現不了。npm test 由 ship 跑。
狀態: 待合併
相關: []
---

## 為什麼要改

> 「翊文 12-11：玩家 Yuga 說進不去股票頁，翊文自己可以。client-errors 查到銀行頁「realPx is not defined」今天 5 次（最近 17:01）。」

## 改了什麼

- realPx 從 ui_bank.js 搬到 bank_stockview.js：12-10 股票卡重排把 realBit 搬過去卻沒帶它，有真實行情、又不是美股的股票（台股）一畫就丟錯，整頁打不開。翊文看的股票剛好沒碰到這一行
- check_imports 補一條：用到別的檔「沒 export 的頂層名字」又沒宣告、沒 import，也算錯（原本只抓有 export 的，所以漏掉）。瀏覽器本來就有的全域名字不算。全掃只抓到這一處
- 館方公告：股票頁打不開的問題修好了

## 怎麼確認的

- 正式站 fn-errors 最近 36 小時 0 則；只有前端錯

## 還沒做、要注意

- 上線後再跑 client-errors，確認新版本沒有 realPx 的錯
- check_imports 還沒有自己的測試（它固定掃整個專案）；這次是拿真的錯驗過

## 給下一個人

- 搬程式到新檔時，連它用到的小函式一起搬；現在 check_imports 會擋
