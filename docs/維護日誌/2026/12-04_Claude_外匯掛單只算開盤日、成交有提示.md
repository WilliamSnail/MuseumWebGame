---
日期: 2026-12-04 22:15:58
作者: Claude
AI: Claude Opus 5.5（Claude Code）
類型: 修正
範圍: [shared/stock/fx_trade.js, shared/stock/lev.js, shared/stock/lev_text.js, web/src/rooms/bank/bank_fx.js, test/stock/fx_trade.test.cjs]
PR: 無
版本: 2026.11.11-1
測試: npm test 全過；npm run build 成功
狀態: 待合併
相關: [docs/決定/0171-外匯市場.md, docs/規劃/經濟/外匯規劃.md]
---

## 為什麼要改

> 「只算開盤日」

## 改了什麼

- 外匯掛單的有效天數只算開盤日：週五掛 2 天，到下週一（原本算日曆天，週五掛 2 天只剩週五能成交）
- 畫面寫「有效幾個開盤日（週末不算）」
- 排隊的開倉成交了寫一句（開在哪個匯率、保證金、強平匯率）；排隊的平倉成交了寫一句（匯率、拿回多少）。原本只有失敗才有提示（測試 12-04）

## 怎麼確認的

- test/stock/fx_trade.test.cjs 加一項：週五掛 2 天到期日是下週一、開倉和平倉成交都有提示

## 還沒做、要注意

- 外匯頁右邊的信用卡寫股票槓桿的數字：交給美術統籌

## 給下一個人

- 無。
