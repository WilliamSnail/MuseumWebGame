---
日期: 2026-12-18 12:12:41
作者: 翊文
AI: Claude Opus 5.5（Claude Code）
類型: 文件
範圍: [AGENTS.md]
PR: 無
版本: 2026.11.11-1
測試: npm test（AGENTS.md 字數、文件用字）
狀態: 待合併
相關: []
---

## 為什麼要改

> 「整理開發文件時發現 AGENTS.md 寫公告在 content/notices/<id>.json，現在 npm run notice 實際寫到 content/notices/年-月/<id>.json。規則檔要先問，翊文 12-18：「照這個改」。」

## 改了什麼

- AGENTS.md 第 2 節 npm run notice 那行的路徑加上 年-月/。

## 怎麼確認的

- tools/content/notice/notice.cjs 寫檔用 monthOf(n)，content/notices/ 底下是 2026-11、2026-12 兩個資料夾。

## 還沒做、要注意

- 無。

## 給下一個人

- 無。
