---
日期: 2026-12-01 22:11:29
作者: Claude
AI: Claude Opus 5.5（Claude Code）
類型: 新功能
範圍: [shared/casino/copy.js, shared/casino/copy_text.js, functions/casino/copy.js, functions/casino/casino.js, functions/index.js, shared/casino/book.js, shared/casino/bank.js, shared/core/config.js, web/src/rooms/bank/bank_copy.js, test/casino/copy.test.cjs, test/sim/stock/sim_copy.cjs]
PR: 無
版本: 2026.11.11-1
測試: npm test 全過；npm run build 成功；npm run ui:check（美術統籌）；node test/sim/stock/sim_copy.cjs holes 修得到的都擋住；模擬器兩帳號實測 9 步都過（測試 session，npm run qa:copy）
狀態: 待合併
相關: []
---

## 為什麼要改

> 「12-01 翊文：「可以設計像etoro那樣玩家跟玩家跟單的方式嗎」；帶單抽成選 A（抽一成，最高水位）；「應該在銀行界面也可以開關，看怎麼整合」；「完成後就上discord公告」。」

## 改了什麼

- 規則（shared/casino/copy.js）：帶單帳戶、跟單帳戶是錢包裡的小錢包，直接用現有的股票、零碎股、槓桿規則；照比例跟館外現股和槓桿；抽成照最高水位、只從跟單帳戶付，不夠記成欠的；帶單報酬用每單位淨值算；停損、停止、帶單者關掉都會自動賣光結束。
- 伺服器（functions/casino/copy.js）：casinoCopy 動作；copyTick 每分鐘同步、每週一結抽成（兩個錢包同一個交易）；playCore 每次碰到帶單者就寫公開快照 copyLeads。
- 帳本、淨值都算進小錢包（casBookGap 守恆）。
- 畫面（美術統籌）：銀行「跟單」頁籤、館友證同一個開關、規則與小提示一頁、假伺服器 #bank:跟單。
- 數值平衡：test/sim/stock/sim_copy.cjs、econ:check 加跟單的數字檢查；找到的洞修掉了（重複抽成、滿倉逃抽成、報酬作假、同分鐘換倉、信用、欠錢開槓桿、停止要等 10 分鐘）。
- 測試 session：提示送得到玩家、npm run qa:copy 實測腳本。

## 怎麼確認的

- 跟單測試 8 項、全部 npm test、build 都過。
- 模擬器兩個帳號走完帶單、跟單、照比例跟、平倉跟著平、抽成、停止、關掉，9 步都過。
- 假伺服器的跟單頁籤電腦、手機都照過。

## 還沒做、要注意

- 正式站還沒有人真的用過：第一次 copyTick、第一個週一的抽成結算要看。
- 持有成本在現金是 0 的帳戶不收，是舊行為，還沒定要不要改。
- 跟單帳戶不能只拿出一部分錢（要拿就整個停止）；帶單帳戶不能掛單。

## 給下一個人

- copyTick 每分鐘跑，沒有人跟單時只讀一次 copyLinks 就結束。跟的人多了，每分鐘的交易都會碰莊家文件，注意有沒有互相搶。
