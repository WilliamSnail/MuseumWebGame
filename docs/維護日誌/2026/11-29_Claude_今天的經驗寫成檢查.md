---
日期: 2026-11-29 09:54:00
作者: Claude
AI: Claude Opus 5.5（Claude Code）
類型: 文件
範圍: [tools/content/day/term_check.cjs, tools/check/ui_check.cjs, tools/check/code_rules.cjs, tools/content/new_doc.cjs, tools/content/day/ledger.cjs, content/schedule/README.md, docs/規劃/, docs/規則/踩過的坑.md]
PR: 無
版本: 2026.11.11-1
測試: npm test 全過；ui:check 拿掉手機書架修正後抓得到舊 bug
狀態: 待合併
相關: []
---

## 為什麼要改

> 「翊文 11-29：「今天的經驗再徹底思考一次並檢查」「需不需要檢查」。」

## 改了什麼

- 新檢查 term_check：退役用語（差一隻、館與館借人補帳）在 W49 以後的帳本擋；還在用的規劃文件用到要有 0168 提醒；劇情規劃都要有提醒；排程說明、AGENTS 寫到的那行要註明 0168。W52、W53 卷二還沒對齊，白名單寫原因。
- ui:check 加第 4 項「字被疊住」（標籤、標題被同層兄弟蓋住超過 30%），加「圖書館・每週劇情書架」畫面；修好第 133 行少反斜線的正規式（/s+/ 應該是 \\s+）。
- code_rules 第 10 條也擋零寬字元、檔中間的 BOM（測試檔除外）。
- doc:new 的欄位寫成字串或陣列都收、會去掉 BOM；ledger apply 會去掉 BOM。
- 複查找到的缺口：排程說明「第二節」改「第一節」、0a2 輪數改不限、每週劇情和地下室改版、經濟體系規劃加 0168 提醒、排程說明兩處 m-ledger 舊說法、標準表補三條。
- 踩過的坑加 11-29 的六條。

## 怎麼確認的

- ui:check 50 個畫面：字被疊住沒有誤報；把手機書架修正拿掉後，抓到「這壹季」被蓋 47%、「合訂本」被蓋 100%。
- term_check 測試 7 項；code_rules 新測試；npm test 全過。

## 還沒做、要注意

- ui:check 手機的 fight、route：nb-frame 寬 392 超出 375、關掉鈕被切 10px。今天這兩支只改了註解，08:55 跑沒出現，像是時有時無的舊問題，沒修。
- W52、W53 卷二的舊內容要延伸劇情世界清掉，清完刪 term_check 的白名單。

## 給下一個人

- 新的退役設定用語加進 term_check 的 RETIRED。
- ui:check 的「字被疊住」只看同一層的兄弟元素。
