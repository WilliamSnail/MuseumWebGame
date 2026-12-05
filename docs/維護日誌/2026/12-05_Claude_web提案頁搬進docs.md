---
日期: 2026-12-05 11:20:50
作者: Claude
AI: Claude Opus 5.5（Claude Code）
類型: 文件
範圍: [web/proposals, docs/規劃/介面/效果提案示意, docs/規劃/介面/大廳效果提案.md, docs/規劃/介面/README.md, web/README.md]
PR: 無
版本: 2026.11.11-1
測試: npm test 全過、npm run build 成功
狀態: 待合併
相關: []
---

## 為什麼要改

> 「資料夾審查：web/proposals/ 是遺留的資料夾，web/ 應該只放遊戲本身」

## 改了什麼

- web/proposals/ 的 mood.html 和銀行截圖搬到 docs/規劃/介面/效果提案示意/（用 move_paths 搬）
- 那份提案 11-15 之後已經做進遊戲（room_mood.js、ui_mood.js），大廳效果提案.md 開頭改成說明已經做了、示意頁只當紀錄
- web/README.md 拿掉 proposals 那行，docs/規劃/介面/README.md 加一行

## 怎麼確認的

- grep 過：引用只有大廳效果提案.md、web/README.md 和 11-15 的日誌（日誌是歷史，不改）

## 還沒做、要注意

- 無。

## 給下一個人

- mood.html 的背景圖用 /lobby/land.webp 這種網站路徑，搬到 docs 之後直接開會缺圖；要看得把它放回 dev server 底下
