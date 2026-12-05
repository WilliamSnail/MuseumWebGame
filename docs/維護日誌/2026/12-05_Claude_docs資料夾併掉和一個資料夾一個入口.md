---
日期: 2026-12-05 11:36:29
作者: Claude
AI: Claude Opus 5.5（Claude Code）
類型: 文件
範圍: [docs/README.md, docs/規劃/總規劃/README.md, docs/規劃/經濟/經濟體系規劃/README.md, docs/素材/README.md, docs/規劃/介面/新大廳截圖, docs/規劃/玩法/地下室改版截圖, docs/規則/介面檢查紀錄.md, tools/assets/gen_index.cjs, AGENTS.md]
PR: 無
版本: 2026.11.11-1
測試: npm test 全過、npm run build 成功
狀態: 待合併
相關: []
---

## 為什麼要改

> 「資料夾整理 B 包（docs/規則/目標結構.md），翊文 12-05：「好好修好整合好，讓之後也能照著好讀的結構繼續做」」

## 改了什麼

- docs/草稿/ 只有截圖：新大廳 → docs/規劃/介面/新大廳截圖/，地下室改版 → docs/規劃/玩法/地下室改版截圖/
- docs/生成/ 兩份 prompt 網頁 → docs/素材/
- docs/介面檢查/2026-11-08.md → docs/規則/介面檢查紀錄.md
- 一個資料夾一個入口：docs/規劃/規劃.md 併成 docs/規劃/總規劃/README.md（原本的 README 只是同一張表）；docs/規劃/經濟/經濟體系規劃.md → 經濟體系規劃/README.md；docs/素材/素材索引.md 改名 docs/素材/README.md（gen_index.cjs 跟著改，順便重產：main 上的索引本來就沒跟上 pass.css）
- AGENTS.md 兩處「規劃.md 第十節」改指 docs/規劃/總規劃/5-安全分階段和要決定的.md
- docs/README.md、docs/規劃/README.md、docs/規劃/經濟/README.md 的表跟著改；兩支程式註解裡的 docs/生成 改寫

## 怎麼確認的

- doc_paths、index_cover、doc_fresh、gen_index 都過
- grep 過 docs/草稿、docs/生成、docs/介面檢查、規劃.md、素材索引.md 沒有剩下的引用（日誌、決定 0066 是歷史，不改）

## 還沒做、要注意

- 無。

## 給下一個人

- docs/規劃/劇情/舊內容原文索引/ 沒有自己的 README：劇情/README.md 已經列了這 8 份，不再加一份
- docs 第二層只准六個資料夾的檢查留到 I 包一起加
