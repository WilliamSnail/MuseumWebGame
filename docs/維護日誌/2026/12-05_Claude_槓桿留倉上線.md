---
日期: 2026-12-05 10:27:22
作者: Claude
AI: Claude Opus 5.5（Claude Code）
類型: 新功能
範圍: [shared/casino/stock_lev.js, shared/casino/stock_lev_text.js, shared/casino/fx.js, shared/casino/fx_text.js, shared/casino/copy.js, shared/stock/fx.js, shared/core/config.js, functions/casino/casino.js, functions/casino/copy.js, web/src/rooms/bank/ui_bank.js, web/src/rooms/bank/bank_fx.js, tools/check/comment_swallow.cjs, test/stock/casino_stock_hold.test.cjs, test/tools/comment_swallow.test.cjs]
PR: 無
版本: 2026.11.11-1
測試: npm test 全過；npm run build 成功；econ:check 過；測試 session 模擬器走完 10 步、每步帳差 0（分支 測試/留倉實測）
狀態: 待合併
相關: [docs/規劃/經濟/槓桿留倉規劃.md, docs/決定/0171-外匯市場.md, docs/決定/0172-槓桿留倉.md]
---

## 為什麼要改

> 「槓桿留倉可以開始做了」
>
> 「合併上線」

## 改了什麼

- 開倉可以選「留倉」：台股、美股照當沖的倍數（信用 4 級 5 倍），外匯最多 10 倍；館內股、集團股只能當沖
- 每晚 05:00 換日收過夜費：做多＝借的錢 × 利息＋部位 × 0.025%（持有成本），放空＝部位 × 借券費，外匯＝部位 × 0.01%；週末算 3 晚；籌碼不夠從保證金扣
- 跳空用開盤第一個價平倉；賠超過保證金的部分記成一筆借款（莊家或佩佩銀行準備金先墊給外面世界），還清前不能開新的留倉
- 台股留倉單平倉收一般證交稅 0.3%；美股留倉單開、平各多收 0.05% 手續費；除息時做多進場價減稅後股利、放空減全額
- 有留倉的錢包登記在 levHolds，copyTick 每 10 分鐘幫不上線的人掃一次（強平、停損停利、過夜費照時間順序）
- 台幣兩對週一台北 09:00 前不成交（外匯當沖也一樣）
- 跟單也跟留倉；跟單、帶單帳戶的跳空借款掛到主人名下（測試 12-05 修）
- 新檢查 tools/check/comment_swallow.cjs：行尾註解插在一行中間、把後面的程式吃掉（npm test 會擋）

## 怎麼確認的

- test/stock/casino_stock_hold.test.cjs 7 項、test/casino/fx.test.cjs 留倉一項
- 測試 session 用模擬器走完交接的 10 步，電腦、手機照過股票頁和外匯頁的留倉

## 還沒做、要注意

- 除權息消息除息日當天才抓到：放空在除息日開盤先平掉會逃掉股利，還沒回頭算
- 股票分割消息晚到時，進場價是舊單位
- 除權息、外匯週末跳空、真手機沒在模擬器走過
- 股票留倉不另加上限（翊文決定）：數值平衡算過最壞一晚莊家要墊很多，上線後看 levGapLoan

## 給下一個人

- 留倉部位多了 hold、cd（檢查到哪一天）、pend、nights、nf；非留倉單沒有這些欄位
- 改檔時行尾註解只能放在一行最後：這兩天吃掉過 else、usWhy、taxDue、整串 stockLev 設定
