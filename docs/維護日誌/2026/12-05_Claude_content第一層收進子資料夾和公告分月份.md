---
日期: 2026-12-05 11:44:18
作者: Claude
AI: Claude Opus 5.5（Claude Code）
類型: 文件
範圍: [content/schedule, content/world/economy.json, content/sound/fx_notes.json, content/notices, content/排程說明.md, tools/content/notice/notices_build.cjs, tools/content/notice/notice.cjs, tools/content/notice/notices_migrate.cjs]
PR: 無
版本: 2026.11.11-1
測試: npm test 全過、npm run build 成功
狀態: 待合併
相關: []
---

## 為什麼要改

> 「資料夾整理 E 包（docs/規則/目標結構.md）。翊文 12-05：「你可以自己改Routine ，routine 是讀檔案的」（排程說明可以搬，舊位置留轉址）；「舊的不改，只擋新的」（公告 id）」

## 改了什麼

- content 第一層的檔收進子資料夾、改英文名：公告排程.json → schedule/announce.json、排程設定.json → schedule/settings.json、排程說明.md → schedule/README.md、economy.json → world/economy.json、fx_notes.json → sound/fx_notes.json。程式裡用 path.join 拆開寫的路徑一支一支改
- content/排程說明.md 留一份轉址：claude.ai 每天的排程讀這個路徑，翊文改好才刪
- 公告照發布月份分資料夾：content/notices/2026-11/（462 則）、2026-12/（11 則）。notices_build 讀子資料夾，notice、notices_migrate 寫進當月資料夾；放錯月份、平放的 npm test 會擋
- 新公告的 id 不准用數字結尾（日期、hash 可以）；13 則舊的列白名單不改名（已讀記的是 id）。npm run notice 和 npm test 都擋
- 合成出來的 shared/game/notices_data.js 跟搬之前一個位元都沒差

## 怎麼確認的

- notices_split、fee_text、tools、casino_gdp、announce、world、week_check、term_check、fx_report 測試單跑都過
- notices_data.js 搬前搬後比對完全一樣

## 還沒做、要注意

- 無。

## 給下一個人

- 這個 PR 合併後要回主 session 一句新路徑 content/schedule/README.md，翊文改 claude.ai 的排程；改好再刪 content/排程說明.md
