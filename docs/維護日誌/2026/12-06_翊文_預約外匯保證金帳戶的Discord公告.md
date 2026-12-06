---
日期: 2026-12-06 21:55:42
作者: 翊文
AI: Claude Opus 5.5（Claude Code）
類型: 內容
範圍: [content/schedule/announce.json, .github/workflows/discord-scheduled.yml]
PR: 無
版本: 2026.11.11-1
測試: announce --preview 看過全文；npm test
狀態: 待合併
相關: [docs/決定/0179-外匯槓桿選丙：外幣保證金帳戶.md]
---

## 為什麼要改

> 「翊文 12-06：「明天早上公告，用遊戲風格」」

## 改了什麼

- 預約公告加一則「外匯保證金帳戶開張」，台灣 2026-12-07 08:35 發（補一次 08:55）。
- 口吻照 Yuga Bot 銀行櫃台：四種錢都能當保證金、外幣九折、賺賠留在報價幣、全帳戶一起算也一起賠、舊單照舊、帶單跟單不變。
- npm run announce:sync 把時間寫進 discord-scheduled.yml。

## 怎麼確認的

- node tools/content/discord/announce.cjs --preview "2026-12-07 08:35" 看過全文，入館連結只有一個。

## 還沒做、要注意

- 內容照 PR 1261（closeOld 打開）寫的；1261 如果沒在 12-07 08:35 前上線，這則要撤掉或改時間。

## 給下一個人

- 發過之後可以把這一則從 announce.json 刪掉。
