---
日期: 2026-12-05 12:54:16
作者: Claude
AI: Claude Opus 5.5（Claude Code）
類型: 文件
範圍: [tools/dev, tools/dev/move_paths.cjs, test/tools/doc_paths.test.cjs, package.json, tools/README.md]
PR: 無
版本: 2026.11.11-1
測試: npm test 全過、npm run build 成功
狀態: 待合併
相關: []
---

## 為什麼要改

> 「資料夾整理 F 包第二部分（docs/規則/目標結構.md）：tools/dev 平放 37 支，qa_、emu_、shot_ 各成一組」

## 改了什麼

- tools/dev/ 的 qa_*（10 支）→ qa/、emu_*、emulators、local_game（6 支）→ emu/、shot*（3 支）→ shot/；package.json 的指令、文件、互相叫的路徑一起改
- move_paths 加保護：相對路徑指到不存在的檔就不動。這次 local_game.cjs 裡一段「在 functions 資料夾執行的程式碼字串」import('./index.js') 被誤改成 ../index.js，npm test 的 preflight 測試抓到；已改回，配測試
- 盤點時看過：quote_lag、perf_idle、npc_avg、qa_casino_ev、qa_lost_card、shot_login 都還被操作文件或程式註解引用，不算一次性，留著

## 怎麼確認的

- test/tools 全部單跑都過（qa_run 的 preflight 就是抓到誤改的那個）
- 全 repo 掃過相對 import 指到不存在的檔：只剩測試裡的假路徑和字串，不是這次造成的

## 還沒做、要注意

- 無。

## 給下一個人

- tools/content 分組是 F 包最後一個 PR
