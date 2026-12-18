---
日期: 2026-12-18 13:36:50
作者: Claude
AI: Claude Sonnet 5.5（Claude Code）
類型: 修正
範圍: [web/src/core/ui_dom.js, web/src/panels/ui_party.js, docs/規則/架構.md]
PR: 無
版本: 2026.11.11-1
測試: npm test 全過、npm run build 成功、手機 #casino:econ 不再有通知、#toast 仍會顯示
狀態: 待合併
相關: []
---

## 為什麼要改

> 「測試的要不要改一些東西，不然每次都有好多舊通知跳出來，還要關掉才能截圖（翊文 12-18）」

## 改了什麼

- ui_dom.js 加 quietNotices()：開發版、網址帶 #畫面 時，note()（提示條）不跳
- ui_party.js noticeCard() 同樣條件下不跳
- 例外：#toast 照常顯示；網址加 &notice 也會顯示
- 正式版和沒帶 # 的網址不受影響

## 怎麼確認的

- 手機 375×740 #casino:econ：沒有「賭場換了擺法」「21 點」「任務完成」「書架多了」
- #toast 仍顯示提示條

## 還沒做、要注意

- 自動化測試如果要檢查提示條，要在網址加 &notice

## 給下一個人

- 一次性的通知（只跳一次、記在 localStorage）在這種網址下會被記成看過，換乾淨的瀏覽器分頁就會重來
