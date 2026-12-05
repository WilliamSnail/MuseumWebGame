---
日期: 2026-12-05 12:36:25
作者: Claude
AI: Claude Opus 5.5（Claude Code）
類型: 文件
範圍: [functions, test/game/titles.test.cjs, test/discord/discord_bot.test.cjs, test/tools/qa_run.test.cjs, tools/dev/qa/qa_run.cjs, tools/dev/qa/qa_fx.cjs, content/排程說明.md, docs/規則/目標結構.md]
PR: 無
版本: 2026.11.11-1
測試: npm test 全過、npm run build 成功、把 functions/ 單獨複製出來載得起 index.js（40 個 export）
狀態: 待合併
相關: []
---

## 為什麼要改

> 「資料夾整理 G 包（docs/規則/目標結構.md）：functions 的分法跟 shared 對齊、檔名不重複資料夾名」
>
> 「主 session 12-05：claude.ai 的每日排程已改讀 content/schedule/README.md，舊的轉址可以刪」

## 改了什麼

- functions/game/ 的 lostfound、visit → functions/social/，vote → functions/story/（shared 的 vote 在 story）
- 檔名拿掉重複的資料夾名：casino/casino.js → casino/core.js、casino_table → table、coop/coop → core、coop_npc → npc、coop_trace → trace、discord/discord.js → bot.js、discord_* → config、data、digest、link、out、play、warm、stock/stock_* → div、fx、tw、us、world/world.js → core.js
- Functions 對外的名字由 index.js 的 export 決定，沒變（40 個）
- 測試和 qa 工具裡用 path.join(ROOT, …) 拆開寫、或寫成清單的檔名一支一支改
- 刪掉 content/排程說明.md 的轉址
- 目標結構：C、D、E、G 標成完成，F 標 test/sim 完成

## 怎麼確認的

- check_imports、repo_rules（含 functions 不准 import 外面）、doc_paths、code_rules 都過
- test/discord、titles、qa_run、stock 讀 functions 原始碼的測試都過
- functions/ 單獨複製到暫存資料夾載 index.js：40 個 export

## 還沒做、要注意

- 無。

## 給下一個人

- 這次沒有改 Functions 的部署名字，正式站的網址、排程都不受影響
