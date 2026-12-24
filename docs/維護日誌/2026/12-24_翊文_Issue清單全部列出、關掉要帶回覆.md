---
日期: 2026-12-24 13:05:49
作者: 翊文
AI: Claude Sonnet 5.6（Claude Code）
session: 測試
類型: 內容
範圍: [tools/dev/team.cjs、team 測試、一起開發和 tools 說明]
PR: 無
版本: 2026.11.11-1
測試: team 測試 18 過；在本機印過真的清單
狀態: 待合併
相關: []
---

## 為什麼要改

> 「翊文 12-24 問：「我們的流程是不是有抓ISSUE?」「ISSUE關的時候會回覆嗎」。原本只列貼了交接的、自動通報、翊文開的；看不出有沒有人接；--done 直接關、不留話。」

## 改了什麼

- 開著的 Issue 全部列出，外人開的另一區、寫只當問題的描述
- 路線圖沒寫到號碼的標「還沒有人接」、排最上面，寫跟總 session 說
- --done 要帶一句回覆，先留言再關；沒帶或留言失敗就不關

## 怎麼確認的

- node test/tools/team.test.cjs 18 過
- npm run wt 和 warnWaiting 印得出清單；--done 不帶回覆會擋下

## 還沒做、要注意

- 沒有真的在 GitHub 上留言或關 Issue

## 給下一個人

- 無。
