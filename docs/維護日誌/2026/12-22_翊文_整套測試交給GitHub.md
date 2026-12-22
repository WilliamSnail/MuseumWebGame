---
日期: 2026-12-22 16:28:31
作者: 翊文
AI: Claude Opus 5.6（Claude Code）
類型: 文件
範圍: [tools/release/ship.cjs, AGENTS.md, tools/README.md]
PR: 無
版本: 2026.11.11-1
測試: npm test（GitHub 跑）；上線流程的測試 40 項過
狀態: 待合併
相關: [docs/決定/0214-上線前的整套測試交給GitHub.md]
---

## 為什麼要改

> 「有效率運用電腦資源就行」

## 改了什麼

- ship 預設只在本機跑快檢查和這次改到的測試，整套測試和打包交給 GitHub 的 CI。要在本機全跑加 --full。

## 怎麼確認的

- GitHub 上跑同一套測試加打包約 2 分鐘。本機今天跑一次要 15 分鐘以上，三個 session 同時跑時電腦會卡住。

## 還沒做、要注意

- 無。

## 給下一個人

- 不要在 ship 前面自己先跑 npm test。CI 沒過，ship 會停下來，不會合併。
