---
日期: 2026-12-18 11:16:59
作者: Claude
AI: Claude Opus 5.5（Claude Code）
類型: 新功能
範圍: [web/src/panels/ui_walk.js, web/src/css/panels/walk.css, web/src/rooms/ui_lobby.js, web/src/core/main.js, web/src/core/debug_boot.js, docs/規則/class名單.md]
PR: 無
版本: 2026.11.11-1
測試: npm test 全過、npm run build 成功；npm run ui:check 跑到一半卡住（35 個畫面後不動），沒跑完
狀態: 待合併
相關: []
---

## 為什麼要改

> 「翊文生好鏡 3 三張圖；三張牆縫、門把高度一樣，用程式補視點變高（Yuga 轉述）」

## 改了什麼

- 新增 ui_walk.js、walk.css：全畫面看三張圖，按「再往前」三下，每步整張往下移並放大（1.5%／1.05、3%／1.1），最後「推開」。退出時畫面震一下。
- 入口是大廳導覽圖左下的「黑白格的門」鈕（ADDONS.lobbyWalk），WALK_FROM 之後才出現。
- 圖放 web/public/walk/step1～3.jpg（git 不收）；缺圖顯示灰塊。開發版 #walk、#walk:2、#walk:3。

## 怎麼確認的

- 手機 375×740、電腦 1440×960 照過第一和第三步；入口鈕在日期前不出現。

## 還沒做、要注意

- WALK_FROM 先暫定 2027-01-22，劇情重排定了再改
- 「推開」後的溫室畫面還沒做（onPush 還沒掛東西）
- 鈕在日期後的位置沒實測

## 給下一個人

- 圖不能進 repo，上線前那一週再放進 public/walk/ 並取消 git exclude。
