---
日期: 2026-12-27 19:26:07
作者: 翊文
AI: Claude Opus 5.6（Claude Code）
session: 總 session
類型: 文件
範圍: [AGENTS.md, docs/未來更新.md]
PR: 無
版本: 2026.11.11-1
測試: npm run quick；整套交給 GitHub
狀態: 待合併
相關: [docs/決定/0286-公告分四級，每週只主打三件.md]
---

## 為什麼要改

決定 0286 上線以後，加公告一定要寫等級，AGENTS.md 的範例照著打會被擋。

## 改了什麼

- AGENTS.md 的公告指令補上 --level
- 路線圖：等圖卡上線才改「玩家看得到的改動要加公告」那句，併進圖卡那行
- 文件改了：AGENTS.md

## 怎麼確認的

- 看過 tools/content/notice/notice.cjs，等級的三個名字對得上

## 還沒做、要注意

- 無。

## 給下一個人

- 無。
