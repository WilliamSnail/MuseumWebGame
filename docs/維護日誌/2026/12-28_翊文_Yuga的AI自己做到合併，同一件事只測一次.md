---
日期: 2026-12-28 23:45:43
作者: 翊文
AI: Claude Opus 5.6（Claude Code）
session: 總 session
類型: 文件
範圍: [協作流程, 工具]
PR: 無
版本: 2026.11.11-1
測試: 改到的 5 支測試通過；npm run quick；整套交給 GitHub
狀態: 待合併
相關: [PR 2601, PR 2602, 決定 0233, docs/決定/0294-Yuga的AI自己從頭做到合併，不用找總session.md]
---

## 為什麼要改

Yuga 說自己的 AI 一直重複做事。查時間線：一個小修正整套跑了四次，量完畫面為了補一行日誌又推一次，合併後又開一個 PR 補日誌。原因有三個：testbed 和 GitHub 的 test 是同一套，卻兩個都要；規則要求量畫面的結果寫進日誌，推了就又要重測；總 session 的交辦留言也寫了要再貼一次。另外，規則和工具叫每個 AI 去找總 session，Yuga 那邊沒有，也傳不了訊息。

> 「yuga好像說他的一直在重複做事情」
>
> 「對，要這樣改」

## 改了什麼

- AGENTS.md：分清楚翊文電腦上的照 session 分工，其他的自己從頭做到合併；同一版整套只跑一次
- 一起開發.md：新的一節〈同一件事只測一次〉
- npm run team、開工、ship 印的提醒：Yuga 的 AI、雲端的不再看到找總 session、可以派的、路線圖到期
- 改了樣式的日誌可以寫「量畫面：交給 ui-check」，結果留在 PR，不用補推
- testbed、ui-check 的留言改寫：過了不用再貼；沒過只重跑沒過的
- 文件改了：AGENTS.md、docs/操作/一起開發.md、docs/操作/session分工.md

## 怎麼確認的

- team、log_proof、cloud_check、relay、ui_check 五支測試通過
- npm run quick；整套交給 GitHub
- 好不好玩：不適用：只改流程和工具

## 還沒做、要注意

- Yuga 的 AI 照新規則走一次，還沒看過
- Homelab-testbed 上的轉送程式要更新，留言才會換成新的字

## 給下一個人

- 檢查沒有少：整套和量畫面都照跑，只是同一版不跑第二次
