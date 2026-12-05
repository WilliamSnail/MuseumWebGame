---
日期: 2026-12-05 13:10:42
作者: Claude
AI: Claude Opus 5.5（Claude Code）
類型: 文件
範圍: [tools/content, package.json, vite.config.js, .github/workflows, tools/README.md, content/schedule/README.md]
PR: 無
版本: 2026.11.11-1
測試: npm test 全過、npm run build 成功
狀態: 待合併
相關: []
---

## 為什麼要改

> 「資料夾整理 F 包最後一部分（docs/規則/目標結構.md）：tools/content 平放 47 支；兩支 world_check 撞名」

## 改了什麼

- tools/content/ 照用途分六組：day/（每天排程、內容檢查，16 支）、world/（世界經濟 8 支）、discord/（發文、公告排程、週榜 7 支）、notice/（館方公告 3 支）、pack/（打包成 shared 的資料 6 支）、stock/（股價抓取 2 支）；第一層留 new_doc、regen、file_index、decision_index
- tools/content/world_check.cjs（世界擴展準則）改名 tools/content/world/canon_check.cjs，跟 tools/check/world_check.cjs（名單檢查）不再撞名
- 刪掉 rename_known_world.cjs：決定 0126 的一次性改名，早就跑完（git 歷史裡找得到）
- package.json 的指令、GitHub 的流程、vite.config、排程說明裡的路徑一起改（npm 指令名字都沒變）

## 怎麼確認的

- test/tools、test/story、test/discord、test/world、board 測試都過
- npm run day:plan、week_check 照常跑；npm run build 成功（vite 開頭會叫 notices_build）

## 還沒做、要注意

- 無。

## 給下一個人

- 每天排程照 content/schedule/README.md 跑，用的是 npm 指令，名字沒變；直接寫 node tools/content/… 的地方都換成新路徑了
