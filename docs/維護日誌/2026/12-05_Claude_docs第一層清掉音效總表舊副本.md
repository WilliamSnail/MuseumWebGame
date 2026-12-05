---
日期: 2026-12-05 11:10:58
作者: Claude
AI: Claude Opus 5.5（Claude Code）
類型: 文件
範圍: [docs/音效與特效總表.md, tools/check/repo_rules.cjs, tools/check/doc_paths.cjs, test/tools/code_rules.test.cjs, AGENTS.md]
PR: 無
版本: 2026.11.11-1
測試: npm test 全過、npm run build 成功
狀態: 待合併
相關: []
---

## 為什麼要改

> 「資料夾審查列出的 12 個問題，翊文決定先做最小、沒風險的三項；這是第一項：docs 第一層多一檔」

## 改了什麼

- docs/音效與特效總表.md 是 npm run fx:report 產生的舊副本：11-20 產生的位置搬到 docs/素材/（不進 git），舊位置的檔卻還留在 git 裡，後來的整批改名還跟著改它。直接從 git 拿掉，不搬：要看就在本機跑 npm run fx:report
- 資料夾的規矩（repo_rules.cjs）加上 docs/ 第一層只准 README.md、現況.md、未來更新.md，配測試
- doc_paths 不查 tools/dev/clean_stale.cjs：它的 STALE 清單本來就在列舊路徑
- AGENTS.md 那一行補上 README.md 和「npm test 會擋」

## 怎麼確認的

- repo_rules、doc_paths、code_rules 測試單跑都過
- npm test、npm run build 見測試欄

## 還沒做、要注意

- 無。

## 給下一個人

- 別的工作副本 pull 之後，舊檔會被 git 刪掉；本機產生的總表在 docs/素材/，不受影響
