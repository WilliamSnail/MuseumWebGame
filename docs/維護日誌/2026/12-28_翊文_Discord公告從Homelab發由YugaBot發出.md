---
日期: 2026-12-28 20:07:13
作者: 翊文
AI: Claude Opus 5.6（Claude Code）
session: 總 session
類型: 文件
範圍: [docs/規劃/多人/Discord聯動規劃.md, docs/未來更新.md]
PR: 無
版本: 2026.11.11-1
測試: npm run quick（只改文件）
狀態: 待合併
相關: [docs/決定/0293-Discord公告從Homelab發，走Firebase的小入口由YugaBot發.md]
---

## 為什麼要改

翊文想讓 Ludi 操作發公告，又要由 Yuga Bot 發出去。原本寫的頻道 Webhook 是另一個帳號，改成 Firebase 的小入口。

> 「能透過Yuga bot發布？」

## 改了什麼

- 路線圖那行改成新的做法。
- 文件改了：docs/規劃/多人/Discord聯動規劃.md，〈定時公告搬家〉改成〈公告從 Homelab 發〉

## 怎麼確認的

- 看過 functions/discord/out.js：bot 的 token 已經在 Firebase，outbox 用編號擋重複。
- Ludi 能做什麼是問總督查的，還沒真的試過。

## 還沒做、要注意

- 程式都還沒動。

## 給下一個人

- 無。
