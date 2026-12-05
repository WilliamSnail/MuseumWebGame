---
日期: 2026-12-04 21:34:18
作者: Claude
AI: Claude Opus 5.5（Claude Code）
類型: 新功能
範圍: [web/src/rooms/bank/bank_fx_flags.js, web/src/rooms/bank/bank_fx.js, web/src/css/rooms/bank/bank_fx.css]
PR: 無
版本: 2026.11.11-1
測試: npm test 全過；npm run build 成功；假伺服器 #bank:外匯:pos 照電腦 2140×1440、手機 375×740
狀態: 待合併
相關: []
---

## 為什麼要改

> 「FX幣值的部分可以再增加國旗嗎」

## 改了什麼

- 外匯頁的四對報價、我的部位、掛著的單，貨幣對名字前面加兩面小國旗（美國、台灣、日本、歐盟）
- 國旗是自己畫的簡化 SVG：Windows 的瀏覽器不畫國旗 emoji（會變成 US 兩個字母）
- 順便改掉兩句過時的說明：掛單現在會先扣住保證金和價差（PR 1184 起），原本寫「不先扣錢」

## 怎麼確認的

- 假伺服器照電腦和手機畫面，四對都有國旗、沒有擠版

## 還沒做、要注意

- 跟單頁籤裡帶單帳戶的外匯也用同一支 bank_fx.js，會一起有國旗；沒另外照

## 給下一個人

- 國旗在 bank_fx_flags.js，新增貨幣對要在 FLAG 加一面
