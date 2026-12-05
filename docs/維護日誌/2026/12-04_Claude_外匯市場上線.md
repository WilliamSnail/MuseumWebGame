---
日期: 2026-12-04 20:50:37
作者: Claude
AI: Claude Opus 5.5（Claude Code）
類型: 新功能
範圍: [shared/stock/fx.js, shared/stock/fx_trade.js, shared/stock/fx_text.js, shared/stock/lev.js, shared/casino/copy.js, shared/casino/book.js, shared/core/config.js, functions/stock/stock_fx.js, functions/casino/casino.js, functions/casino/copy.js, test/stock/fx_trade.test.cjs]
PR: 無
版本: 2026.11.11-1
測試: npm test 全過；npm run build 成功；econ:check 過；模擬器實測十步（測試 session，見 12-04_測試_外匯模擬器實測）
狀態: 待合併
相關: [docs/規劃/經濟/外匯規劃.md, docs/維護日誌/2026/12-04_測試_外匯模擬器實測.md, docs/決定/0171-外匯市場.md]
---

## 為什麼要改

> 「能夠再加入外匯交易市場嗎」
>
> 「外匯做好就上線」
>
> 「實測過了就直接上線」

## 改了什麼

- 銀行新頁籤「外匯（FX）」：美元／台幣、日圓／台幣、歐元／美元、美元／日圓四對，照真實匯率每分鐘更新；走勢圖有今天、5／15／60 分 K、日 K
- 只有槓桿：0 級 20 倍、1 級 30 倍、2 級 40 倍、3 級以上 50 倍；保證金剩三成強平；05:00 換日自動平倉
- 週一到週五 24 小時，週六、週日休市；掛單選 1～7 天
- 下單、平倉、掛單、停損停利、強平一律用「下一個真的抓到的價」成交（數值平衡 12-04 的洞）
- 排隊的開倉和掛單先鎖保證金＋價差（w.fx.hold，記帳算 bkHeld）：測試 12-04 在模擬器重現了「排了之後把籌碼存銀行、成交時失敗＝免費取消」，這次補上
- 跟單也跟外匯，倍數照跟單者自己的信用
- 匯率由每分鐘的 copyTick 順便抓（CNBC，抓不到退 Yahoo），不開新排程

## 怎麼確認的

- npm test 全過、build 成功、econ:check 過
- test/stock/fx_trade.test.cjs 13 項：下一個新價成交、不能免費取消、強平線、掛單、換日、跟單、鎖保證金
- 測試 session 用 Firebase 模擬器走完交接的十步，電腦 2140×1440、手機 375×740 照過外匯頁籤

## 還沒做、要注意

- 排隊的開倉、平倉成交了沒有提示（測試 12-04）
- 外匯頁籤右邊的信用卡寫的是股票槓桿的倍數和本金上限
- 掛單天數算日曆天：週五掛 2 天，實際只有週五能成交
- 正式站真的有人下單之後要看：每分鐘抓價有沒有斷、casBookGap 還是 0

## 給下一個人

- 外匯每分鐘的價不在莊家文件：在 stocksFx/latest，playCore 用 casFxApply 掛在 house._fx，而且要在第一次 casLevSweep 之前
- 鎖的錢在 w.fx.hold，永遠由 q、o 的 lock 加總算出來；新加會移除排隊單、掛單的地方要先 casFxRelease
