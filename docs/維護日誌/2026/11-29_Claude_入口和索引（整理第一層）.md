---
日期: 2026-11-29 10:09:27
作者: Claude
AI: Claude Opus 5.5（Claude Code）
類型: 文件
範圍: [README.md, docs/README.md, shared/README.md, web/README.md, functions/README.md, test/README.md, assets/README.md, docs/決定/README.md, tools/content/decision_index.cjs, tools/check/repo_rules.cjs, tools/check/code_rules.cjs]
PR: 無
版本: 2026.11.11-1
測試: npm test 全過
狀態: 待合併
相關: []
---

## 為什麼要改

> 「翊文 11-29：整個遊戲開發資料夾照遊戲開發者的整理方法看有沒有符合標準，新人跟在做的人都能 navigate 嗎；選三層都做，做完檢查現有流程和排程接上新的有沒有問題。」

## 改了什麼

- 根目錄 README：拿掉 11-08 的舊進度，加「從這裡開始」表（第一天、改文字、正在做、寫劇情、AI、找腳本各走哪），資料夾圖補 content、assets、tools，文件表補文件地圖、未來更新、決定索引、規劃索引、操作。
- 新 README：docs/、shared/、web/、functions/、test/、assets/。
- 決定紀錄索引 docs/決定/README.md，照系統分，由 tools/content/decision_index.cjs 產生；doc:new 新增決定時自己更新；索引不是最新或有新的重號，npm test 擋（舊的 0073、0097 重號列白名單）。
- repo_rules 第 7 條：頂層資料夾和 docs/決定、docs/規劃 要有 README。
- code_rules 第 11 條：文件新加的行用一般的「一」，引號和反引號裡的不算。順便把今天寫進文件的「壹」改回「一」。

## 怎麼確認的

- 研究的 14 條清單對照、repo 盤點、兩種人走導覽，在這次對話。
- 第 11 條用今天早上當基準掃，只剩舊日誌被路徑改寫的行（已在 main，CI 不會報）。

## 還沒做、要注意

- content/schedule/README.md 不在第 11 條範圍（裡面常寫遊戲的字）；排程說明「壹」「一」各半，沒有整批改。
- 第二、三層另外上線。

## 給下一個人

- 新的頂層資料夾要加 README，加進 repo_rules 的 NEED_README。
- 決定分錯系統就改 decision_index.cjs 的 GROUPS，不要手改索引。
