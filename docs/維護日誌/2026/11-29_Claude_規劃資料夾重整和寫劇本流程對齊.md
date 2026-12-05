---
日期: 2026-11-29 09:38:42
作者: Claude
AI: Claude Opus 5.5（Claude Code）
類型: 文件
範圍: [docs/規劃/, tools/dev/move_paths.cjs, tools/check/doc_paths.cjs, test/tools/doc_paths.test.cjs, AGENTS.md, content/schedule/README.md]
PR: 無
版本: 2026.11.11-1
測試: npm test 全過
狀態: 待合併
相關: []
---

## 為什麼要改

> 「翊文 11-29：文件太亂難找的話，資料夾結構、檔案命名、index 重整；完成後再確認可以汲取這次的經驗。」

## 改了什麼

- docs/規劃 的 35 個檔照系統分進 劇情、經濟、賭場、NPC、玩法、介面、多人、舊的；延伸世界展品整理改名 劇情/舊內容原文索引。
- 每個資料夾加 README；最上層寫「要寫劇情，從這裡讀」；劇情/README 加「寫劇本的流程」和合併後的標準，每條標明有沒有自動檢查。
- 新腳本 tools/dev/move_paths.cjs：搬檔改名，同時改 repo 裡所有引用（--refs-only 只改引用）。
- 新檢查 tools/check/doc_paths.cjs：引用的 docs、content 的 .md 路徑要存在（npm test 擋；維護日誌和決定裡的只警告）。
- 順便修好 11-20 以前的舊路徑：帳本、日誌、決定裡 394 個壞引用剩 7 個（決定檔名縮寫，只警告）。
- 延伸世界深入規劃、卷二深層規劃、劇情揭露節奏、世界觀主旨的開頭加 0168 的提醒；世界規則重塑第肆節第 9 點改指向合併的標準；排程說明 0a3 加第 (5) 點。
- AGENTS.md 指向規劃索引，寫明寫劇情先讀世界規則重塑。

## 怎麼確認的

- 派一個沒看過對話的子代理，從 AGENTS.md 出發找：世界規則 2 步、試讀流程 4 步、舊原文索引都找得到；它指出舊規劃沒有 0168 提醒、兩組標準對不齊、沒寫哪些有檢查，三點都補了。
- doc_paths 測試 5 項。

## 還沒做、要注意

- 排程說明第二節 0a～0a3 還是很長的單一段落，沒有拆。
- 標準大多沒有自動檢查，表上寫明靠讀者。

## 給下一個人

- 以後搬 docs 用 move_paths，不要手動 git mv；doc_paths 會擋漏改的引用。
- 本機產生、不進 git 的檔（日誌 README、音效總表）寫在 doc_paths 的 GENERATED。
