---
日期: 2026-12-05 20:34:36
作者: Claude
AI: Claude Opus 5.5（Claude Code）
類型: 文件
範圍: [tools/dev/wt_clean.cjs, tools/check/actions_health.cjs, .github/workflows/actions-health.yml, test/tools/wt_clean.test.cjs, test/tools/actions_health.test.cjs, test/run_all.cjs, docs/操作/GitHub流程和金鑰.md]
PR: 無
版本: 2026.11.11-1
測試: npm test 全過、npm run build 成功；actions_health 在本機連 GitHub 跑過一次
狀態: 待合併
相關: []
---

## 為什麼要改

> 「翊文 12-05：「防止分支的三條交給整理 session」。遠端分支堆到 1,100 多支、本機 888 支（867 支已併）：合併後不刪、squash 合併的分支 git 認不出已併、wt_clean 只收工作副本不收分支」

## 改了什麼

- repo 設定（翊文在整理 session 確認「關掉 squash、rebase」）：只留一般的 merge，關掉 squash、rebase 合併；合併後自動刪分支主 session 已經開了。main 的保護設定沒動
- wt_clean 也收本機分支：收工作副本時一起刪它的分支；另外刪「已併進 main、或剛好是已合併 PR 的 head（squash 合併的，REST 查）、沒有工作副本在用、6 小時內沒 commit」的本機分支。只列出來、--do 才刪的規矩照舊；ship 上線後在背景跑 --do
- actions_health 每天多查兩項：repo 設定被改掉（自動刪分支關了、squash／rebase 開了）；超過 7 天、沒開 PR、也沒併的遠端分支（列名字）。有就寫進「自動流程失敗通報」issue。流程權限加 pull-requests: read
- docs/操作/GitHub流程和金鑰.md 加第六節「repo 設定」：開了哪些、為什麼、誰會檢查、怎麼改回來

## 怎麼確認的

- branchPlan、staleBranches、settingsProblems 的測試（已併、squash 合併的 head 才刪；PR 合併後又加 commit 的不刪；在用、6 小時內的不刪）
- 本機跑 wt_clean：列出可以刪的本機分支約 860 支
- 本機跑 actions_health：改設定前報出 squash、rebase 開著；改完照 gh api 回的值是只剩 merge、自動刪分支開著

## 還沒做、要注意

- 無。

## 給下一個人

- 這個 PR 上線後 ship 會在背景跑 wt_clean --do，第一次會刪掉約 860 支已併的本機分支（內容都在 main 或已合併的 PR 裡）
