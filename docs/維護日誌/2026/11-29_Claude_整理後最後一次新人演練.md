---
日期: 2026-11-29 10:59:33
作者: Claude
AI: Claude Opus 5.5（Claude Code）
類型: 文件
範圍: [AGENTS.md, README.md, docs/未來更新.md]
PR: 無
版本: 2026.11.11-1
測試: doc_fresh、doc_paths、code_rules 第 11 條過
狀態: 待合併
相關: []
---

## 為什麼要改

> 「翊文 11-29：三層整理做完後檢查現有流程和排程接上新結構有沒有問題，並且再檢查一次。」

## 改了什麼

- 照 docs/操作/新人演練.md 派沒看過對話的子代理對最新 main 走一遍：十題都不用搜尋就找到；doc_paths、index_cover、doc_fresh、term_check、file_index、decision_index、repo_rules 七個檢查都過；文件裡沒有舊檔名殘留。
- 照它的小意見改：AGENTS.md 讀序第 4 條加「每支檔做什麼看 檔案表.md」（另一句縮短，總長 9,983 字元）；README 對 CLAUDE.md 的說明改對；未來更新的日期改成 11-29。
- 現有流程：GitHub workflows、.claude hook、package.json 指令引用的工具都存在；每天排程讀的排程說明章節編號沒變，doc:new 自動用一、ship 自動重產索引、npm run recent 都接上了。

## 怎麼確認的

- 七個檢查的結果和十題的路徑在子代理的回報（這次對話）。

## 還沒做、要注意

- AGENTS.md 已經 9,983 字元，下次要加東西先縮別的。
- 檔案表有 19 支檔頭沒寫用途（例如 shared/casino/book.js），之後改到那支順手補。
- docs/音效與特效總表.md 是本機產生、不進 git，子代理在本機看到才提；不用處理。

## 給下一個人

- 每月 1 號照 docs/操作/新人演練.md 再做一次。
