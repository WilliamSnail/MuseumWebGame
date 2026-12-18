---
日期: 2026-12-18 09:48:34
作者: Claude
AI: Claude Opus 5.5（Claude Code）
類型: 新功能
範圍: [web/src/rooms/lobby/lobby_layer.js, web/src/css/rooms/lobby_layer.css, web/src/rooms/ui_lobby.js, web/src/core/main.js, web/src/core/debug_boot.js]
PR: 無
版本: 2026.11.11-1
測試: npm test 全過、npm run build 成功、npm run ui:check
狀態: 待合併
相關: []
---

## 為什麼要改

> 「大廳照這版草稿做，可以合併（Yuga 轉述翊文 12-18「都照建議」）」

## 改了什麼

- 大廳導覽圖多一層：細光（1/4 起）、掉紙（1/7 當天一次）、「圖」鈕（1/7 起）、疊圖。日期用 todayStr() 判斷。
- 電腦：圖疊在導覽圖上，名牌在圖上面；手機：全畫面看橫圖，打開停在樓梯那一帶，底下有「按住看大廳」。
- 正式的圖還沒好，圖檔缺時顯示灰塊；本機草稿圖不進 repo。
- 新增 #lobbypaper、#lobbypaper:on、#lobbypaper:fall 看畫面用（只在 dev）。

## 怎麼確認的

- 電腦 1440×960、手機 375×740 截圖看過；按住看大廳用程式按過（Yuga 照過）。

## 還沒做、要注意

- 正式的第 00 張和其他圖 1/7 前要放進 web/public/lobby/_draft00.png 的位置（檔名到時再定）
- 公告 1/4 上線那天加

## 給下一個人

- 疊圖的校準數字（縮 0.97、左移 0.68%、下移 1.05%）是對 land.webp 量的，換正式圖尺寸要重量。
