---
日期: 2026-12-18 10:09:34
作者: Claude
AI: Claude Opus 5.5（Claude Code）
類型: 新功能
範圍: [web/src/panels/ui_scene.js, web/src/css/panels/scene.css, web/src/panels/ui_login.js, web/src/panels/ui_signin.js, web/src/rooms/ui_lobby.js, web/src/core/debug_boot.js]
PR: 無
版本: 2026.11.11-1
測試: npm test 全過
狀態: 待合併
相關: []
---

## 為什麼要改

> 「Yuga 交辦：幕的美化五點（玻璃、名牌空、值班欄位置、提示條蓋住幕）」

## 改了什麼

- 抬頭的玻璃換成橢圓玻璃：冷白、一條縫、蹲著的剪影、暖光從下面來，名牌貼在玻璃左邊寫館友名。
- 名牌空了：三處（大廳館友卡、館友名單、展廳館主）顯示一塊虛線空白，不是整行消失。
- 值班欄：大廳館友卡多一行「值班欄　館友名」加缺一角的方章（演過帽子那幕才有）。
- 幕的 z-index 提到 9600，任務提示條不再蓋住幕。
- 新增 #scene:duty 看畫面用。

## 怎麼確認的

- 手機 375×740 看過玻璃、提示條；電腦看過大廳。

## 還沒做、要注意

- 空名牌和值班欄要登入才看得到，沒在畫面上實測，只照程式邏輯寫。

## 給下一個人

- 玻璃是示意畫的剪影，正式圖等翊文看過鏡 6 草稿再換。
