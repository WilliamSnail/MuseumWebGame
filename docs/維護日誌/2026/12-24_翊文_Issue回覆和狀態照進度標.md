---
日期: 2026-12-24 13:27:51
作者: 翊文
AI: Claude Sonnet 5.6（Claude Code）
session: 測試
類型: 內容
範圍: [tools/dev/team.cjs、ship、team 測試、一起開發和 tools 說明]
PR: 無
版本: 2026.11.11-1
測試: team 測試 21 過；狀態真的改過一張
狀態: 待合併
相關: []
---

## 為什麼要改

> 「翊文 12-24：「做好也要回覆」「我們的Issue自己會追蹤嗎，會自己根據進度標記這些嗎」「好，改好流程」。」

## 改了什麼

- --reply 只留言不關；路線圖那行刪掉、沒人回覆的列「做好了，還沒回覆」
- 狀態照路線圖和 PR 往前標，不往回；Draft、Not planned、Duplicate 不碰
- 有沒有人接也看開著的 PR 和這台電腦別的工作副本的路線圖
- 順口提到不算：PR 要標題、單獨一行「Issue：N」或 fixes／closes；路線圖只看行首。PR 模板加「Issue：」那行

## 怎麼確認的

- node test/tools/team.test.cjs 21 過
- 1722 已經從 Backlog 改成 In progress：是我合併前在分支上跑了 npm run team，它就真的改了。GraphQL setIssueStatus 能用
- 改完判斷後 --status：不用改

## 還沒做、要注意

- 手動往回標的下次會再被推上去：GitHub 的 Issue 紀錄沒有狀態變更（看不到誰改、什麼時候改）
- 雲端的 session 能不能用 GraphQL 改狀態沒試過，不能用只印提醒
- 沒有真的留言

## 給下一個人

- 無。
